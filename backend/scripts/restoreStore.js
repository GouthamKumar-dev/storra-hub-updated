#!/usr/bin/env node
/**
 * ============================================================================
 * STORRA 1-CLICK DATABASE RESTORE & DISASTER RECOVERY TOOL (v2 Engine Bridge)
 * ============================================================================
 * Restores both encrypted (.ndjson.gz.enc) and unencrypted (.ndjson.gz) backups
 * via the authoritative v2 engine (src/services/databaseBackup.service.ts).
 *
 * Options:
 *   --archive <path>        Path to backup archive (required unless --latest)
 *   --env <path>            Path to store-specific .env
 *   --url <mongodb_uri>     Target MongoDB URI (overrides .env)
 *   --checksum <sha256>     Optional expected SHA-256 digest
 *   --encryption-key <key>  Optional AES-256-GCM decryption key
 *   --confirm-production    Required if restoring into live production database
 *   --latest                Auto-resolve newest backup in --dir
 *   --dir <path>            Backup directory (default: ./backups)
 * ============================================================================
 */

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

function parseArgs() {
  const args = {};
  const raw = process.argv.slice(2);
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

function main() {
  const args = parseArgs();
  const backendDir = path.resolve(__dirname, "..");
  let archivePath = args.archive || args.file;

  if (!archivePath && args.latest) {
    const backupDir = path.resolve(args.dir || path.join(backendDir, "backups"));
    if (fs.existsSync(backupDir)) {
      const candidates = fs
        .readdirSync(backupDir)
        .filter((f) => f.endsWith(".ndjson.gz") || f.endsWith(".ndjson.gz.enc"))
        .map((f) => ({ name: f, mtime: fs.statSync(path.join(backupDir, f)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);
      if (candidates.length > 0) {
        archivePath = path.join(backupDir, candidates[0].name);
      }
    }
  }

  if (!archivePath) {
    console.error("❌ ERROR: Missing archive path (--archive <path> or --latest).");
    process.exit(1);
  }

  const resolvedArchive = path.resolve(archivePath);
  const envPath = resolveEnv(args.env);
  const fileEnv = envPath ? parseEnvFile(envPath) : {};
  const targetUri = args.url || args.uri || process.env.MONGO_URL || fileEnv.MONGO_URL;

  if (!targetUri) {
    console.error("❌ ERROR: Target MongoDB URI is required (--url <uri> or MONGO_URL in --env).");
    process.exit(1);
  }

  const childEnv = {
    ...process.env,
    ...fileEnv,
  };
  if (envPath) childEnv.ENV_FILE = envPath;
  if (!childEnv.NODE_ENV) childEnv.NODE_ENV = "production";

  const tsxCli = require.resolve("tsx/cli", { paths: [backendDir, process.cwd(), __dirname] });
  const cliArgs = [
    tsxCli,
    path.join(backendDir, "scripts", "restore.ts"),
    `--archive=${resolvedArchive}`,
    `--uri=${targetUri}`,
  ];
  if (args.checksum) cliArgs.push(`--checksum=${args.checksum}`);
  if (args["encryption-key"]) cliArgs.push(`--encryption-key=${args["encryption-key"]}`);
  if (args["confirm-production"]) cliArgs.push("--confirm-production");

  const proc = spawnSync(process.execPath, cliArgs, {
    cwd: backendDir,
    env: childEnv,
    stdio: "inherit",
  });

  process.exit(proc.status ?? 0);
}

if (require.main === module) {
  main();
}

module.exports = { main, parseArgs };
