#!/usr/bin/env node
/**
 * ============================================================================
 * STORRA 1-CLICK DATABASE BACKUP TOOL
 * ============================================================================
 * Production-ready, zero-external-binary database backup utility for Storra
 * stores running under the Isolated Single-Tenant Architecture.
 *
 * Features:
 * - 100% portable pure Node.js streaming (no mongodump binary required)
 * - Canonical EJSON serialization (preserves ObjectId, Date, Long, Double)
 * - Captures collection options AND index definitions
 * - Native Gzip compression (.ndjson.gz) with streaming backpressure control
 * - Automatic retention policy pruning (keeps latest N backups)
 * - Optional automated Cloudflare R2 / AWS S3 off-site sync
 * - Works across cPanel, VPS, Docker, Windows, and Linux
 *
 * Usage:
 *   node backend/scripts/backupStore.js [options]
 *   npm run store:backup -- [options]
 *
 * Options:
 *   --env <path>        Path to store-specific .env (e.g. .env.freshmart)
 *   --store <name>      Store name tag (e.g. "freshmart")
 *   --url <uri>         MongoDB connection URI (overrides .env)
 *   --out <dir>         Backup directory (default: ./backups)
 *   --retention <count> Number of recent backups to keep (default: 14)
 *   --upload-r2         Upload archive to Cloudflare R2 off-site bucket
 * ============================================================================
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { randomUUID } = require("node:crypto");
const { pipeline } = require("node:stream/promises");

// Parse CLI flags
function parseArgs(customArgv) {
  const args = {};
  const raw = customArgv || process.argv.slice(2);
  for (let i = 0; i < raw.length; i++) {
    const arg = raw[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = raw[i + 1];
      if (next && !next.startsWith("--")) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    }
  }
  return args;
}

// Extract database name from MongoDB URI
function dbNameFromUri(uri) {
  try {
    const cleanUri = uri.split("?")[0];
    const slashIdx = cleanUri.lastIndexOf("/");
    if (slashIdx !== -1 && slashIdx < cleanUri.length - 1) {
      return cleanUri.substring(slashIdx + 1);
    }
    return "storra_db";
  } catch {
    return "storra_db";
  }
}

// Locate target .env file
function resolveEnv(envArg) {
  const candidates = [
    envArg,
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "backend", ".env"),
    path.resolve(__dirname, "../..", ".env"),
  ].filter(Boolean);

  for (const c of candidates) {
    if (fs.existsSync(c)) return path.resolve(c);
  }
  return null;
}

// Parse KEY=VALUE from .env
function parseEnvFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return {};
  const content = fs.readFileSync(filePath, "utf-8");
  const env = {};
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx !== -1) {
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      env[key] = val;
    }
  }
  return env;
}

// Prune old backups past retention limit
function pruneOldBackups(dir, storeSlug, keep) {
  if (!fs.existsSync(dir)) return;
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".ndjson.gz") && f.includes(storeSlug))
    .map((f) => ({ name: f, mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);

  for (const f of files.slice(keep)) {
    try {
      fs.unlinkSync(path.join(dir, f.name));
      console.log(`  🗑️  Pruned old backup: ${f.name}`);
    } catch (err) {
      console.warn(`  ⚠️  Failed to prune ${f.name}:`, err.message);
    }
  }
}

// Optional Cloudflare R2 / AWS S3 uploader
async function uploadToR2(filePath, r2Key, r2Config) {
  try {
    const s3Path = require.resolve("@aws-sdk/client-s3", { paths: [process.cwd(), path.join(process.cwd(), "backend"), path.resolve(__dirname, ".."), __dirname] });
    const { S3Client, PutObjectCommand } = require(s3Path);
    if ((!r2Config.endpoint && !r2Config.accountId) || !r2Config.accessKeyId || !r2Config.secretAccessKey || !r2Config.bucketName) {
      console.log("  ℹ️  R2 upload skipped: Incomplete R2 credentials in environment.");
      return false;
    }

    const s3 = new S3Client({
      region: "auto",
      endpoint: r2Config.endpoint || `https://${r2Config.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: r2Config.accessKeyId,
        secretAccessKey: r2Config.secretAccessKey,
      },
    });

    const fileStream = fs.createReadStream(filePath);
    const stat = fs.statSync(filePath);

    await s3.send(
      new PutObjectCommand({
        Bucket: r2Config.bucketName,
        Key: r2Key,
        Body: fileStream,
        ContentLength: stat.size,
        ContentType: "application/gzip",
      })
    );
    console.log(`  ☁️  Off-Site R2 Sync: Successfully uploaded to r2://${r2Config.bucketName}/${r2Key}`);
    return true;
  } catch (err) {
    console.warn(`  ⚠️  R2 upload failed: ${err.message}`);
    return false;
  }
}

/**
 * Core programmatic backup function
 * @param {{
 *   env?: string, url?: string, store?: string, out?: string, retention?: number | string,
 *   uploadR2?: boolean, "upload-r2"?: boolean, r2AccountId?: string, r2AccessKeyId?: string,
 *   r2SecretAccessKey?: string, r2BucketName?: string, r2Endpoint?: string, db?: import("mongodb").Db,
 *   signal?: AbortSignal, skipCollection?: string, skipCollections?: string[]
 * }} [options]
 */
