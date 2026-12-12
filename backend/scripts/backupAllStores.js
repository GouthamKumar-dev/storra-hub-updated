#!/usr/bin/env node
/**
 * ============================================================================
 * STORRA FLEET BACKUP RUNNER (CLI / v2 Engine)
 * ============================================================================
 * Runs the v2 encrypted/verified database backup across configured store .env.*
 * files or stores.inventory.json via backupStore.js.
 *
 * Usage:
 *   node backend/scripts/backupAllStores.js [options]
 *   npm run stores:backup:all -- [options]
 * ============================================================================
 */

const fs = require("fs");
const path = require("path");
const { runBackup, parseArgs } = require("./backupStore");

const cwd = process.cwd();
const rootDir = fs.existsSync(path.join(cwd, "backend"))
  ? cwd
  : path.resolve(cwd, "..");

function discoverStores(filterSlugs) {
  const stores = [];
  const seenSlugs = new Set();

  const inventoryPath = path.join(rootDir, "stores.inventory.json");
  if (fs.existsSync(inventoryPath)) {
    try {
      const inventory = JSON.parse(fs.readFileSync(inventoryPath, "utf-8"));
      if (Array.isArray(inventory)) {
        for (const item of inventory) {
          if (item.slug && item.mongoUrl && !seenSlugs.has(item.slug)) {
            stores.push(item);
            seenSlugs.add(item.slug);
          }
        }
      }
    } catch (err) {
      console.warn("⚠️  Could not read stores.inventory.json:", err.message);
    }
  }

  const candidateDirs = [rootDir, path.join(rootDir, "backend"), path.join(rootDir, "scratch")];
  for (const dir of candidateDirs) {
    if (!fs.existsSync(dir)) continue;
    const entries = fs.readdirSync(dir);
    for (const file of entries) {
      if (
        file.startsWith(".env.") &&
        !file.endsWith(".example") &&
        !file.endsWith(".test") &&
        !file.endsWith(".bak")
      ) {
        const slug = file.slice(5).toLowerCase();
        if (slug && !seenSlugs.has(slug)) {
          const fullPath = path.join(dir, file);
          const envContent = fs.readFileSync(fullPath, "utf-8");
          const mongoMatch = envContent.match(/MONGO_URL=["']?([^"'\r\n]+)["']?/);
          const nameMatch = envContent.match(/STORE_NAME=["']?([^"'\r\n]+)["']?/);

          if (mongoMatch && mongoMatch[1]) {
            stores.push({
              slug,
              name: nameMatch ? nameMatch[1] : slug,
              envFile: fullPath,
              mongoUrl: mongoMatch[1],
            });
            seenSlugs.add(slug);
          }
        }
      }
    }
  }

  if (stores.length === 0) {
    const defaultEnv = path.join(rootDir, "backend", ".env");
    const rootEnv = path.join(rootDir, ".env");
    const activeEnv = fs.existsSync(defaultEnv) ? defaultEnv : fs.existsSync(rootEnv) ? rootEnv : null;
    if (activeEnv) {
      const envContent = fs.readFileSync(activeEnv, "utf-8");
      const mongoMatch = envContent.match(/MONGO_URL=["']?([^"'\r\n]+)["']?/);
      const nameMatch = envContent.match(/STORE_NAME=["']?([^"'\r\n]+)["']?/);
      if (mongoMatch && mongoMatch[1]) {
        stores.push({
          slug: "default",
          name: nameMatch ? nameMatch[1] : "Default Store",
          envFile: activeEnv,
          mongoUrl: mongoMatch[1],
        });
      }
    }
  }

  if (filterSlugs && filterSlugs.length > 0) {
    const filterSet = new Set(filterSlugs.map((s) => s.trim().toLowerCase()));
    return stores.filter((s) => filterSet.has(s.slug));
  }

  return stores;
}

async function main() {
  const args = parseArgs();
  console.log("================================================================");
  console.log("   🌐 STORRA MULTI-STORE BACKUP RUNNER (v2)");
  console.log("================================================================");

  const filterList = args.stores ? String(args.stores).split(",") : null;
  const discoveredStores = discoverStores(filterList);

  if (discoveredStores.length === 0) {
    console.log("ℹ️  No store configurations detected (.env.* or stores.inventory.json).");
    return;
  }

  const backupDir = path.resolve(args.out || "backups");
  fs.mkdirSync(backupDir, { recursive: true });

  const startedAt = Date.now();
  const results = [];
  let successCount = 0;
  let failureCount = 0;

  for (let i = 0; i < discoveredStores.length; i++) {
    const store = discoveredStores[i];
    console.log(`\n────────────────────────────────────────────────────────────────`);
    console.log(`📦 [${i + 1}/${discoveredStores.length}] Backing up: ${store.name} (${store.slug})`);
    console.log(`────────────────────────────────────────────────────────────────`);

    try {
      const res = runBackup({
        env: store.envFile,
        url: store.mongoUrl,
        store: store.slug,
        out: backupDir,
        retention: args.retention || "7",
        uploadR2: Boolean(args["upload-r2"] || args.uploadR2),
      });
      results.push(res);
      successCount++;
    } catch (err) {
      console.error(`  ❌ FAILED to backup store "${store.name}":`, err.message);
      results.push({
        success: false,
        store: store.name,
        storeSlug: store.slug,
        error: err.message,
      });
      failureCount++;
    }
  }

  const totalDurationSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const reportTimestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const reportPath = path.join(backupDir, `backup_report_${reportTimestamp}.json`);

  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        totalStores: discoveredStores.length,
        successful: successCount,
        failed: failureCount,
        totalDurationSec,
        stores: results,
      },
      null,
      2,
    ),
    "utf-8",
  );

  console.log("\n================================================================");
  console.log(`Total: ${discoveredStores.length} | Success: ${successCount} | Failed: ${failureCount} | ${totalDurationSec}s`);
  console.log(`Report File: ${reportPath}`);
  console.log("================================================================\n");

  if (failureCount > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { main, discoverStores };
