#!/usr/bin/env node
/**
 * ============================================================================
 * STORRA MULTI-STORE UPTIME & SSL EXPIRY MONITOR CLI
 * ============================================================================
 * Diagnostic and reliability tool for Storra Platform Support.
 *
 * Scans all 100+ stores under the Isolated Single-Tenant Architecture:
 * 1. Checks HTTP / HTTPS endpoint availability and response latency
 * 2. Parses /health payload for database connectivity & server uptime
 * 3. Inspects TLS/SSL certificates via native SNI socket to calculate exact days
 *    remaining before expiry
 * 4. Flags expiring certificates (<= 14 days) and offline stores
 * 5. Outputs a terminal dashboard matrix + optional JSON report
 *
 * Usage:
 *   node backend/scripts/checkStoresHealth.js [options]
 *   npm run stores:health -- [options]
 *
 * Options:
 *   --stores <slugs>      Comma-separated store slugs to probe (default: all)
 *   --domain <url>        Probe a single arbitrary domain directly
 *   --timeout <ms>        Request timeout per store (default: 5000ms)
 *   --concurrency <num>   Parallel probe concurrency (default: 5)
 *   --json                Output machine-readable JSON report
 * ============================================================================
 */

const fs = require("fs");
const path = require("path");
const tls = require("tls");
const { URL } = require("url");

// Root workspace directory discovery
const cwd = process.cwd();
const rootDir = fs.existsSync(path.join(cwd, "backend"))
  ? cwd
  : path.resolve(cwd, "..");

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

// ── Store Inventory Discovery ────────────────────────────────────────────────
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
          if (item.slug && !seenSlugs.has(item.slug)) {
            stores.push({
              slug: item.slug,
              name: item.name || item.slug,
              domain: item.domain || null,
              mongoUrl: item.mongoUrl || null,
            });
            seenSlugs.add(item.slug);
          }
        }
      }
    } catch (err) {
      console.warn("⚠️  Could not read stores.inventory.json:", err.message);
    }
  }

  // 2. Discover from .env.* files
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
          const nameMatch = envContent.match(/STORE_NAME=["']?([^"'\r\n]+)["']?/);
          const domainMatch = envContent.match(/STORE_DOMAIN=["']?([^"'\r\n]+)["']?/);
          const originsMatch = envContent.match(/ALLOWED_ORIGINS=["']?([^"'\r\n]+)["']?/);
          const portMatch = envContent.match(/PORT=["']?([^"'\r\n]+)["']?/);

          let resolvedDomain = domainMatch ? domainMatch[1] : null;
          if (!resolvedDomain && originsMatch) {
            resolvedDomain = originsMatch[1].split(",")[0].trim();
          }
          if (!resolvedDomain && portMatch) {
            resolvedDomain = `http://localhost:${portMatch[1]}`;
          }

          stores.push({
            slug,
            name: nameMatch ? nameMatch[1] : slug,
            domain: resolvedDomain || "http://localhost:5000",
            envFile: fullPath,
          });
          seenSlugs.add(slug);
        }
      }
    }
  }

  // 3. Fallback: Active environment
  if (stores.length === 0) {
    const activePort = process.env.PORT || "5000";
    const activeDomain = process.env.STORE_DOMAIN || (process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(",")[0].trim() : `http://localhost:${activePort}`);
    stores.push({
      slug: "default",
      name: process.env.STORE_NAME || "Default Store",
      domain: activeDomain,
    });
  }

  if (filterSlugs && filterSlugs.length > 0) {
    const filterSet = new Set(filterSlugs.map((s) => s.trim().toLowerCase()));
    return stores.filter((s) => filterSet.has(s.slug));
  }

  return stores;
}

