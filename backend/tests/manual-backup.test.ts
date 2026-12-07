import assert from "node:assert/strict";
import { writeFile, rm } from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";

Object.assign(process.env, { NODE_ENV: "test", MONGO_URL: "mongodb://localhost/test", JWT_SECRET: "test",
  STORAGE_PROVIDER: "cloudinary", BACKUP_STORE_ID: "test-store", BACKUP_R2_ENDPOINT: "https://test.r2.cloudflarestorage.com",
  BACKUP_R2_ACCESS_KEY_ID: "key", BACKUP_R2_SECRET_ACCESS_KEY: "secret", BACKUP_R2_BUCKET_NAME: "private-test", BACKUP_SCHEDULE_ENABLED: "false" });
delete process.env.ENV_FILE;

async function main() {
  const backupModule = require("../src/services/storeBackup.cjs");
  let backupOptions: any;
  backupModule.runBackup = async (options: any) => {
    backupOptions = options;
    await writeFile(path.join(options.out, "backup_test.ndjson.gz"), "test archive");
    return { archiveFilename: "backup_test.ndjson.gz", r2Uploaded: true };
  };
  require("../src/utils/auditLog").createAuditLog = async () => {};
  const { User } = require("../src/models/mongoose");
  User.exists = async () => true;
  let record: any = null;
  const jobs = {
    findOne: async () => record,
    findOneAndUpdate: async (_filter: any, update: any) => {
      if (record?.job.status === "running") throw Object.assign(new Error("locked"), { code: 11000 });
      const old = record; record = { ...(record || {}), _id: "manual-backup", job: update.$set.job }; return old;
    },
    updateOne: async (_filter: any, update: any) => { record.job.status = update.$set["job.status"]; if (update.$set.latest) record.latest = update.$set.latest; return { matchedCount: 1 }; },
  };
  const db: any = { databaseName: "test", client: { options: { hosts: ["localhost"] } }, collection: (name: string) => name === "manualbackupjobs" ? jobs : { findOne: async () => null } };
  Object.defineProperty(mongoose.connection, "db", { value: db, configurable: true });
  Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
  const { startManualBackup, getManualBackup } = require("../src/controllers/manualBackup.controller");
  const req: any = { user: { id: "0123456789abcdef01234567", role: "SUPER_ADMIN" }, headers: {} };
  const response = () => ({ code: 200, data: null as any, set() { return this; }, status(code: number) { this.code = code; return this; }, json(data: any) { this.data = data; return this; }, sendStatus(code: number) { this.code = code; return this; } });
  const first = response(); await startManualBackup(req, first); assert.equal(first.code, 202);
  const concurrent = response(); await startManualBackup(req, concurrent); assert.equal(concurrent.code, 409);
  for (let i = 0; i < 100 && record.job.status === "running"; i++) await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(record.job.status, "completed");
  assert.equal(backupOptions.uploadR2, true);
  assert.equal(backupOptions.r2BucketName, "private-test");
  const status = response(); await getManualBackup(req, status);
  assert.equal(status.data.r2Uploaded, true);
  assert.equal(status.data.downloadAvailable, true);
  assert.equal(status.data.r2Configuration, "ready");
  User.exists = async () => false;
  const denied = response(); await startManualBackup(req, denied); assert.equal(denied.code, 403);
  await rm(backupOptions.out, { recursive: true, force: true });
  console.log("Manual backup controller tests passed");
}
main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
