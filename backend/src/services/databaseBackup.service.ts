// src/services/databaseBackup.service.ts
//
// Core engine for database backup, restoration, SHA-256 validation,
// optional AES-256-GCM encryption at rest, and private Cloudflare R2 multipart archival.

import fs from "fs";
import path from "path";
import zlib from "zlib";
import crypto from "crypto";
import { Transform } from "stream";
import readline from "readline";
import { MongoClient, BSON, MongoServerError, Document } from "mongodb";
import {
  ListObjectsV2Command,
  DeleteObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { env } from "../config/env";
import { dbNameFromUri } from "../utils/dbTools";
import {
  getBackupR2Client,
  getBackupBucketName,
  getStoreBackupPrefix,
  isBackupStorageConfigured,
  verifyR2ObjectUpload,
} from "../config/backupStorage";

export const FORMAT_VERSION = 2;
const BATCH_SIZE = 500;
const YIELD_INTERVAL_DOCS = 250;
const ENCRYPTED_MAGIC = Buffer.from("STR1", "ascii"); // 4-byte framing header: STR1 + 12B IV + ciphertext + 16B GCM auth tag
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

const timestamp = () => new Date().toISOString().replace(/[:.]/g, "-");

export interface BackupCollectionStat {
  name: string;
  documentCount: number;
  indexCount: number;
}

export interface BackupResult {
  backupId: string;
  archivePath: string;
  manifestPath: string;
  filename: string;
  sha256: string;
  plaintextSha256: string;
  encrypted: boolean;
  storePrefix: string;
  fileSizeBytes: number;
  totalDocuments: number;
  collectionsCount: number;
  collections: BackupCollectionStat[];
  sourceDb: string;
  createdAt: string;
  durationMs: number;
}

export interface RunRestoreOptions {
  allowProduction?: boolean;
  verifyChecksum?: boolean;
  expectedSha256?: string;
  recreateIndexes?: boolean;
  sourceDbName?: string;
  encryptionKey?: string;
}

export interface UploadResult {
  archiveKey: string;
  manifestKey: string;
  sha256: string;
  bytesUploaded: number;
  uploadedAt: string;
}

export function getBackupDirectory(): string {
  const configured = (env.BACKUP_DIR || "./backups").trim();
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(__dirname, "../..", configured);
}

/**
 * Derives a 32-byte AES-256 key from hex, base64, or passphrase input.
 * Returns null when no encryption key is configured.
 */
export function resolveBackupEncryptionKey(rawKey?: string): Buffer | null {
  const keyStr = (rawKey ?? env.BACKUP_ENCRYPTION_KEY ?? "").trim();
  if (!keyStr) return null;

  if (/^[0-9a-f]{64}$/i.test(keyStr)) {
    return Buffer.from(keyStr, "hex");
  }
  const b64 = Buffer.from(keyStr, "base64");
  if (b64.length === 32 && keyStr.length >= 43) {
    return b64;
  }
  return crypto.scryptSync(keyStr, "storra-backup-encryption-v1", 32);
}

export async function calculateFileSha256(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

export const isBackupArchiveFilename = (name: string): boolean =>
  name.endsWith(".ndjson.gz") || name.endsWith(".ndjson.gz.enc");

export const stripBackupArchiveExtension = (name: string): string =>
  name.replace(/\.ndjson\.gz(?:\.enc)?$/, "");

export const pruneOldLocalBackups = (dir: string, keep: number): void => {
  if (!fs.existsSync(dir)) return;

  // Clean up any stale incomplete .tmp files older than 2 hours
  const now = Date.now();
  for (const entry of fs.readdirSync(dir)) {
    if (entry.endsWith(".tmp")) {
      try {
        const tmpPath = path.join(dir, entry);
        if (now - fs.statSync(tmpPath).mtimeMs > 2 * 60 * 60 * 1000) {
          fs.unlinkSync(tmpPath);
        }
      } catch {
        // Non-blocking cleanup
      }
    }
  }

  const files = fs
    .readdirSync(dir)
    .filter((f) => isBackupArchiveFilename(f))
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);

  for (const f of files.slice(Math.max(0, keep))) {
    const archiveFile = path.join(dir, f.name);
    const metaFile = archiveFile + ".meta.json";
    try {
      if (fs.existsSync(archiveFile)) fs.unlinkSync(archiveFile);
      if (fs.existsSync(metaFile)) fs.unlinkSync(metaFile);
      console.log(`  Pruned old local backup: ${f.name}`);
    } catch (err) {
      console.warn(`  Failed to prune local backup file ${f.name}:`, (err as Error).message);
    }
  }
};

const writeLine = (stream: NodeJS.WritableStream, line: string): Promise<void> =>
  new Promise((resolve, reject) => stream.write(line, (err) => (err ? reject(err) : resolve())));

/**
 * Runs a full database streaming backup with:
 * - bounded MongoDB cursor batching + event-loop yielding
 * - configurable gzip compression level (default 5)
 * - SHA-256 verification and optional AES-256-GCM encryption
 * - atomic .tmp write + cleanup on failure
 */
export async function runBackupDetailed(): Promise<BackupResult> {
  const dbUri = process.env.MONGO_URL ?? env.MONGO_URL ?? process.env.DATABASE_URL;
  if (!dbUri) {
    throw new Error("MONGO_URL is not set.");
  }

  const backupDir = getBackupDirectory();
  fs.mkdirSync(backupDir, { recursive: true });

  const encryptionKey = resolveBackupEncryptionKey();
  const isEncrypted = encryptionKey !== null;
  const dbName = dbNameFromUri(dbUri);
  const storePrefix = getStoreBackupPrefix(dbName);

  const backupId = `backup_${timestamp()}`;
  const filename = isEncrypted ? `${backupId}.ndjson.gz.enc` : `${backupId}.ndjson.gz`;
  const archivePath = path.join(backupDir, filename);
  const tempPath = `${archivePath}.tmp`;
  const manifestPath = `${archivePath}.meta.json`;
  console.log(`▶ Backing up database "${dbName}" (${isEncrypted ? "AES-256-GCM encrypted" : "unencrypted"}) → ${archivePath}`);

  const gzipLevel = Math.min(9, Math.max(1, parseInt(env.BACKUP_GZIP_LEVEL || "5", 10) || 5));
  const client = await MongoClient.connect(dbUri, {
    maxPoolSize: 5,
    readPreference: "secondaryPreferred",
  });

  const gzip = zlib.createGzip({ level: gzipLevel });
  const plaintextHash = crypto.createHash("sha256");
  const ciphertextHash = crypto.createHash("sha256");

  const plaintextHashStream = new Transform({
    transform(chunk, _encoding, callback) {
      plaintextHash.update(chunk);
      callback(null, chunk);
    },
  });

  const fileStream = fs.createWriteStream(tempPath);

  let cipher: crypto.CipherGCM | null = null;
  let iv: Buffer | null = null;

  const ciphertextHashStream = new Transform({
    transform(chunk, _encoding, callback) {
      ciphertextHash.update(chunk);
      callback(null, chunk);
    },
  });

  if (encryptionKey) {
    iv = crypto.randomBytes(IV_BYTES);
    cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey, iv);

    // Write magic + IV header first and include in ciphertext SHA-256 digest
    ciphertextHash.update(ENCRYPTED_MAGIC);
    ciphertextHash.update(iv);
    fileStream.write(ENCRYPTED_MAGIC);
    fileStream.write(iv);

    gzip.pipe(plaintextHashStream).pipe(cipher).pipe(ciphertextHashStream);
    ciphertextHashStream.pipe(fileStream, { end: false });
  } else {
    gzip.pipe(plaintextHashStream).pipe(fileStream);
  }

  const streamFinished = new Promise<void>((resolve, reject) => {
    const onError = (err: Error) => reject(err);
    gzip.on("error", onError);
    plaintextHashStream.on("error", onError);
    ciphertextHashStream.on("error", onError);
    fileStream.on("error", onError);
    if (cipher) {
      cipher.on("error", onError);
      ciphertextHashStream.on("end", () => {
        try {
          const authTag = cipher!.getAuthTag();
          ciphertextHash.update(authTag);
          fileStream.end(authTag);
        } catch (tagErr) {
          reject(tagErr);
        }
      });
    }
    fileStream.on("finish", resolve);
  });

  const startedAt = Date.now();
  let totalDocs = 0;
  const collectionStats: BackupCollectionStat[] = [];
  const createdAtIso = new Date().toISOString();

  try {
    const db = client.db(dbName);
    await writeLine(
      gzip,
      JSON.stringify({
        __meta__: true,
        formatVersion: FORMAT_VERSION,
        sourceDb: dbName,
        storePrefix,
        encrypted: isEncrypted,
        createdAt: createdAtIso,
      }) + "\n",
    );

    const collections = await db.listCollections().toArray();
    for (const col of collections) {
      const { name, type } = col;
      const options = (col as { options?: Record<string, unknown> }).options;

      if (type === "view") {
        console.log(`  ⚠ skipping view "${name}" (views have no stored documents)`);
        continue;
      }

      let indexes: any[] = [];
      try {
        indexes = await db.collection(name).indexes();
      } catch (idxErr) {
        console.warn(`  ⚠ could not read indexes for "${name}": ${(idxErr as Error).message}`);
      }

      await writeLine(
        gzip,
        JSON.stringify({
          __collection__: name,
          options: options ?? {},
          indexes: indexes ?? [],
        }) + "\n",
      );

      const cursor = db.collection(name).find({}, { promoteValues: false }).batchSize(BATCH_SIZE);
      let count = 0;
      for await (const doc of cursor) {
        await writeLine(gzip, BSON.EJSON.stringify(doc, { relaxed: false }) + "\n");
        count++;
        totalDocs++;
        if (count % YIELD_INTERVAL_DOCS === 0) {
          await new Promise<void>((r) => setImmediate(r));
        }
      }
      collectionStats.push({
        name,
        documentCount: count,
        indexCount: indexes.length,
      });
      console.log(`  ${name}: ${count} documents (${indexes.length} indexes captured)`);
    }

    gzip.end();
    await streamFinished;
    fs.renameSync(tempPath, archivePath);
  } catch (err) {
    try {
      gzip.destroy();
      fileStream.destroy();
    } catch {
      // Ignore stream destroy errors
    }
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {
      // Non-blocking cleanup
    }
    throw err;
  } finally {
    await client.close();
  }

  const durationMs = Date.now() - startedAt;
  const stats = fs.statSync(archivePath);
  const plaintextSha256 = plaintextHash.digest("hex");
  const finalSha256 = isEncrypted ? ciphertextHash.digest("hex") : plaintextSha256;
  const durationSec = (durationMs / 1000).toFixed(1);

  const result: BackupResult = {
    backupId,
    archivePath,
    manifestPath,
    filename,
    sha256: finalSha256,
    plaintextSha256,
    encrypted: isEncrypted,
    storePrefix,
    fileSizeBytes: stats.size,
    totalDocuments: totalDocs,
    collectionsCount: collectionStats.length,
    collections: collectionStats,
    sourceDb: dbName,
    createdAt: createdAtIso,
    durationMs,
  };

  fs.writeFileSync(manifestPath, JSON.stringify(result, null, 2), "utf8");

  console.log(
    `✅ Backup complete: ${totalDocs} documents across ${collectionStats.length} collections, ` +
      `${(stats.size / 1024 / 1024).toFixed(2)} MB (gzip=${gzipLevel}) in ${durationSec}s`,
  );
  console.log(`   SHA-256 Checksum: ${finalSha256}`);
  console.log(`   Manifest created: ${manifestPath}`);

  // Keep at least 1 local copy right here until uploadBackupToR2 completes (or indefinitely if R2 disabled)
  const localKeep = Math.max(1, parseInt(env.BACKUP_KEEP_LOCAL_COPIES || "1", 10) || 1);
  pruneOldLocalBackups(backupDir, localKeep);

  return result;
}

