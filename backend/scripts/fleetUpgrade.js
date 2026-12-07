#!/usr/bin/env node
/**
 * ============================================================================
 * STORRA FLEET CI/CD AUTO-UPDATER CLI (100+ STORES)
 * ============================================================================
 * Orchestrates safe, zero-config-loss rolling upgrades across isolated
 * single-tenant deployments (both VPS Docker + cPanel Shared Hosting).
 *
 * Safety Guarantees:
 * - Never overwrites client .env files or uploads/ media volumes
 * - Optional pre-upgrade database backup before pushing new code
 * - Automated post-upgrade /health verification via checkStoresHealth.js
 * - Automatic container image rollback if a VPS store fails health checks
 * - Supports --dry-run to preview exact upgrade plans across your fleet
 *
 * Usage:
 *   node backend/scripts/fleetUpgrade.js [options]
 *   npm run stores:upgrade -- [options]
 *
 * Options:
 *   --fleet <path>      Path to fleet JSON manifest (default: stores.fleet.json)
 *   --stores <slugs>    Comma-separated store slugs to upgrade (default: all)
 *   --image <ref>       Docker image tag for VPS stores (e.g. ghcr.io/org/storra-api:v2.0.1)
 *   --bundle <zipPath>  Universal cPanel upgrade zip (--upgrade-only built)
 *   --pre-backup        Run backupStore.js for each store before upgrading
 *   --skip-health       Skip post-upgrade HTTP /health verification
 *   --dry-run           Simulate rollout & print commands without SSH execution
 *   --json              Emit machine-readable rollout report
 * ============================================================================
 */

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const { probeStore } = require("./checkStoresHealth");

const cwd = process.cwd();
const rootDir = fs.existsSync(path.join(cwd, "backend"))
  ? cwd
  : path.resolve(cwd, "..");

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

function loadFleetTargets(fleetPathArg, filterSlugs) {
  const candidates = [
    fleetPathArg ? path.resolve(rootDir, fleetPathArg) : null,
    path.join(rootDir, "stores.fleet.json"),
  ].filter(Boolean);

  let manifestPath = null;
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      manifestPath = c;
      break;
    }
  }

  if (!manifestPath) {
    return { manifestPath: null, targets: [] };
  }

  const parsed = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
  if (!Array.isArray(parsed)) {
    throw new Error(`Fleet manifest must be a JSON array: ${manifestPath}`);
  }

  let targets = parsed.filter((t) => t && t.slug && t.hosting);
  if (filterSlugs && filterSlugs.length > 0) {
    const wanted = new Set(filterSlugs.map((s) => s.trim().toLowerCase()));
    targets = targets.filter((t) => wanted.has(String(t.slug).toLowerCase()));
  }
  return { manifestPath, targets };
}

function buildUpgradePlan(target, options = {}) {
  const imageRef = options.image || "ghcr.io/storra/storra-api:latest";
  const bundlePath = options.bundle || "dist-storra-universal-cpanel.zip";
  const remoteDir = target.remoteDir || `/opt/storra/${target.slug}`;
  const sshPort = target.sshPort || 22;

  if (target.hosting === "vps-docker") {
    const remoteScript = [
      `cd ${remoteDir}`,
      `PREV_IMAGE=$(docker inspect --format='{{.Config.Image}}' storra-api 2>/dev/null || echo "")`,
      `STORRA_IMAGE=${imageRef} docker compose pull api`,
      `STORRA_IMAGE=${imageRef} docker compose up -d --no-deps api`,
    ].join(" && ");

    const rollbackScript = [
      `cd ${remoteDir}`,
      `if [ -n "$PREV_IMAGE" ]; then STORRA_IMAGE=$PREV_IMAGE docker compose up -d --no-deps api; fi`,
    ].join(" && ");

    return {
      hosting: "vps-docker",
      command: `ssh -p ${sshPort} ${target.sshHost} "${remoteScript}"`,
      rollbackCommand: `ssh -p ${sshPort} ${target.sshHost} "${rollbackScript}"`,
      artifact: imageRef,
    };
  }

  if (target.hosting === "cpanel-ssh") {
    const remoteZip = `${remoteDir}/storra-upgrade.zip`;
    const scpCmd = `scp -P ${sshPort} "${bundlePath}" ${target.sshHost}:"${remoteZip}"`;
    // Unzip code & frontend assets while preserving existing .env and uploads/
    const remoteUnzip = [
      `cd ${remoteDir}`,
      `unzip -o storra-upgrade.zip -x ".env" ".env.*" "uploads/*"`,
      `rm -f storra-upgrade.zip`,
      `mkdir -p tmp`,
      `touch tmp/restart.txt`,
    ].join(" && ");

    return {
      hosting: "cpanel-ssh",
      uploadCommand: scpCmd,
      command: `ssh -p ${sshPort} ${target.sshHost} "${remoteUnzip}"`,
      rollbackCommand: null,
      artifact: bundlePath,
    };
  }

  throw new Error(`Unsupported hosting type '${target.hosting}' for store '${target.slug}'`);
}

