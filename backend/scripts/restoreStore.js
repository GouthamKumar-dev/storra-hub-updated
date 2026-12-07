#!/usr/bin/env node
/**
 * ============================================================================
 * STORRA 1-CLICK DATABASE RESTORE & DISASTER RECOVERY TOOL
 * ============================================================================
 * Restores a Storra backup (.ndjson.gz) produced by backupStore.js directly
 * via the MongoDB driver.
 *
 * Features:
 * - Production safeguard (requires --confirm-production if target equals live DB)
 * - Restores collection options (capped collections recreated with exact size)
 * - Reconstructs collection indexes recorded during backup
 * - Accurate BSON EJSON decoding (ObjectId, Date, Double, Long preserved)
 * - High-speed batched insertions (500 docs per chunk)
 * - Dry-run mode (--dry-run) to inspect contents without modifying database
 *
 * Usage:
 *   node backend/scripts/restoreStore.js [options]
 *   npm run store:restore -- [options]
 *
 * Options:
 *   --archive <path>        Path to .ndjson.gz backup archive (required)
 *   --env <path>            Path to store-specific .env (e.g. .env.freshmart)
 *   --url <mongodb_uri>     Target MongoDB URI (overrides .env)
 *   --confirm-production    Required if restoring into live production database
 *   --dry-run               Inspect archive without writing to database
 *   --batch <size>          Batch size for bulk inserts (default: 500)
 * ============================================================================
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const readline = require("readline");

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

async function main() {
  const args = parseArgs();
  console.log("================================================================");
  console.log("   🔄 STORRA 1-CLICK DATABASE RESTORE & DISASTER RECOVERY");
  console.log("================================================================");

  let archivePath = null;
  const backupDir = path.resolve(args.dir || "backups");

  // Auto-resolve latest backup if requested or if --store is provided without --archive
  if (args.latest || (!args.archive && !args.file && args.store)) {
    const storePattern = args.store ? String(args.store).toLowerCase().replace(/[^a-z0-9]+/g, "-") : "";
    if (fs.existsSync(backupDir)) {
      const candidates = fs
        .readdirSync(backupDir)
        .filter((f) => f.endsWith(".ndjson.gz") && (!storePattern || f.includes(storePattern)))
        .map((f) => ({ name: f, mtime: fs.statSync(path.join(backupDir, f)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);

      if (candidates.length > 0) {
        archivePath = path.join(backupDir, candidates[0].name);
        console.log(`🔍 Auto-resolved newest backup archive: ${candidates[0].name}`);
      }
    }
  }

  if (!archivePath) {
    const archiveArg = args.archive || args.file;
    if (!archiveArg) {
      console.error("❌ ERROR: Missing archive path.");
      console.error("   Usage: node backend/scripts/restoreStore.js --archive <path> [--env <path>]");
      console.error("   Or:    node backend/scripts/restoreStore.js --store <storeSlug> --latest");
      process.exit(1);
    }
    archivePath = path.resolve(archiveArg);
  }

  if (!fs.existsSync(archivePath)) {
    console.error(`❌ ERROR: Archive file not found: ${archivePath}`);
    process.exit(1);
  }

  const envPath = resolveEnv(args.env);
  const fileEnv = envPath ? parseEnvFile(envPath) : {};
  const mongoUrl = args.url || process.env.MONGO_URL || fileEnv.MONGO_URL;

  if (!mongoUrl && !args["dry-run"]) {
    console.error("❌ ERROR: MONGO_URL not found in environment or .env file.");
    console.error("   Please provide --env <path> or --url <mongodb_uri>");
    process.exit(1);
  }

  // Safety Check: Overwriting Production
  const liveEnvUrl = process.env.MONGO_URL || fileEnv.MONGO_URL;
  const isTargetLive = Boolean(liveEnvUrl && mongoUrl === liveEnvUrl);

  if (isTargetLive && !args["confirm-production"] && !args["dry-run"]) {
    console.error("\n🛑 SAFETY WARNING: Target database matches the LIVE active database!");
    console.error("   Restoring will overwrite current live store data.");
    console.error("   If this is an intentional Disaster Recovery restore, pass --confirm-production\n");
    process.exit(1);
  }

  const dbName = mongoUrl ? dbNameFromUri(mongoUrl) : "unknown";
  const maskedUri = mongoUrl ? mongoUrl.replace(/\/\/([^:]+):([^@]+)@/, "//***:***@") : "N/A";
  const isDryRun = Boolean(args["dry-run"]);
  const batchSize = Math.max(1, parseInt(args.batch || "500", 10));

  console.log(`📍 Archive File:     ${archivePath}`);
  console.log(`📍 Target Database:  ${dbName} (${maskedUri})`);
  console.log(`📍 Dry-Run Mode:     ${isDryRun ? "YES (simulation only)" : "NO (live restore)"}`);
  if (isTargetLive && !isDryRun) {
    console.log("⚠️  RESTORE TARGET:   LIVE PRODUCTION (Confirmed)");
  }

  // Resolve MongoDB driver or Mongoose (search both repo root and backend/node_modules)
  const moduleSearchPaths = [process.cwd(), path.join(process.cwd(), "backend"), path.resolve(__dirname, ".."), __dirname];
  let MongoClient = null;
  let BSON = null;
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
      if (!isDryRun) {
        console.error("❌ MongoDB client library not found. Run 'npm install mongodb' or 'npm install mongoose'.");
        process.exit(1);
      }
    }
  }

  let client = null;
  let db = null;
  if (!isDryRun) {
    console.log("\n⏳ Connecting to target database...");
    client = await MongoClient.connect(mongoUrl, { serverSelectionTimeoutMS: 8000 });
    db = client.db(dbName);
    console.log("✅ Target database connected successfully.");
  }

  console.log("\n⏳ Reading and processing archive stream...");
  const startedAt = Date.now();
  const fileStream = fs.createReadStream(archivePath);
  const gunzip = zlib.createGunzip();
  const rl = readline.createInterface({
    input: fileStream.pipe(gunzip),
    crlfDelay: Infinity,
  });

  let currentCollection = null;
  let currentIndexes = [];
  let batch = [];
  let totalDocsRestored = 0;
  let collectionCount = 0;
  const collectionStats = {};

  const flushBatch = async () => {
    if (!currentCollection || batch.length === 0) return;
    if (!isDryRun && db) {
      await db.collection(currentCollection).insertMany(batch, { ordered: false });
    }
    totalDocsRestored += batch.length;
    collectionStats[currentCollection] = (collectionStats[currentCollection] || 0) + batch.length;
    batch = [];
  };

  const applyIndexes = async (colName, indexes) => {
    if (isDryRun || !db || !indexes || indexes.length === 0) return;
    for (const idx of indexes) {
      if (idx.name === "_id_") continue;
      try {
        const key = idx.key;
        const options = { ...idx };
        delete options.key;
        delete options.v;
        delete options.ns;
        await db.collection(colName).createIndex(key, options);
      } catch (err) {
        console.warn(`  ⚠️  Index notice for ${colName}.${idx.name}:`, err.message);
      }
    }
  };

  try {
    for await (const line of rl) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      // Handle Metadata line
      if (trimmed.startsWith('{"__meta__":')) {
        const meta = JSON.parse(trimmed);
        console.log(`ℹ️  Archive Info: Store "${meta.storeName || 'N/A'}" created at ${meta.createdAt}`);
        continue;
      }

      // Handle Collection boundary line
      if (trimmed.startsWith('{"__collection__":')) {
        await flushBatch();
        if (currentCollection && currentIndexes.length > 0) {
          await applyIndexes(currentCollection, currentIndexes);
        }

        const colHeader = JSON.parse(trimmed);
        currentCollection = colHeader.__collection__;
        currentIndexes = colHeader.indexes || [];
        collectionCount++;

        if (!isDryRun && db) {
          const colOptions = colHeader.options || {};
          if (colOptions.capped) {
            try { await db.collection(currentCollection).drop(); } catch {}
            await db.createCollection(currentCollection, colOptions);
          } else {
            await db.collection(currentCollection).deleteMany({});
          }
        }
        console.log(`  📂 Processing collection: "${currentCollection}"`);
        continue;
      }

      // Standard Document line: decode via BSON EJSON or fallback
      let doc;
      if (BSON && BSON.EJSON) {
        doc = BSON.EJSON.parse(trimmed, { relaxed: false });
      } else {
        doc = JSON.parse(trimmed);
      }
      batch.push(doc);

      if (batch.length >= batchSize) {
        await flushBatch();
      }
    }

    // Flush any remaining items in final batch
    await flushBatch();
    if (currentCollection && currentIndexes.length > 0) {
      await applyIndexes(currentCollection, currentIndexes);
    }
  } finally {
    if (client) {
      await client.close();
    }
  }

  const durationSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log("\n================================================================");
  console.log(isDryRun ? "   🔍 DRY-RUN INSPECTION COMPLETED" : "   🎉 RESTORE COMPLETED SUCCESSFULLY");
  console.log("================================================================");
  console.log(`📊 Total Collections: ${collectionCount}`);
  console.log(`📊 Total Documents:   ${totalDocsRestored}`);
  console.log(`⏱️  Duration:          ${durationSec}s`);
  for (const [col, count] of Object.entries(collectionStats)) {
    console.log(`  • ${col}: ${count} docs`);
  }
  console.log("================================================================\n");
}

if (require.main === module) {
  main().catch((err) => {
    console.error("❌ Restore failed:", err.message || err);
    process.exit(1);
  });
}

module.exports = { main, parseArgs, dbNameFromUri };