export async function runBackup(): Promise<string> {
  const result = await runBackupDetailed();
  return result.archivePath;
}

function buildDecryptedGunzipStream(archivePath: string, rawEncryptionKey?: string): NodeJS.ReadableStream {
  const fd = fs.openSync(archivePath, "r");
  const stats = fs.fstatSync(fd);
  const header = Buffer.alloc(ENCRYPTED_MAGIC.length + IV_BYTES);
  const bytesRead = fs.readSync(fd, header, 0, header.length, 0);

  if (bytesRead >= ENCRYPTED_MAGIC.length && header.subarray(0, ENCRYPTED_MAGIC.length).equals(ENCRYPTED_MAGIC)) {
    const minSize = ENCRYPTED_MAGIC.length + IV_BYTES + AUTH_TAG_BYTES;
    if (stats.size < minSize) {
      fs.closeSync(fd);
      throw new Error(`Encrypted backup archive is truncated or corrupt: ${archivePath}`);
    }

    const key = resolveBackupEncryptionKey(rawEncryptionKey);
    if (!key) {
      fs.closeSync(fd);
      throw new Error(
        `Archive "${path.basename(archivePath)}" is AES-256-GCM encrypted. ` +
          "Provide BACKUP_ENCRYPTION_KEY in .env or --encryption-key=<key> to restore.",
      );
    }

    const iv = header.subarray(ENCRYPTED_MAGIC.length, ENCRYPTED_MAGIC.length + IV_BYTES);
    const authTag = Buffer.alloc(AUTH_TAG_BYTES);
    fs.readSync(fd, authTag, 0, AUTH_TAG_BYTES, stats.size - AUTH_TAG_BYTES);
    fs.closeSync(fd);

    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);

    const encryptedPayloadEnd = stats.size - AUTH_TAG_BYTES - 1;
    const readStream =
      encryptedPayloadEnd >= header.length
        ? fs.createReadStream(archivePath, { start: header.length, end: encryptedPayloadEnd })
        : fs.createReadStream(archivePath, { start: header.length, end: header.length - 1 });

    const gunzip = zlib.createGunzip();
    readStream.on("error", (err) => gunzip.destroy(err));
    decipher.on("error", (err) =>
      gunzip.destroy(new Error(`Backup decryption failed (invalid BACKUP_ENCRYPTION_KEY or tampered file): ${err.message}`)),
    );
    return readStream.pipe(decipher).pipe(gunzip);
  }

  fs.closeSync(fd);
  const readStream = fs.createReadStream(archivePath);
  const gunzip = zlib.createGunzip();
  readStream.on("error", (err) => gunzip.destroy(err));
  return readStream.pipe(gunzip);
}

