import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { createRequire } from "node:module";

const require = createRequire(__filename);
const { runBackup } = require("../src/services/storeBackup.cjs");
async function main() {
  const dir = await mkdtemp(path.join(tmpdir(), "storra-backup-test-"));
  try {
    const calls: any[] = [];
    (S3Client.prototype as any).send = async (command: any) => { calls.push(command); return {}; };
    const db = { databaseName: "test", listCollections: () => ({ toArray: async () => [] }) };
    const result = await runBackup({ db, store: "test-store", out: dir, uploadR2: true,
      r2Endpoint: "https://test.r2.cloudflarestorage.com", r2AccessKeyId: "key", r2SecretAccessKey: "secret", r2BucketName: "private-test" });
    assert.equal(result.r2Uploaded, true);
    assert.ok(calls[0] instanceof PutObjectCommand);
    assert.equal(calls[0].input.Bucket, "private-test");
    assert.match(calls[0].input.Key, /^backups\/test-store\/backup_/);
    const local = await runBackup({ db, store: "test-store", out: dir });
    assert.equal(local.r2Uploaded, false);
    assert.equal(calls.length, 1);
    (S3Client.prototype as any).send = async () => { throw new Error("simulated upload failure"); };
    await assert.rejects(() => runBackup({ db, store: "test-store", out: dir, uploadR2: true,
      r2Endpoint: "https://test.r2.cloudflarestorage.com", r2AccessKeyId: "key", r2SecretAccessKey: "secret", r2BucketName: "private-test" }), /R2 upload failed/);
    console.log("Backup upload tests passed");
  } finally { await rm(dir, { recursive: true, force: true }); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
