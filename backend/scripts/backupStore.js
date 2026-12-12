#!/usr/bin/env node
/**
 * ============================================================================
 * STORRA 1-CLICK DATABASE BACKUP CLI (v2 Engine Bridge)
 * ============================================================================
 * Invokes the authoritative TypeScript v2 backup engine
 * (src/services/databaseBackup.service.ts) with full EJSON, secondary index
 * capture, gzip compression, SHA-256 checksums, optional AES-256-GCM
 * encryption, and isolated private R2 multipart archival.
 *
 * Usage:
 *   node backend/scripts/backupStore.js [options]
 *   npm run store:backup -- [options]
 *
 * Options:
 *   --env <path>        Path to store-specific .env (e.g. .env.freshmart)
 *   --store <name>      Store prefix/name tag (e.g. "freshmart")
 *   --url <uri>         MongoDB connection URI (overrides .env)
 *   --out <dir>         Backup directory (default: ./backups)
 *   --retention <count> Number of recent backups to keep (default: 7)
 *   --upload-r2         Upload archive to private Cloudflare R2 bucket
 * ============================================================================
 */

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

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

function resolveEnv(envArg) {
  const candidates = [
    envArg,
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "backend", ".env"),
    path.resolve(__dirname, "..", ".env"),
  ].filter(Boolean);

  for (const c of candidates) {
    if (fs.existsSync(c)) return path.resolve(c);
  }
  return null;
}

function parseEnvFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return {};
  const content = fs.readFileSync(filePath, "utf-8");
  const parsed = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    parsed[key] = val;
  }
  return parsed;
}

function runBackup(options = {}) {
  const backendDir = path.resolve(__dirname, "..");
  const envPath = resolveEnv(options.env);
  const fileEnv = envPath ? parseEnvFile(envPath) : {};

  const childEnv = {
    ...process.env,
    ...fileEnv,
  };
  if (envPath) childEnv.ENV_FILE = envPath;
  if (options.url) childEnv.MONGO_URL = options.url;
  if (options.out) childEnv.BACKUP_DIR = path.resolve(options.out);
  if (options.store) childEnv.BACKUP_STORE_PREFIX = String(options.store);
  if (options.retention) {
    childEnv.BACKUP_MAX_COPIES = String(options.retention);
    childEnv.BACKUP_RETENTION_COUNT = String(options.retention);
  }
  if (!childEnv.NODE_ENV) childEnv.NODE_ENV = "production";

  const shouldUpload = Boolean(options.uploadR2 || options["upload-r2"]);
  const tsxCli = require.resolve("tsx/cli", { paths: [backendDir, process.cwd(), __dirname] });
  const script = `
    (async () => {
      const { runBackupDetailed, uploadBackupToR2 } = require("./src/services/databaseBackup.service");
      const res = await runBackupDetailed();
      let upload = null;
      if (${shouldUpload ? "true" : "false"}) {
        upload = await uploadBackupToR2(res.archivePath);
      }
      console.log("__STORRA_BACKUP_JSON__:" + JSON.stringify({
        success: true,
        store: ${JSON.stringify(options.store || fileEnv.STORE_NAME || "storra-store")},
        storeSlug: res.storePrefix,
        dbName: res.sourceDb,
        archivePath: res.archivePath,
        archiveFilename: res.filename,
        archiveSizeMb: (res.fileSizeBytes / (1024 * 1024)).toFixed(2),
        collectionCount: res.collectionsCount,
        totalDocs: res.totalDocuments,
        durationSec: (res.durationMs / 1000).toFixed(1),
        sha256: res.sha256,
        encrypted: res.encrypted,
        r2Uploaded: Boolean(upload),
        r2Key: upload ? upload.archiveKey : null,
      }));
    })().catch((err) => {
      console.error("❌ Backup failed:", err && err.message ? err.message : err);
      process.exit(1);
    });
  `;

  const proc = spawnSync(process.execPath, [tsxCli, "-e", script], {
    cwd: backendDir,
    env: childEnv,
    encoding: "utf-8",
    stdio: ["inherit", "pipe", "inherit"],
  });

  if (proc.stdout) {
    const lines = proc.stdout.split(/\r?\n/);
    for (const line of lines) {
      if (line.startsWith("__STORRA_BACKUP_JSON__:")) {
        // Parse structured summary without printing raw sentinel
        try {
          var parsedResult = JSON.parse(line.slice("__STORRA_BACKUP_JSON__:".length));
        } catch {}
      } else if (line) {
        console.log(line);
      }
    }
  }

  if (proc.status !== 0) {
    throw new Error(`Backup process exited with code ${proc.status}`);
  }

  return parsedResult || { success: true };
}

function main() {
  const args = parseArgs();
  console.log("================================================================");
  console.log("   📦 STORRA 1-CLICK DATABASE BACKUP UTILITY (v2)");
  console.log("================================================================");

  try {
    const result = runBackup(args);
    console.log("\n================================================================");
    console.log("   🎉 DATABASE BACKUP COMPLETED SUCCESSFULLY");
    console.log("================================================================");
    if (result.archiveFilename) {
      console.log(`📊 Store:             ${result.store}`);
      console.log(`📊 Total Collections: ${result.collectionCount}`);
      console.log(`📊 Total Documents:   ${result.totalDocs}`);
      console.log(`📦 Archive Size:      ${result.archiveSizeMb} MB`);
      console.log(`🔒 Encrypted:         ${result.encrypted ? "Yes (AES-256-GCM)" : "No"}`);
      console.log(`🔑 SHA-256:           ${result.sha256}`);
      console.log(`⏱️  Duration:          ${result.durationSec}s`);
      console.log(`📁 File Saved:        ${result.archivePath}`);
      if (result.r2Uploaded) {
        console.log(`☁️  Cloudflare R2:     Synced (${result.r2Key})`);
      }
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

module.exports = { main, runBackup, parseArgs };