/**
 * Restores a database backup from an encrypted or unencrypted archive with SHA-256 verification and index restoration.
 */
export async function runRestore(archivePath: string, targetUri: string, opts: RunRestoreOptions = {}): Promise<void> {
  if (!fs.existsSync(archivePath)) {
    throw new Error(`Archive not found: ${archivePath}`);
  }

  const shouldVerifyChecksum = opts.verifyChecksum !== false;
  let expectedHash = opts.expectedSha256;

  if (!expectedHash) {
    const companionManifest = `${archivePath}.meta.json`;
    if (fs.existsSync(companionManifest)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(companionManifest, "utf8"));
        if (manifest.sha256) {
          expectedHash = manifest.sha256;
          console.log(`  Found companion manifest: expecting SHA-256 ${expectedHash?.slice(0, 16)}...`);
        }
      } catch (err) {
        console.warn(`  ⚠ Could not read companion manifest ${companionManifest}:`, (err as Error).message);
      }
    }
  }

  if (shouldVerifyChecksum && typeof expectedHash === "string" && expectedHash.trim()) {
    console.log(`▶ Verifying SHA-256 integrity for ${path.basename(archivePath)}...`);
    const actualHash = await calculateFileSha256(archivePath);
    if (actualHash.toLowerCase() !== expectedHash.toLowerCase()) {
      throw new Error(
        `SHA-256 verification failed! Archive may be corrupted or tampered with.\n` +
          `  Expected: ${expectedHash}\n` +
          `  Actual:   ${actualHash}`,
      );
    }
    console.log(`✅ SHA-256 integrity verified (${actualHash})`);
  }

  const liveUri = process.env.MONGO_URL ?? process.env.DATABASE_URL;
  const targetIsLive = Boolean(liveUri) && targetUri === liveUri;

  if (targetIsLive && !opts.allowProduction) {
    throw new Error(
      `The restore target matches the live production database ("${dbNameFromUri(targetUri)}"). ` +
        "This would overwrite current production data. " +
        "If this is genuinely a disaster-recovery restore, pass --confirm-production.",
    );
  }

  const targetDbName = dbNameFromUri(targetUri);
  console.log(`▶ Restoring into database "${targetDbName}"${targetIsLive ? "  ⚠ THIS IS PRODUCTION" : ""}`);
  console.log(`  Source archive: ${archivePath}`);

  // Validate encryption key and open input stream BEFORE connecting to MongoDB so missing/wrong key fails fast
  const inputStream = buildDecryptedGunzipStream(archivePath, opts.encryptionKey);
  const client = await MongoClient.connect(targetUri);
  const startedAt = Date.now();
  let totalDocs = 0;
  let collectionsRestored = 0;
  const shouldRecreateIndexes = opts.recreateIndexes !== false;

  try {
    const db = client.db(targetDbName);
    const rl = readline.createInterface({
      input: inputStream,
      crlfDelay: Infinity,
    });

    let streamErr: Error | null = null;
    inputStream.on("error", (err) => {
      streamErr = err;
      rl.close();
    });

    let currentCollection: string | null = null;
    let currentIndexes: any[] = [];
    let currentCount = 0;
    let batch: Document[] = [];

    const flush = async () => {
      if (!currentCollection || batch.length === 0) return;
      await db.collection(currentCollection).insertMany(batch, { ordered: true });
      totalDocs += batch.length;
      currentCount += batch.length;
      batch = [];
    };

    const applyIndexes = async (name: string, indexes: any[]) => {
      if (!shouldRecreateIndexes || !indexes || indexes.length === 0) return;
      let created = 0;
      for (const idx of indexes) {
        if (idx.name === "_id_") continue;
        const { v: _v, ns: _ns, key, ...indexOptions } = idx;
        try {
          await db.collection(name).createIndex(key, indexOptions);
          created++;
        } catch (idxErr) {
          console.warn(`    ⚠ index "${idx.name}" notice on "${name}": ${(idxErr as Error).message}`);
        }
      }
      if (created > 0) {
        console.log(`    recreated ${created} index(es) on "${name}"`);
      }
    };

    const resetCollection = async (name: string, options: Record<string, unknown>) => {
      if (options?.capped) {
        try {
          await db.dropCollection(name);
        } catch (err) {
          if (!(err instanceof MongoServerError && err.codeName === "NamespaceNotFound")) throw err;
        }
        await db.createCollection(name, options as any);
      } else {
        try {
          await db.createCollection(name);
        } catch (err) {
          if (!(err instanceof MongoServerError && (err.codeName === "NamespaceExists" || err.code === 48))) {
            throw err;
          }
        }
        await db.collection(name).deleteMany({});
      }
    };

    const finalizeCollection = async () => {
      await flush();
      if (currentCollection) {
        await applyIndexes(currentCollection, currentIndexes);
        console.log(`    ${currentCollection}: ${currentCount} documents restored`);
      }
    };

    const startCollection = async (name: string, options: Record<string, unknown>, indexes: any[] = []) => {
      await finalizeCollection();
      currentCollection = name;
      currentIndexes = indexes;
      currentCount = 0;
      await resetCollection(name, options);
      collectionsRestored++;
      console.log(`  ▶ ${name}`);
    };

    for await (const line of rl) {
      if (!line.trim()) continue;
      const probe = JSON.parse(line);

      if (probe.__meta__) {
        console.log(`  Backup metadata: sourceDb="${probe.sourceDb}", createdAt=${probe.createdAt}, formatVersion=${probe.formatVersion}`);
        continue;
      }
      if (probe.__collection__) {
        await startCollection(probe.__collection__, probe.options ?? {}, probe.indexes ?? []);
        continue;
      }

      batch.push(BSON.EJSON.parse(line, { relaxed: false }) as Document);
      if (batch.length >= BATCH_SIZE) await flush();
    }

    if (streamErr) {
      throw streamErr;
    }

    await finalizeCollection();
  } finally {
    await client.close();
  }

  const durationSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`✅ Restore complete: ${totalDocs} documents across ${collectionsRestored} collections in ${durationSec}s.`);
}