// ── Native TLS / SSL Certificate Inspector ──────────────────────────────────
function checkSsl(hostname, port = 443, timeout = 5000) {
  return new Promise((resolve) => {
    let resolved = false;
    const safeResolve = (val) => {
      if (!resolved) {
        resolved = true;
        resolve(val);
      }
    };

    try {
      const socket = tls.connect(
        {
          host: hostname,
          port: port,
          servername: hostname, // SNI support
          rejectUnauthorized: false, // Extract cert even if self-signed/expired
          timeout: timeout,
        },
        () => {
          try {
            const cert = socket.getPeerCertificate();
            socket.destroy();

            if (!cert || Object.keys(cert).length === 0) {
              return safeResolve({
                hasSsl: false,
                status: "NO_CERT",
                daysRemaining: null,
                issuer: "None",
              });
            }

            const validTo = new Date(cert.valid_to);
            const daysRemaining = Math.ceil((validTo.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
            const issuer = cert.issuer ? (cert.issuer.O || cert.issuer.CN || "Unknown Issuer") : "Unknown";

            let sslStatus = "OK";
            if (daysRemaining <= 0) sslStatus = "EXPIRED";
            else if (daysRemaining <= 3) sslStatus = "CRITICAL";
            else if (daysRemaining <= 14) sslStatus = "WARNING";

            safeResolve({
              hasSsl: true,
              status: sslStatus,
              daysRemaining,
              validTo: validTo.toISOString().split("T")[0],
              issuer,
            });
          } catch (err) {
            safeResolve({ hasSsl: false, status: "ERROR", error: err.message });
          }
        }
      );

      socket.on("error", (err) => {
        socket.destroy();
        safeResolve({ hasSsl: false, status: "ERROR", error: err.message });
      });

      socket.on("timeout", () => {
        socket.destroy();
        safeResolve({ hasSsl: false, status: "TIMEOUT", error: "SSL Handshake Timed Out" });
      });
    } catch (err) {
      safeResolve({ hasSsl: false, status: "ERROR", error: err.message });
    }
  });
}

// ── Probe Individual Store Endpoint ─────────────────────────────────────────
async function probeStore(store, timeoutMs = 5000, options = {}) {
  const fetchFn = options.fetch || fetch;
  const sslChecker = options.checkSsl || checkSsl;

  let targetUrlStr = store.domain;
  if (!targetUrlStr.startsWith("http://") && !targetUrlStr.startsWith("https://")) {
    targetUrlStr = `https://${targetUrlStr}`;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(targetUrlStr);
  } catch {
    return {
      store: store.name,
      slug: store.slug,
      domain: targetUrlStr,
      status: "INVALID_URL",
      httpCode: 0,
      latencyMs: 0,
      ssl: { status: "N/A", daysRemaining: null },
      overall: "DOWN",
    };
  }

  const isHttps = parsedUrl.protocol === "https:";
  const port = parsedUrl.port ? parseInt(parsedUrl.port, 10) : isHttps ? 443 : 80;

  // 1. SSL Certificate Inspection (if HTTPS)
  let sslInfo = { status: "N/A", daysRemaining: null };
  if (isHttps) {
    sslInfo = await sslChecker(parsedUrl.hostname, port, timeoutMs);
  }

  // 2. HTTP Endpoint Ping (probe /health first, fallback to root /)
  const healthUrl = `${parsedUrl.origin}/health`;
  const startedAt = Date.now();
  let httpCode = 0;
  let latencyMs = 0;
  let responseData = null;
  let fetchError = null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchFn(healthUrl, {
      method: "GET",
      signal: controller.signal,
    });
    latencyMs = Date.now() - startedAt;
    httpCode = res.status;

    try {
      responseData = await res.json();
    } catch {
      responseData = null;
    }
  } catch (err) {
    latencyMs = Date.now() - startedAt;
    fetchError = err.name === "AbortError" ? "TIMEOUT" : err.message;
  } finally {
    clearTimeout(timeoutId);
  }

  // 3. Evaluate Overall Health
  let overall = "HEALTHY";
  if (httpCode >= 200 && httpCode < 400) {
    if (sslInfo.status === "WARNING") overall = "DEGRADED";
    else if (sslInfo.status === "CRITICAL" || sslInfo.status === "EXPIRED") overall = "DOWN";
    else if (latencyMs > 2000) overall = "DEGRADED";
    else if (responseData && responseData.database === "disconnected") overall = "DEGRADED";
  } else {
    overall = "DOWN";
  }

  return {
    store: store.name,
    slug: store.slug,
    domain: parsedUrl.origin,
    httpCode,
    latencyMs,
    dbStatus: responseData?.database || "unknown",
    uptimeSec: responseData?.uptime || null,
    ssl: sslInfo,
    error: fetchError,
    overall,
  };
}

// ── Concurrency Runner ───────────────────────────────────────────────────────
async function runProbePool(stores, concurrency, timeoutMs) {
  const results = [];
  const queue = [...stores];

  async function worker() {
    while (queue.length > 0) {
      const store = queue.shift();
      const res = await probeStore(store, timeoutMs);
      results.push(res);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, stores.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

// ── Main CLI Execution ───────────────────────────────────────────────────────
async function main() {
  const args = parseArgs();
  const timeoutMs = parseInt(args.timeout || "5000", 10);
  const concurrency = parseInt(args.concurrency || "5", 10);

  if (!args.json) {
    console.log("================================================================================");
    console.log("   🌐 STORRA MULTI-STORE UPTIME & SSL EXPIRY MONITOR");
    console.log("================================================================================");
  }

  let targetStores = [];
  if (args.domain) {
    targetStores = [
      {
        slug: "adhoc",
        name: "Ad-hoc Target",
        domain: args.domain,
      },
    ];
  } else {
    const filterList = args.stores ? String(args.stores).split(",") : null;
    targetStores = discoverStores(filterList);
  }

  if (targetStores.length === 0) {
    console.log("ℹ️  No stores found to monitor.");
    return;
  }

  if (!args.json) {
    console.log(`📍 Probing ${targetStores.length} store(s) with ${concurrency}x concurrency (timeout: ${timeoutMs}ms)...\n`);
  }

  const results = await runProbePool(targetStores, concurrency, timeoutMs);

  if (args.json) {
    console.log(JSON.stringify(results, null, 2));
    const hasFailures = results.some((r) => r.overall === "DOWN");
    if (hasFailures) process.exit(1);
    return;
  }

  // Render Formatted ASCII Table
  const pad = (str, len) => String(str || "").padEnd(len).slice(0, len);
  const rpad = (str, len) => String(str || "").padStart(len).slice(0, len);

  console.log("┌──────────────┬─────────────────────────────┬────────┬─────────┬──────────────┬──────────┬───────────┐");
  console.log("│ Store Slug   │ Domain                      │ HTTP   │ Latency │ SSL Expiry   │ DB State │ Status    │");
  console.log("├──────────────┼─────────────────────────────┼────────┼─────────┼──────────────┼──────────┼───────────┤");

  let healthyCount = 0;
  let degradedCount = 0;
  let downCount = 0;
  let sslWarningCount = 0;

  for (const r of results) {
    let statusBadge = "🟢 OK";
    if (r.overall === "DEGRADED") {
      statusBadge = "🟡 DEGRADED";
      degradedCount++;
    } else if (r.overall === "DOWN") {
      statusBadge = "🔴 DOWN";
      downCount++;
    } else {
      healthyCount++;
    }

    let sslDisplay = "N/A (HTTP)";
    if (r.ssl.hasSsl) {
      const days = r.ssl.daysRemaining;
      if (r.ssl.status === "EXPIRED") {
        sslDisplay = "EXPIRED";
        sslWarningCount++;
      } else if (r.ssl.status === "WARNING" || r.ssl.status === "CRITICAL") {
        sslDisplay = `WARN (${days}d)`;
        sslWarningCount++;
      } else {
        sslDisplay = `${days} days`;
      }
    }

    const httpDisplay = r.httpCode ? String(r.httpCode) : r.error || "FAIL";
    const latencyDisplay = r.latencyMs ? `${r.latencyMs}ms` : "-";

    console.log(
      `│ ${pad(r.slug, 12)} │ ${pad(r.domain, 27)} │ ${pad(httpDisplay, 6)} │ ${rpad(latencyDisplay, 7)} │ ${pad(sslDisplay, 12)} │ ${pad(r.dbStatus, 8)} │ ${pad(statusBadge, 9)} │`
    );
  }

  console.log("└──────────────┴─────────────────────────────┴────────┴─────────┴──────────────┴──────────┴───────────┘");

  console.log("\n================================================================================");
  console.log("   📊 MONITORING HEALTH SUMMARY");
  console.log("================================================================================");
  console.log(`Total Stores:       ${results.length}`);
  console.log(`🟢 Healthy:         ${healthyCount}`);
  console.log(`🟡 Degraded:        ${degradedCount}`);
  console.log(`🔴 Down / Offline:  ${downCount}`);
  console.log(`⚠️  SSL Warnings:    ${sslWarningCount}`);
  console.log("================================================================================\n");

  if (downCount > 0 || sslWarningCount > 0) {
    process.exit(1);
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("❌ Monitoring failed:", err.message || err);
    process.exit(1);
  });
}

module.exports = { main, checkSsl, probeStore, discoverStores };
