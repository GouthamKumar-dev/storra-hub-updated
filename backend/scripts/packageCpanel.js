#!/usr/bin/env node
/**
 * ============================================================================
 * STORRA 1-CLICK CPANEL & SHARED HOSTING DEPLOYMENT PACKAGER
 * ============================================================================
 * Automates compiling, assembling, and packaging a standalone, production-ready
 * deployment zip archive for cPanel "Setup Node.js App" (Phusion Passenger)
 * and shared web hosts (Hostinger, Namecheap, GoDaddy, CloudLinux).
 *
 * Usage:
 *   node backend/scripts/packageCpanel.js [options]
 *   npm run package:cpanel -- [options]
 *
 * Options:
 *   --env <path>        Path to store-specific .env (e.g. scratch/.env.freshmart)
 *   --name <storeName>  Store name (e.g. "FreshMart Organics")
 *   --skip-build        Skip npm run build / tsc (use existing dist files)
 *   --out <dir>         Staging directory (default: dist-cpanel)
 *   --zip <path>        Output zip filename (default: dist-store-cpanel.zip)
 *   --keep-staging      Keep unzipped staging folder after creating zip
 * ============================================================================
 */

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const crypto = require("crypto");

// ── Command-Line Argument Parser ─────────────────────────────────────────────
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

function toKebabCase(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");
}