/**
 * Uploads a backup archive and manifest via multipart R2 stream, verifies upload,
 * applies remote retention strictly scoped to the store's prefix, and trims local disk copies.
 */
export async function uploadBackupToR2(archivePath: string): Promise<UploadResult> {
  if (!fs.existsSync(archivePath)) {
    throw new Error(`Backup archive does not exist: ${archivePath}`);
  }

  if (!isBackupStorageConfigured()) {
    throw new Error(
      "Dedicated Cloudflare R2 backup storage is not configured in .env. " +
        "Ensure BACKUP_R2_ACCESS_KEY_ID, BACKUP_R2_SECRET_ACCESS_KEY, BACKUP_R2_BUCKET_NAME (distinct from R2_BUCKET_NAME), and BACKUP_R2_ACCOUNT_ID are set.",
    );
  }

  const s3 = getBackupR2Client();
  const bucket = getBackupBucketName();
  const filename = path.basename(archivePath);
  const companionManifest = `${archivePath}.meta.json`;

  let manifestData: any = {};
  let sha256 = "";
  if (fs.existsSync(companionManifest)) {
    try {
      manifestData = JSON.parse(fs.readFileSync(companionManifest, "utf8"));
      sha256 = manifestData.sha256;
    } catch {
      console.warn("  ⚠ Could not read local manifest file, recomputing checksum...");
    }
  }

  if (!sha256) {
    sha256 = await calculateFileSha256(archivePath);
    manifestData.sha256 = sha256;
    manifestData.filename = filename;
    manifestData.createdAt = manifestData.createdAt || new Date().toISOString();
  }

  const storePrefix = manifestData.storePrefix || getStoreBackupPrefix(manifestData.sourceDb);
  manifestData.storePrefix = storePrefix;

  const archiveKey = `${storePrefix}${filename}`;
  const manifestKey = `${storePrefix}${filename}.meta.json`;

  console.log(`▶ Uploading backup to private Cloudflare R2 bucket "${bucket}"...`);
  console.log(`  Source: ${archivePath}`);
  console.log(`  Target Key: ${archiveKey}`);

  const fileStats = fs.statSync(archivePath);
  const fileStream = fs.createReadStream(archivePath);

  const multipartUpload = new Upload({
    client: s3,
    params: {
      Bucket: bucket,
      Key: archiveKey,
      Body: fileStream,
      ContentType: filename.endsWith(".enc") ? "application/octet-stream" : "application/gzip",
      Metadata: {
        "x-sha256": sha256,
        "x-created-at": manifestData.createdAt || new Date().toISOString(),
        "x-source-db": manifestData.sourceDb || "storra",
        "x-store-prefix": storePrefix,
        "x-encrypted": String(Boolean(manifestData.encrypted || filename.endsWith(".enc"))),
      },
    },
    partSize: 16 * 1024 * 1024,
    queueSize: 2,
  });

  await multipartUpload.done();
  await verifyR2ObjectUpload(archiveKey, fileStats.size);
  console.log(`  ✅ Archive uploaded & verified: ${archiveKey} (${(fileStats.size / 1024 / 1024).toFixed(2)} MB)`);

  const manifestBuffer = Buffer.from(JSON.stringify(manifestData, null, 2), "utf8");
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: manifestKey,
      Body: manifestBuffer,
      ContentType: "application/json",
      Metadata: {
        "x-sha256": sha256,
      },
    }),
  );
  console.log(`  ✅ Manifest uploaded successfully: ${manifestKey}`);

  await pruneR2Backups(storePrefix);

  const keepLocal = Math.max(0, parseInt(env.BACKUP_KEEP_LOCAL_COPIES || "0", 10) || 0);
  pruneOldLocalBackups(path.dirname(archivePath), keepLocal);

  return {
    archiveKey,
    manifestKey,
    sha256,
    bytesUploaded: fileStats.size,
    uploadedAt: new Date().toISOString(),
  };
}