async function upgradeSingleTarget(target, options = {}) {
  const dryRun = Boolean(options.dryRun);
  const preBackup = Boolean(options.preBackup);
  const skipHealth = Boolean(options.skipHealth);
  const plan = buildUpgradePlan(target, options);

  const result = {
    slug: target.slug,
    name: target.name || target.slug,
    hosting: target.hosting,
    domain: target.domain || null,
    artifact: plan.artifact,
    dryRun,
    preBackupStatus: preBackup ? "pending" : "skipped",
    upgradeStatus: "pending",
    healthStatus: skipHealth || !target.domain ? "skipped" : "pending",
    rolledBack: false,
    commands: [plan.uploadCommand, plan.command].filter(Boolean),
    error: null,
  };

  if (!options.json) {
    console.log(`\n▶ [${target.slug}] ${result.name} (${target.hosting})`);
    console.log(`  • Artifact: ${plan.artifact}`);
  }

  // 1. Optional pre-upgrade Atlas backup
  if (preBackup && target.envFile) {
    const backupCmd = `node backend/scripts/backupStore.js --env "${target.envFile}" --store "${target.slug}"`;
    result.commands.unshift(backupCmd);
    if (dryRun) {
      result.preBackupStatus = "dry-run";
      if (!options.json) console.log(`  • [dry-run] Pre-backup: ${backupCmd}`);
    } else {
      execSync(backupCmd, { cwd: rootDir, stdio: "inherit" });
      result.preBackupStatus = "ok";
    }
  }

  // 2. Execute rollout upload + restart
  if (dryRun) {
    result.upgradeStatus = "dry-run";
    if (!options.json) {
      if (plan.uploadCommand) console.log(`  • [dry-run] Upload:  ${plan.uploadCommand}`);
      console.log(`  • [dry-run] Upgrade: ${plan.command}`);
    }
  } else {
    try {
      if (plan.uploadCommand) {
        execSync(plan.uploadCommand, { cwd: rootDir, stdio: "inherit" });
      }
      execSync(plan.command, { cwd: rootDir, stdio: "inherit" });
      result.upgradeStatus = "applied";
    } catch (err) {
      result.upgradeStatus = "failed";
      result.error = err.message;
      return result;
    }
  }

  // 3. Post-upgrade /health verification (with rollback on failure for VPS)
  if (!skipHealth && target.domain) {
    if (dryRun) {
      result.healthStatus = "dry-run";
      if (!options.json) console.log(`  • [dry-run] Health:  GET ${target.domain}/health`);
    } else {
      const probe = await probeStore({ name: result.name, slug: target.slug, domain: target.domain }, 8000);
      if (probe.overall === "DOWN") {
        result.healthStatus = `failed (${probe.error || probe.httpCode})`;
        result.error = `Post-upgrade health check failed for ${target.domain}`;
        if (plan.rollbackCommand) {
          console.warn(`  ⚠️  Health check failed for ${target.slug}. Triggering automatic rollback...`);
          try {
            execSync(plan.rollbackCommand, { cwd: rootDir, stdio: "inherit" });
            result.rolledBack = true;
          } catch (rbErr) {
            result.error += `; rollback failed: ${rbErr.message}`;
          }
        }
      } else {
        result.healthStatus = `${probe.overall} (HTTP ${probe.httpCode}, ${probe.latencyMs}ms)`;
      }
    }
  }

  return result;
}

async function main() {
  const args = parseArgs();
  const isJson = Boolean(args.json);

  if (!isJson) {
    console.log("================================================================");
    console.log("   🚀 STORRA FLEET CI/CD AUTO-UPDATER");
    console.log("================================================================");
  }

  const filterList = args.stores ? String(args.stores).split(",") : null;
  const { manifestPath, targets } = loadFleetTargets(args.fleet, filterList);

  if (!manifestPath) {
    console.error("❌ No stores.fleet.json manifest found.");
    console.error("   Copy stores.fleet.example.json to stores.fleet.json (or pass --fleet <path>).");
    process.exit(1);
  }

  if (targets.length === 0) {
    console.log("ℹ️  No matching store targets in fleet manifest.");
    return;
  }

  const results = [];
  for (const target of targets) {
    const res = await upgradeSingleTarget(target, {
      image: args.image,
      bundle: args.bundle,
      dryRun: Boolean(args["dry-run"]),
      preBackup: Boolean(args["pre-backup"]),
      skipHealth: Boolean(args["skip-health"]),
      json: isJson,
    });
    results.push(res);
  }

  if (isJson) {
    console.log(JSON.stringify(results, null, 2));
  } else {
    console.log("\n================================================================");
    console.log("   📊 FLEET UPGRADE SUMMARY");
    console.log("================================================================");
    for (const r of results) {
      const icon = r.error ? "🔴" : r.dryRun ? "🧪" : "🟢";
      console.log(`  ${icon} [${r.slug}] ${r.hosting} -> ${r.upgradeStatus} | health: ${r.healthStatus}${r.rolledBack ? " (ROLLED BACK)" : ""}`);
    }
    console.log("================================================================\n");
  }

  if (results.some((r) => Boolean(r.error))) {
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("❌ Fleet upgrade failed:", err.message || err);
    process.exit(1);
  });
}

module.exports = { main, parseArgs, loadFleetTargets, buildUpgradePlan, upgradeSingleTarget };