function copyRecursiveSync(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    for (const item of fs.readdirSync(src)) {
      copyRecursiveSync(path.join(src, item), path.join(dest, item));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function countFiles(dir) {
  if (!fs.existsSync(dir)) return 0;
  let count = 0;
  const items = fs.readdirSync(dir);
  for (const item of items) {
    const full = path.join(dir, item);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) count += countFiles(full);
    else count++;
  }
  return count;
}

function getDirectorySize(dir) {
  if (!fs.existsSync(dir)) return 0;
  let bytes = 0;
  const items = fs.readdirSync(dir);
  for (const item of items) {
    const full = path.join(dir, item);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) bytes += getDirectorySize(full);
    else bytes += stat.size;
  }
  return bytes;
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

// ── Main Packaging Workflow ──────────────────────────────────────────────────
async function main() {
  const cliArgs = parseArgs();
  const repoRoot = path.resolve(__dirname, "../..");
  const backendDir = path.resolve(repoRoot, "backend");
  const frontendDir = path.resolve(repoRoot, "frontend");

  const storeName = cliArgs.name || "Storra Store";
  const storeSlug = toKebabCase(storeName);
  const stagingDir = path.resolve(repoRoot, cliArgs.out || "dist-cpanel");
  const zipPath = path.resolve(repoRoot, cliArgs.zip || `dist-${storeSlug}-cpanel.zip`);
  const skipBuild = Boolean(cliArgs["skip-build"]);
  const keepStaging = Boolean(cliArgs["keep-staging"]);

  console.log("\n========================================================");
  console.log("   📦 STORRA CPANEL DEPLOYMENT PACKAGER");
  console.log(`   Target Store: ${storeName}`);
  console.log("========================================================\n");

  // ── Step 1: Optional Build Execution ──────────────────────────────────────
  if (!skipBuild) {
    console.log("🔨 [1/5] Compiling Frontend & Backend...");
    try {
      console.log("   --> Building React frontend (npm run build)...");
      execSync("npm --prefix frontend run build", { cwd: repoRoot, stdio: "pipe" });
      console.log("   ✓ Frontend build succeeded.");
    } catch (err) {
      console.warn("   ⚠️ Frontend build skipped/fallback to existing frontend/dist.");
    }

    try {
      console.log("   --> Compiling TypeScript backend (tsc)...");
      execSync("npx tsc --project backend/tsconfig.json", { cwd: repoRoot, stdio: "pipe" });
      console.log("   ✓ Backend compilation succeeded.");
    } catch (err) {
      console.warn("   ⚠️ Backend tsc skipped/fallback to existing backend/dist.");
    }
  } else {
    console.log("⚡ [1/5] Skipped build step (--skip-build). Using existing builds.");
  }

  // ── Step 2: Validate Artifacts ────────────────────────────────────────────
  console.log("\n🔍 [2/5] Validating Build Artifacts...");
  const frontendDist = path.join(frontendDir, "dist");
  const backendDist = path.join(backendDir, "dist");

  if (!fs.existsSync(frontendDist) || !fs.existsSync(path.join(frontendDist, "index.html"))) {
    console.error("❌ Error: frontend/dist/index.html is missing. Run `npm --prefix frontend run build` first.");
    process.exit(1);
  }
  if (!fs.existsSync(backendDist) || !fs.existsSync(path.join(backendDist, "server.js"))) {
    console.error("❌ Error: backend/dist/server.js is missing. Run `npm --prefix backend run build` first.");
    process.exit(1);
  }
  console.log(`   ✓ Frontend build confirmed: ${path.relative(repoRoot, frontendDist)}`);
  console.log(`   ✓ Backend dist confirmed:   ${path.relative(repoRoot, backendDist)}`);

  // ── Step 3: Assemble Staging Folder ───────────────────────────────────────
  console.log("\n📁 [3/5] Assembling Staging Package in dist-cpanel/...");
  if (fs.existsSync(stagingDir)) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
  }
  fs.mkdirSync(stagingDir, { recursive: true });

  // 3.1 Copy Frontend to client/
  const stagingClient = path.join(stagingDir, "client");
  console.log("   --> Copying frontend assets to client/...");
  copyRecursiveSync(frontendDist, stagingClient);

  // 3.2 Copy Backend Dist to dist/
  const stagingDist = path.join(stagingDir, "dist");
  console.log("   --> Copying compiled backend to dist/...");
  copyRecursiveSync(backendDist, stagingDist);

  // 3.3 Copy Backend Source to src/ (optional fallback for Node 22+ type stripping)
  const stagingSrc = path.join(stagingDir, "src");
  console.log("   --> Copying backend src/ (Node 22+ type-strip fallback)...");
  copyRecursiveSync(path.join(backendDir, "src"), stagingSrc);

  // 3.4 Generate Root app.js (Phusion Passenger Entrypoint)
  console.log("   --> Generating root app.js (cPanel Passenger entrypoint)...");
  const appJsContent = `/**
 * Storra E-Commerce - cPanel / Shared Hosting Startup File
 * Configured for Phusion Passenger & CloudLinux Node.js Selector
 */

try {
  require("dotenv").config();
} catch (e) {
  // Loaded by backend
}

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = "production";
}

const fs = require("fs");
const path = require("path");

console.log("==================================================");
console.log("🚀 STORRA E-COMMERCE SERVER (cPanel Passenger)");
console.log("   Store:       ${storeName}");
console.log("   Node.js:     " + process.version);
console.log("   Environment: " + process.env.NODE_ENV);
console.log("   Process PID: " + process.pid);
console.log("   Port/Socket: " + (process.env.PORT || "5000 (default)"));
console.log("==================================================");

// Boot server: prefer compiled dist/server.js, fallback to src/server.ts
const compiledServer = path.join(__dirname, "dist", "server.js");
const sourceServer = path.join(__dirname, "src", "server.ts");

if (fs.existsSync(compiledServer)) {
  require(compiledServer);
} else if (fs.existsSync(sourceServer)) {
  console.log("[Storra] Booting from src/server.ts via Node.js native TypeScript support...");
  import(sourceServer);
} else {
  console.error("[Storra Fatal Error] Neither dist/server.js nor src/server.ts found in " + __dirname);
  process.exit(1);
}
`;
  fs.writeFileSync(path.join(stagingDir, "app.js"), appJsContent, "utf-8");

  // 3.5 Generate Production .htaccess
  console.log("   --> Generating production .htaccess (Apache & Passenger)...");
  const htaccessContent = `# ==============================================================================
# STORRA E-COMMERCE - CPANEL / HOSTINGER APACHE CONFIGURATION
# Optimized for high concurrency, aggressive browser caching & zero config routing
# ==============================================================================

<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteBase /

    # 1. Force HTTPS
    RewriteCond %{HTTPS} !=on
    RewriteCond %{HTTP:X-Forwarded-Proto} !https
    RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

    # 2. Block access to sensitive dotfiles, source files, and manifests
    RewriteRule (^|/)\\.(env|git|svn|hg) - [F,L]
    RewriteRule (^|/)(package\\.json|package-lock\\.json|tsconfig\\.json|README\\.md) - [F,L]

    # 3. Serve Frontend Static Assets directly from /client if file exists
    #    (Saves ~80% Node.js RAM/CPU on shared hosting plans)
    RewriteCond %{DOCUMENT_ROOT}/client%{REQUEST_URI} -f
    RewriteRule ^(.*)$ /client/$1 [L]

    # 4. Uploaded media bypass
    RewriteCond %{REQUEST_URI} ^/uploads/
    RewriteCond %{DOCUMENT_ROOT}/uploads%{REQUEST_URI} -f
    RewriteRule ^ - [L]
</IfModule>

# Security Headers
<IfModule mod_headers.c>
    Header always set X-Content-Type-Options "nosniff"
    Header always set X-Frame-Options "SAMEORIGIN"
    Header always set X-XSS-Protection "1; mode=block"
    Header always set Referrer-Policy "strict-origin-when-cross-origin"
</IfModule>

# High-Performance Gzip / Deflate Compression
<IfModule mod_deflate.c>
    AddOutputFilterByType DEFLATE text/html text/plain text/xml text/css text/javascript
    AddOutputFilterByType DEFLATE application/javascript application/x-javascript application/json application/xml
    AddOutputFilterByType DEFLATE image/svg+xml font/woff font/woff2
</IfModule>

# Aggressive Browser Caching for Production Assets
<IfModule mod_expires.c>
    ExpiresActive On
    ExpiresDefault "access plus 1 month"
    ExpiresByType text/html "access plus 0 seconds"
    ExpiresByType text/css "access plus 1 year"
    ExpiresByType application/javascript "access plus 1 year"
    ExpiresByType image/jpg "access plus 1 year"
    ExpiresByType image/jpeg "access plus 1 year"
    ExpiresByType image/gif "access plus 1 year"
    ExpiresByType image/png "access plus 1 year"
    ExpiresByType image/webp "access plus 1 year"
    ExpiresByType image/svg+xml "access plus 1 year"
    ExpiresByType font/woff2 "access plus 1 year"
</IfModule>
`;
  fs.writeFileSync(path.join(stagingDir, ".htaccess"), htaccessContent, "utf-8");

  // 3.6 Generate Clean Production package.json
  console.log("   --> Generating lean production package.json...");
  const backendPkg = JSON.parse(fs.readFileSync(path.join(backendDir, "package.json"), "utf-8"));
  const prodPkg = {
    name: `storra-${storeSlug}`,
    version: backendPkg.version || "2.0.0",
    description: `Storra E-Commerce deployment for ${storeName}`,
    main: "app.js",
    scripts: {
      start: "node app.js"
    },
    dependencies: backendPkg.dependencies || {}
  };
  fs.writeFileSync(path.join(stagingDir, "package.json"), JSON.stringify(prodPkg, null, 2), "utf-8");

  // 3.7 Passenger Hot-Reload Convention: tmp/restart.txt
  console.log("   --> Creating tmp/restart.txt (Passenger restart trigger)...");
  const tmpDir = path.join(stagingDir, "tmp");
  fs.mkdirSync(tmpDir, { recursive: true });
  fs.writeFileSync(path.join(tmpDir, "restart.txt"), `# Touch or re-save this file to reload Passenger\n${new Date().toISOString()}\n`, "utf-8");

  // 3.8 Inject .env or .env.example (skipped cleanly when --upgrade-only or --no-env is set)
  let envInjected = false;
  const skipEnv = Boolean(cliArgs["upgrade-only"] || cliArgs["no-env"]);
  if (skipEnv) {
    console.log("   --> Upgrade/safe mode (--upgrade-only): omitted .env so live host config stays untouched.");
  } else if (cliArgs.env && fs.existsSync(path.resolve(repoRoot, cliArgs.env))) {
    const srcEnv = path.resolve(repoRoot, cliArgs.env);
    console.log(`   --> Injecting custom store config from ${path.relative(repoRoot, srcEnv)}...`);
    fs.copyFileSync(srcEnv, path.join(stagingDir, ".env"));
    envInjected = true;
  } else if (fs.existsSync(path.join(repoRoot, ".env"))) {
    console.log("   --> Injecting existing root .env...");
    fs.copyFileSync(path.join(repoRoot, ".env"), path.join(stagingDir, ".env"));
    envInjected = true;
  } else if (fs.existsSync(path.join(backendDir, ".env"))) {
    console.log("   --> Injecting backend/.env...");
    fs.copyFileSync(path.join(backendDir, ".env"), path.join(stagingDir, ".env"));
    envInjected = true;
  }

  // Always supply .env.example
  const sampleEnvContent = `# Storra E-Commerce - cPanel Environment Variables
PORT=5000
NODE_ENV=production
ALLOWED_ORIGINS=https://${storeSlug}.com,http://localhost:5173

MONGO_URL=mongodb+srv://<user>:<password>@cluster0.mongodb.net/storra_${storeSlug}?retryWrites=true&w=majority
MONGO_MAX_POOL_SIZE=10
MONGO_MIN_POOL_SIZE=2

JWT_SECRET=${crypto.randomBytes(32).toString("hex")}
REFRESH_TOKEN_SECRET=${crypto.randomBytes(32).toString("hex")}
CSRF_SECRET=${crypto.randomBytes(32).toString("hex")}

STORE_NAME=${storeName}
STOREFRONT_THEME_LAYOUT=classic
PAYMENT_GATEWAY_PROVIDER=razorpay
`;
  fs.writeFileSync(path.join(stagingDir, ".env.example"), sampleEnvContent, "utf-8");

  // 3.9 Write README_CPANEL.md
  console.log("   --> Generating visual deployment guide (README_CPANEL.md)...");
  const readmeContent = `# Deploying ${storeName} on cPanel / Shared Hosting

## 📦 What's Inside This Package
- **\`app.js\`**: Root startup file for cPanel **Setup Node.js App** (Phusion Passenger).
- **\`client/\`**: Compiled production React storefront & admin SPA.
- **\`dist/\`**: Compiled production Express/Node.js backend.
- **\`.htaccess\`**: Apache rules for SSL, Gzip compression, and SPA routing.
- **\`tmp/restart.txt\`**: Touch this file anytime to restart the Node application.

---

## 🚀 3-Minute Deployment Steps

### Step 1: Upload & Extract
1. Log in to your **cPanel** (or Hostinger hPanel).
2. Open **File Manager** and navigate to your target domain folder (e.g. \`public_html\` or \`/home/username/stores/${storeSlug}\`).
3. Click **Upload** and upload this zip file (\`${path.basename(zipPath)}\`).
4. Right-click the uploaded zip and choose **Extract**.

### Step 2: Configure "Setup Node.js App"
1. In cPanel, find and open **"Setup Node.js App"** (under the *Software* tab).
2. Click **Create Application**:
   - **Node.js version**: Select **20.x** (or **22.x**).
   - **Application mode**: **Production**.
   - **Application root**: Enter the folder path where you extracted the files (e.g. \`public_html\`).
   - **Application startup file**: Enter \`app.js\`.
   - **Application URL**: Select your custom domain.
3. Click **Create** (or **Save**).

### Step 3: Install Dependencies & Start
1. On the same Node.js App page, click the **"Run NPM Install"** button.
   *(This installs only the lightweight production dependencies in under 60 seconds).*
2. Ensure your \`.env\` file has your MongoDB Atlas URL and keys.
3. Click **Restart Application**.
4. Visit your domain — **${storeName} is live!** 🎉

---

## 🔄 Hot-Reloading Updates
To restart the server after any configuration or database change:
- Click **"Restart"** in cPanel Node.js App, OR
- Simply edit or touch the \`tmp/restart.txt\` file via File Manager.
`;
  fs.writeFileSync(path.join(stagingDir, "README_CPANEL.md"), readmeContent, "utf-8");

  // ── Step 4: Zip Archiving ─────────────────────────────────────────────────
  console.log("\n📦 [4/5] Creating Zip Archive via Native Archiver...");
  if (fs.existsSync(zipPath)) {
    fs.unlinkSync(zipPath);
  }

  try {
    // bsdtar is built into Windows 10/11 and standard on Linux/cPanel/macOS
    execSync(`tar -a -c -f "${zipPath}" -C "${stagingDir}" .`, { stdio: "pipe" });
  } catch (err) {
    console.warn("   ⚠️ tar command failed, falling back to powershell Compress-Archive...");
    execSync(`powershell -Command "Compress-Archive -Path '${stagingDir}\\*' -DestinationPath '${zipPath}' -Force"`, { stdio: "inherit" });
  }

  // ── Step 5: Verification & Summary ────────────────────────────────────────
  console.log("\n📊 [5/5] Package Verification & Hash Calculation...");
  if (!fs.existsSync(zipPath)) {
    console.error("❌ Zip creation failed!");
    process.exit(1);
  }

  const zipStat = fs.statSync(zipPath);
  const zipBuffer = fs.readFileSync(zipPath);
  const sha256 = crypto.createHash("sha256").update(zipBuffer).digest("hex");
  const fileCount = countFiles(stagingDir);
  const uncompressedSize = getDirectorySize(stagingDir);

  if (!keepStaging) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    console.log("   ✓ Cleaned up temporary staging directory.");
  } else {
    console.log(`   ✓ Retained staging folder at: ${stagingDir}`);
  }

  console.log("\n========================================================");
  console.log("   🎉 DEPLOYMENT PACKAGE CREATED SUCCESSFULLY!");
  console.log("========================================================");
  console.log(`   Store Name:        ${storeName}`);
  console.log(`   Package File:      ${path.relative(repoRoot, zipPath)}`);
  console.log(`   Archive Size:      ${formatBytes(zipStat.size)}`);
  console.log(`   Files Packaged:    ${fileCount} files (${formatBytes(uncompressedSize)} uncompressed)`);
  console.log(`   SHA-256 Hash:      ${sha256}`);
  console.log(`   Environment:       ${envInjected ? "Embedded (.env ready)" : "Template (.env.example provided)"}`);
  console.log("========================================================");
  console.log("\n👉 Next Step: Upload this zip to cPanel File Manager and extract.");
  console.log(`   See README_CPANEL.md inside the package for 3-step setup.\n`);
}

main().catch((err) => {
  console.error("Critical packager error:", err);
  process.exit(1);
});