/**
 * Enforces retention in Cloudflare R2 strictly within the current store's object prefix.
 * Defaults to keeping the 7 latest backups (configurable via BACKUP_MAX_COPIES).
 */
export async function pruneR2Backups(explicitPrefix?: string): Promise<number> {
  if (!isBackupStorageConfigured()) return 0;

  const s3 = getBackupR2Client();
  const bucket = getBackupBucketName();
  const storePrefix = explicitPrefix || getStoreBackupPrefix();

  const maxCopies = Math.max(1, parseInt(env.BACKUP_MAX_COPIES || env.BACKUP_RETENTION_COUNT || "7", 10) || 7);
  console.log(`▶ Evaluating R2 retention for prefix "${storePrefix}" (keeping latest ${maxCopies} backup copies)...`);

  const listResponse = await s3.send(
    new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: storePrefix,
    }),
  );

  const objects = listResponse.Contents || [];
  const archiveObjects = objects.filter((o) => o.Key && isBackupArchiveFilename(o.Key));

  if (archiveObjects.length <= maxCopies) {
    console.log(`  Total R2 backups (${archiveObjects.length}) is within retention limit (${maxCopies}). No pruning needed.`);
    return 0;
  }

  archiveObjects.sort((a, b) => (b.LastModified?.getTime() ?? 0) - (a.LastModified?.getTime() ?? 0));

  const toPrune = archiveObjects.slice(maxCopies);
  let prunedCount = 0;

  for (const obj of toPrune) {
    if (!obj.Key) continue;
    console.log(`  Pruning older backup from R2: ${obj.Key}`);
    try {
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: obj.Key }));
      await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: `${obj.Key}.meta.json` }));
      prunedCount++;
    } catch (delErr) {
      console.warn(`  ⚠ Failed to delete ${obj.Key}:`, (delErr as Error).message);
    }
  }

  console.log(`✅ R2 retention pruning complete: kept ${maxCopies} latest backups, removed ${prunedCount} old backup(s).`);
  return prunedCount;
}
