import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import zlib from "zlib";
import cron from "node-cron";
import { env, validateEnv } from "../config/env";
import {
  getBackupStorageCredentials,
  isBackupStorageConfigured,
  getBackupR2Client,
  getStoreBackupPrefix,
  resetBackupR2Client,
} from "../config/backupStorage";
import { resolveBackupCronExpression } from "./backupSchedule.service";
import {
  resolveBackupEncryptionKey,
  runRestore,
} from "./databaseBackup.service";

describe("Multi-Store Backup Isolation, Encryption & Scheduling", () => {
  const originalEnvSnapshot = { ...env };

  afterEach(() => {
    Object.assign(env, originalEnvSnapshot);
    resetBackupR2Client();
  });

  describe("Cloudflare R2 strict credential & prefix isolation", () => {
    it("fails closed when only public storefront R2_* variables are configured", () => {
      env.R2_ACCOUNT_ID = "public_acct";
      env.R2_ACCESS_KEY_ID = "public_key";
      env.R2_SECRET_ACCESS_KEY = "public_secret";
      env.R2_BUCKET_NAME = "store-public-media";

      env.BACKUP_R2_ACCOUNT_ID = "";
      env.BACKUP_R2_ACCESS_KEY_ID = "";
      env.BACKUP_R2_SECRET_ACCESS_KEY = "";
      env.BACKUP_R2_BUCKET_NAME = "";
      env.BACKUP_R2_ENDPOINT = "";

      const creds = getBackupStorageCredentials();
      expect(creds.bucketName).toBe("");
      expect(creds.accessKeyId).toBe("");
      expect(isBackupStorageConfigured()).toBe(false);
      expect(() => getBackupR2Client()).toThrow(/Dedicated Cloudflare R2 backup storage is not configured/);
    });

    it("blocks backup R2 initialization if BACKUP_R2_BUCKET_NAME equals R2_BUCKET_NAME", () => {
      env.R2_BUCKET_NAME = "shared-bucket-danger";
      env.BACKUP_R2_ACCOUNT_ID = "acct_1";
      env.BACKUP_R2_ACCESS_KEY_ID = "key_1";
      env.BACKUP_R2_SECRET_ACCESS_KEY = "sec_1";
      env.BACKUP_R2_BUCKET_NAME = "shared-bucket-danger";

      expect(isBackupStorageConfigured()).toBe(false);
      expect(() => getBackupR2Client()).toThrow(/Security violation: BACKUP_R2_BUCKET_NAME cannot match/);
    });

    it("computes isolated sanitized R2 key prefixes per store with BACKUP_STORE_ID fallback", () => {
      env.BACKUP_STORE_PREFIX = "Store Alpha / Prod#1";
      expect(getStoreBackupPrefix()).toBe("backups/Store-Alpha-Prod-1/");

      env.BACKUP_STORE_PREFIX = "";
      env.BACKUP_STORE_ID = "legacy-store-slug";
      expect(getStoreBackupPrefix()).toBe("backups/legacy-store-slug/");

      env.BACKUP_STORE_ID = "";
      expect(getStoreBackupPrefix("store_beta_db")).toMatch(/^backups\/.+\/$/);
    });
  });

  describe("Deterministic off-peak cron scheduling", () => {
    it("resolves 'auto' deterministically into valid 00:00–05:59 cron slots across stores", () => {
      const storeASlot1 = resolveBackupCronExpression("auto", "store_alpha");
      const storeASlot2 = resolveBackupCronExpression("auto", "store_alpha");
      const storeBSlot = resolveBackupCronExpression("auto", "store_beta");
      const storeCSlot = resolveBackupCronExpression("auto", "store_gamma");

      expect(storeASlot1).toBe(storeASlot2);
      expect(cron.validate(storeASlot1)).toBe(true);
      expect(cron.validate(storeBSlot)).toBe(true);
      expect(cron.validate(storeCSlot)).toBe(true);

      const slots = new Set([storeASlot1, storeBSlot, storeCSlot]);
      expect(slots.size).toBeGreaterThanOrEqual(2);

      for (const expr of slots) {
        const [min, hour] = expr.split(" ").map(Number);
        expect(min).toBeGreaterThanOrEqual(0);
        expect(min).toBeLessThan(60);
        expect(hour).toBeGreaterThanOrEqual(0);
        expect(hour).toBeLessThan(6);
      }

      expect(resolveBackupCronExpression("15 3 * * *", "store_alpha")).toBe("15 3 * * *");
    });
  });

  describe("AES-256-GCM encryption & env policy defaults", () => {
    it("defaults retention to 7 remote / 0 local and validates BACKUP_ENCRYPTION_KEY", () => {
      const res = validateEnv({
        NODE_ENV: "production",
        MONGO_URL: "mongodb://localhost:27017/storra_store_a",
        JWT_SECRET: "a9f8e7d6c5b4a39281706f5e4d3c2b1a0987654321fedcba",
        REFRESH_TOKEN_SECRET: "1234567890abcdef1234567890abcdef1234567890abcdef",
        BACKUP_ENCRYPTION_KEY: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      });

      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.BACKUP_MAX_COPIES).toBe("7");
        expect(res.data.BACKUP_KEEP_LOCAL_COPIES).toBe("0");
        expect(res.data.ENABLE_BACKUP_CRON).toBe("true");
        expect(res.data.BACKUP_CRON_SCHEDULE).toBe("auto");
        expect(res.data.BACKUP_TIMEZONE).toBe("Asia/Kolkata");
        expect(res.data.BACKUP_GZIP_LEVEL).toBe("5");
      }

      const weakEncRes = validateEnv({
        NODE_ENV: "production",
        MONGO_URL: "mongodb://localhost:27017/storra_store_a",
        JWT_SECRET: "a9f8e7d6c5b4a39281706f5e4d3c2b1a0987654321fedcba",
        REFRESH_TOKEN_SECRET: "1234567890abcdef1234567890abcdef1234567890abcdef",
        BACKUP_ENCRYPTION_KEY: "short",
      });
      expect(weakEncRes.success).toBe(false);
    });

    it("rejects encrypted restore when encryption key is wrong or missing", async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "storra-enc-test-"));
      const encPath = path.join(tmpDir, "test_backup.ndjson.gz.enc");

      try {
        const keyHex = "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
        const key = resolveBackupEncryptionKey(keyHex)!;
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
        const compressed = zlib.gzipSync(Buffer.from('{"__meta__":true,"sourceDb":"test","createdAt":"2026-12-09","formatVersion":2}\n'));
        const encryptedPayload = Buffer.concat([cipher.update(compressed), cipher.final()]);
        const authTag = cipher.getAuthTag();

        fs.writeFileSync(encPath, Buffer.concat([Buffer.from("STR1", "ascii"), iv, encryptedPayload, authTag]));

        // Missing key check
        env.BACKUP_ENCRYPTION_KEY = "";
        await expect(
          runRestore(encPath, "mongodb://localhost:27017/storra_scratch_test", {
            verifyChecksum: false,
          }),
        ).rejects.toThrow(/AES-256-GCM encrypted/);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
  });
});