async function runBackup(options = {}) {
  const envPath = options.db ? null : resolveEnv(options.env);
  const fileEnv = envPath ? parseEnvFile(envPath) : {};

  const mongoUrl = options.url || process.env.MONGO_URL || fileEnv.MONGO_URL;
  if (!options.db && !mongoUrl) {
    throw new Error("MONGO_URL not found in environment, arguments, or .env file.");
  }

  const storeTag = options.store || fileEnv.STORE_NAME || "storra-store";
  const safeStoreName = storeTag.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const backupDir = path.resolve(options.out || fileEnv.BACKUP_DIR || "backups");
  fs.mkdirSync(backupDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const archiveFilename = `backup_${safeStoreName}_${timestamp}.ndjson.gz`;
  const archivePath = path.join(backupDir, archiveFilename);

  const dbName = options.db?.databaseName || dbNameFromUri(mongoUrl);
  const log = options.db ? () => {} : console.log;

  log(`\n▶ Starting backup for store: "${storeTag}"`);
  log(`  • Database:   ${dbName}`);
  log(`  • Archive:    ${archivePath}`);

  // Resolve MongoDB driver or Mongoose (search both repo root and backend/node_modules)
  const moduleSearchPaths = [process.cwd(), path.join(process.cwd(), "backend"), path.resolve(__dirname, ".."), __dirname];
  let MongoClient;
  let BSON;
  try {
    const mongoPkg = require(require.resolve("mongodb", { paths: moduleSearchPaths }));
    MongoClient = mongoPkg.MongoClient;
    BSON = mongoPkg.BSON;
  } catch {
    try {
      const mongoose = require(require.resolve("mongoose", { paths: moduleSearchPaths }));
      MongoClient = mongoose.mongo.MongoClient;
      BSON = mongoose.mongo.BSON;
    } catch {
      throw new Error("MongoDB client library not found. Run 'npm install mongodb' or 'npm install mongoose'.");
    }
  }

  const startedAt = Date.now();
  const client = options.db ? null : await MongoClient.connect(mongoUrl, { serverSelectionTimeoutMS: 8000 });
  const db = options.db || client.db(dbName);
  const partialPath = `${archivePath}.${randomUUID()}.partial`;
  const { signal, skipCollection, skipCollections = [] } = options;

  let totalDocs = 0;
  let collectionCount = 0;

  async function* dump() {
    yield JSON.stringify({
      __meta__: true,
      formatVersion: 2,
      storeName: storeTag,
      sourceDb: dbName,
      createdAt: new Date().toISOString(),
    }) + "\n";

    const collections = await db.listCollections({}, { signal }).toArray();
    for (const { name, type, options } of collections) {
      signal?.throwIfAborted();
      if (type === "view" || name.startsWith("system.") || name === skipCollection || skipCollections.includes(name)) {
        continue;
      }

      collectionCount++;
      const collection = db.collection(name);
      const indexes = await collection.indexes({ signal }).catch((error) => {
        if (!client) throw error;
        return [];
      });
      yield JSON.stringify({
        __collection__: name,
        options: options || {},
        indexes: indexes.filter((index) => index.name !== "_id_"),
      }) + "\n";

      const cursor = collection.find({}, { promoteValues: false, signal });
      let count = 0;
      for await (const document of cursor) {
        signal?.throwIfAborted();
        yield BSON.EJSON.stringify(document, { relaxed: false }) + "\n";
        count++;
        totalDocs++;
      }
      log(`    ✓ ${name}: ${count} documents`);
    }
  }

  try {
    await pipeline(
      dump(),
      zlib.createGzip({ level: 6 }),
      fs.createWriteStream(partialPath, { flags: "wx", mode: 0o600 }),
      { signal },
    );
    await fs.promises.rename(partialPath, archivePath);
  } finally {
    await Promise.all([
      fs.promises.rm(partialPath, { force: true }),
      client?.close(),
    ]);
  }

  const stat = fs.statSync(archivePath);
  const sizeMb = (stat.size / (1024 * 1024)).toFixed(2);
  const durationSec = ((Date.now() - startedAt) / 1000).toFixed(1);

  log(`  ✅ Backup complete: ${totalDocs} documents (${sizeMb} MB) in ${durationSec}s`);

  // Retention pruning
  const retention = Math.max(1, parseInt(options.retention || fileEnv.BACKUP_RETENTION_COUNT || "14", 10));
  pruneOldBackups(backupDir, safeStoreName, retention);

  // Off-site Cloudflare R2 Upload
  let r2Uploaded = false;
  let r2Key = null;
  const shouldUploadR2 = options.uploadR2 || options["upload-r2"];

  if (shouldUploadR2) {
    const r2Config = {
      accountId: options.r2AccountId,
      endpoint: options.r2Endpoint || process.env.BACKUP_R2_ENDPOINT || fileEnv.BACKUP_R2_ENDPOINT,
      accessKeyId: options.r2AccessKeyId || process.env.BACKUP_R2_ACCESS_KEY_ID || fileEnv.BACKUP_R2_ACCESS_KEY_ID,
      secretAccessKey: options.r2SecretAccessKey || process.env.BACKUP_R2_SECRET_ACCESS_KEY || fileEnv.BACKUP_R2_SECRET_ACCESS_KEY,
      bucketName: options.r2BucketName || process.env.BACKUP_R2_BUCKET_NAME || fileEnv.BACKUP_R2_BUCKET_NAME,
    };
    r2Key = `backups/${safeStoreName}/${archiveFilename}`;
    r2Uploaded = await uploadToR2(archivePath, r2Key, r2Config);
    if (!r2Uploaded) throw new Error("Backup archive was created locally but R2 upload failed");
  }

  return {
    success: true,
    store: storeTag,
    storeSlug: safeStoreName,
    dbName,
    archivePath,
    archiveFilename,
    archiveSizeMb: sizeMb,
    collectionCount,
    totalDocs,
    durationSec,
    r2Uploaded,
    r2Key,
  };
}

async function main() {
  const args = parseArgs();
  console.log("================================================================");
  console.log("   📦 STORRA 1-CLICK DATABASE BACKUP UTILITY");
  console.log("================================================================");

  try {
    const result = await runBackup(args);
    console.log("\n================================================================");
    console.log("   🎉 DATABASE BACKUP COMPLETED SUCCESSFULLY");
    console.log("================================================================");
    console.log(`📊 Store:             ${result.store}`);
    console.log(`📊 Total Collections: ${result.collectionCount}`);
    console.log(`📊 Total Documents:   ${result.totalDocs}`);
    console.log(`📦 Archive Size:      ${result.archiveSizeMb} MB`);
    console.log(`⏱️  Duration:          ${result.durationSec}s`);
    console.log(`📁 File Saved:        ${result.archivePath}`);
    if (result.r2Uploaded) {
      console.log(`☁️  Cloudflare R2:     Synced (${result.r2Key})`);
    }
    console.log("================================================================\n");
  } catch (err) {
    console.error("\n❌ Backup failed:", err.message || err);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { main, runBackup, parseArgs, dbNameFromUri };
