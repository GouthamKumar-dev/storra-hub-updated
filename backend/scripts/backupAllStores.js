#!/usr/bin/env node
/**
 * ============================================================================
 * STORRA CENTRALIZED MULTI-STORE BACKUP RUNNER
 * ============================================================================
 * Designed for Storra Platform Support & Reliability Engineering.
 *
 * Runs scheduled, centralized, zero-downtime backups across all 100+ stores
 * under the Isolated Single-Tenant Architecture directly from a central runner
 * or GitHub Action.
 *
 * Benefits:
 * - 0% CPU and 0% RAM impact on client shared hosting or VPS servers
 * - Directly streams from each client's MongoDB Atlas database
 * - Canonical EJSON serialization + Gzip compression
 * - Automatic retention policy enforcement (keeps latest N backups)
 * - Optional automated multi-region Cloudflare R2 off-site sync
 * - Generates structured JSON health report + terminal summary table
 *
 * Usage:
 *   node backend/scripts/backupAllStores.js [options]
 *   npm run stores:backup:all -- [options]
 *
 * Options:
 *   --stores <slugs>    Comma-separated store list to backup (default: all)
 *   --out <dir>         Output directory (default: ./backups)
 *   --upload-r2         Upload all archives to Cloudflare R2 off-site bucket
 *   --retention <count> Keep latest N backups per store (default: 14)
 * ============================================================================
 */

const fs = require("fs");
const path = require("path");
const { runBackup, parseArgs } = require("./backupStore");

// Root workspace directory discovery
const cwd = process.cwd();
const rootDir = fs.existsSync(path.join(cwd, "backend"))
  ? cwd
  : path.resolve(cwd, "..");

// Locate all store configurations
function discoverStores(filterSlugs) {
  const stores = [];
  const seenSlugs = new Set();

  // 1. Check stores.inventory.json if present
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

  // 2. Discover all .env.* files in rootDir and backend/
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

  // 3. Fallback: If no .env.* exists, check default .env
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

  // Apply optional filter
  if (filterSlugs && filterSlugs.length > 0) {
    const filterSet = new Set(filterSlugs.map((s) => s.trim().toLowerCase()));
    return stores.filter((s) => filterSet.has(s.slug));
  }

  return stores;
}

async function main() {
  const args = parseArgs();
  console.log("================================================================");
  console.log("   🌐 STORRA CENTRALIZED MULTI-STORE BACKUP ENGINE");
  console.log("================================================================");

  const filterList = args.stores ? String(args.stores).split(",") : null;
  const discoveredStores = discoverStores(filterList);

  if (discoveredStores.length === 0) {
    console.log("ℹ️  No store configurations detected (.env.* or stores.inventory.json).");
    console.log("   Provision new stores using: npm run store:provision");
    return;
  }

  console.log(`📍 Discovered ${discoveredStores.length} store(s) ready for central backup:`);
  discoveredStores.forEach((s, idx) => {
    console.log(`   ${idx + 1}. [${s.slug}] ${s.name} (${s.envFile ? path.basename(s.envFile) : 'Direct URI'})`);
  });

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
      const res = await runBackup({
        env: store.envFile,
        url: store.mongoUrl,
        store: store.name,
        out: backupDir,
        retention: args.retention || "14",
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

  // Generate Consolidated JSON Report
  const totalDurationSec = ((Date.now() - startedAt) / 1000).toFixed(1);
  const reportTimestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const reportPath = path.join(backupDir, `backup_report_${reportTimestamp}.json`);

  const reportData = {
    generatedAt: new Date().toISOString(),
    totalStores: discoveredStores.length,
    successful: successCount,
    failed: failureCount,
    totalDurationSec,
    stores: results,
  };
  fs.writeFileSync(reportPath, JSON.stringify(reportData, null, 2), "utf-8");

  // Summary Table Banner
  console.log("\n================================================================");
  console.log("   📊 CENTRALIZED BACKUP EXECUTION SUMMARY");
  console.log("================================================================");
  console.log(`Total Stores:   ${discoveredStores.length}`);
  console.log(`Successful:     ${successCount}`);
  console.log(`Failed:         ${failureCount}`);
  console.log(`Total Duration: ${totalDurationSec}s`);
  console.log(`Report File:    ${reportPath}`);
  console.log("────────────────────────────────────────────────────────────────");

  results.forEach((r) => {
    if (r.success) {
      const r2Tag = r.r2Uploaded ? " | R2: Synced" : "";
      console.log(`  ✓ [${r.storeSlug}] ${r.store} -> ${r.totalDocs} docs, ${r.archiveSizeMb} MB (${r.durationSec}s)${r2Tag}`);
    } else {
      console.log(`  ✗ [${r.storeSlug}] ${r.store} -> ERROR: ${r.error}`);
    }
  });
  console.log("================================================================\n");

  if (failureCount > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { main, discoverStores };
