#!/usr/bin/env node
// backend/scripts/provisionStore.js
// 1-Click Client Store Provisioning CLI Wizard
// Automates turnkey onboarding for 100+ stores under the universal codebase model:
// 1. Interactive store identity & domain setup
// 2. Theme layout archetype selection (Classic, Quick-Grocery, B2B-Wholesale)
// 3. MongoDB Atlas Free-Tier safeguards & live connection verification
// 4. Multi-provider payment gateway selection (Razorpay, Cashfree, PhonePe, Mock)
// 5. Automated 256-bit cryptographic secret generation (JWT, Refresh, CSRF)
// 6. Automated Super Admin account seeding & AppSetting branding setup

const fs = require("fs");
const path = require("path");
const readline = require("readline");
const crypto = require("crypto");

// Determine project root directory (works from repo root or backend/)
const cwd = process.cwd();
const rootDir = fs.existsSync(path.join(cwd, "backend"))
  ? cwd
  : path.resolve(cwd, "..");

const backendDir = path.join(rootDir, "backend");

function requireFromWorkspace(pkgName) {
  const resolved = require.resolve(pkgName, {
    paths: [cwd, backendDir, __dirname],
  });
  return require(resolved);
}

function parseEnvFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return {};
  const env = {};
  for (const line of fs.readFileSync(filePath, "utf-8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

const toKebabCase = (str) =>
  str
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

function prompt(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function parseArgs() {
  const args = {};
  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const next = process.argv[i + 1];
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

function generateSecret(length = 32) {
  return crypto.randomBytes(length).toString("hex");
}

function generatePassword(length = 16) {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789!@#$%&*";
  let pass = "";
  for (let i = 0; i < length; i++) {
    pass += chars.charAt(crypto.randomInt(0, chars.length));
  }
  return pass;
}

async function main() {
  const cliArgs = parseArgs();
  const isInteractive = Object.keys(cliArgs).length === 0;

  const ask = async (key, text, defaultVal = "") => {
    if (cliArgs[key] !== undefined) return String(cliArgs[key]);
    if (!isInteractive) return defaultVal;
    const ans = await prompt(text);
    return ans || defaultVal;
  };

  console.log("\n========================================================");
  console.log("   🚀 STORRA 1-CLICK STORE PROVISIONING WIZARD");
  console.log("   Turnkey Multi-Store Deployment for Universal Codebase");
  console.log("========================================================\n");

  // ── Step 1: Store Identity & Domain ──────────────────────────────────────────
  console.log("📋 [STEP 1/6] Store Identity & Custom Domain");
  const storeName = await ask("name", "Enter Store Brand Name (e.g. SpiceMart): ", "My Storra Store");
  const slug = toKebabCase(storeName);
  const tagline = await ask("tagline", `Enter Store Tagline [Quality Essentials & Lifestyle]: `, "Quality Essentials & Lifestyle");
  const domainUrl = await ask("domain", `Enter Custom Domain URL [http://localhost:5173]: `, "http://localhost:5173");
  const port = await ask("port", `Enter API Server Port [5000]: `, "5000");

  // ── Step 2: Storefront Theme Layout Archetype ────────────────────────────────
  console.log("\n🎨 [STEP 2/6] Storefront Layout Archetype");
  console.log("   1. Classic Retail      (Fashion, Boutique, General D2C - Full Hero & Editorial Cards)");
  console.log("   2. Quick Commerce      (Grocery, Blinkit-Style - Fast Pincode Bar, +ADD Steppers, Bottom Nav)");
  console.log("   3. B2B Wholesale       (Industrial, Wholesale Supply - MOQ Badges, Price Tiers, RFQ)");
  const rawArchetype = await ask("archetype", "Select Layout Archetype [1/2/3, default: 1]: ", "1");

  let themeLayoutId = "classic";
  if (rawArchetype === "2" || rawArchetype.toLowerCase().includes("quick") || rawArchetype.toLowerCase().includes("grocery")) {
    themeLayoutId = "quick-grocery";
  } else if (rawArchetype === "3" || rawArchetype.toLowerCase().includes("b2b") || rawArchetype.toLowerCase().includes("wholesale")) {
    themeLayoutId = "b2b-wholesale";
  }

  // ── Step 3: MongoDB Atlas Free-Tier Setup ─────────────────────────────────────
  console.log("\n🍃 [STEP 3/6] MongoDB Atlas Connection");
  console.log("   (M0 Free Tier enforces a 500-connection limit. We will auto-cap pool to 10)");
  const mongoUrl = await ask("mongo", "Enter MongoDB Connection String (MONGO_URL) [mongodb://localhost:27017/storra]: ", "mongodb://localhost:27017/storra");

  // ── Step 4: Multi-Provider Payment Gateway ─────────────────────────────────────
  console.log("\n💳 [STEP 4/6] Payment Gateway Provider");
  console.log("   1. Razorpay  (Standard Cards, UPI, Netbanking - Default)");
  console.log("   2. Cashfree  (PG Orders v2023 API)");
  console.log("   3. PhonePe   (Standard Checkout V2)");
  const rawGateway = await ask("gateway", "Select Gateway [1/2/3, default: 1]: ", "1");

  let gatewayProvider = "razorpay";
  let rzpKeyId = "";
  let rzpSecret = "";
  let cfAppId = "";
  let cfSecret = "";
  let ppClientId = "";
  let ppClientSecret = "";
  let ppClientVersion = "1";

  if (rawGateway === "2" || rawGateway.toLowerCase() === "cashfree") {
    gatewayProvider = "cashfree";
    cfAppId = await ask("cf-app", "Enter Cashfree App ID (optional for test): ", "");
    cfSecret = await ask("cf-secret", "Enter Cashfree Secret Key (optional for test): ", "");
  } else if (rawGateway === "3" || rawGateway.toLowerCase() === "phonepe") {
    gatewayProvider = "phonepe";
    ppClientId = await ask("pp-client-id", "Enter PhonePe V2 Client ID: ", "");
    ppClientSecret = await ask("pp-client-secret", "Enter PhonePe V2 Client Secret: ", "");
    ppClientVersion = await ask("pp-client-version", "Enter PhonePe V2 Client Version [1]: ", "1");
    if (!/^\d+$/.test(ppClientVersion) || Number(ppClientVersion) < 1) throw new Error("PhonePe Client Version must be a positive integer.");
  } else if (rawGateway === "4" || rawGateway.toLowerCase() === "mock") {
    throw new Error("Production deployments require a real payment gateway. Demo checkout is available in development.");
  } else {
    gatewayProvider = "razorpay";
    rzpKeyId = await ask("rzp-key", "Enter Razorpay Key ID (optional for test): ", "");
    rzpSecret = await ask("rzp-secret", "Enter Razorpay Key Secret (optional for test): ", "");
  }

  // ── Step 5: Optional Add-ons (WhatsApp Business) ──────────────────────────────
  console.log("\n📱 [STEP 5/6] Store Add-ons & Integrations");
  const enableWhatsApp = await ask("whatsapp", "Enable WhatsApp Storefront Chat & Ordering? [y/N]: ", "n");
  const isWhatsAppChatEnabled = enableWhatsApp.toLowerCase() === "y" || enableWhatsApp === "true";
  let whatsAppPhone = "";
  if (isWhatsAppChatEnabled) {
    whatsAppPhone = await ask("whatsapp-phone", "Enter WhatsApp Support Phone Number [+919876543210]: ", "+919876543210");
  }

  // Inherit shared platform credentials (Cloudinary/R2, MSG91, Razorpay fallback) from backend/.env if present
  const sharedEnvPath = path.join(backendDir, ".env");
  const sharedEnv = cliArgs["no-inherit"] ? {} : parseEnvFile(sharedEnvPath);
  // R2 buckets and credentials belong to an individual store, not the fleet.
  const storageEnvPath = cliArgs["storage-env"] ? path.resolve(String(cliArgs["storage-env"])) : "";
  if (storageEnvPath && !fs.existsSync(storageEnvPath)) throw new Error("Storage environment file not found");
  const storageEnv = storageEnvPath ? parseEnvFile(storageEnvPath) : {};

  // ── Step 6: Store Owner (ADMIN) & Storra Support (SUPER_ADMIN) Setup ───────
  console.log("\n👤 [STEP 6/6] Client Store Owner (ADMIN) Account");
  const adminEmail = await ask("admin-email", `Client Admin Email [admin@${slug}.com]: `, `admin@${slug}.com`);
  const adminPhone = await ask("admin-phone", `Client Admin Phone (required) [9999999999]: `, "9999999999");
  const defaultPassword = generatePassword(14);
  const adminPassword = await ask("admin-pass", `Client Admin Password [auto-generated: ${defaultPassword}]: `, defaultPassword);

  const storageProvider = storageEnv.STORAGE_PROVIDER || sharedEnv.STORAGE_PROVIDER || "cloudinary";
  if (storageProvider === "r2" && (!storageEnvPath || ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME", "R2_PUBLIC_DOMAIN"].some((key) => !storageEnv[key]))) {
    throw new Error("R2 provisioning requires --storage-env pointing to a store-specific file with all R2 settings");
  }
  const resolvedRzpKey = rzpKeyId || sharedEnv.RAZORPAY_KEY_ID || "";
  const resolvedRzpSecret = rzpSecret || sharedEnv.RAZORPAY_KEY_SECRET || "";
  const resolvedRzpWebhook = sharedEnv.RAZORPAY_WEBHOOK_SECRET || "";

  // ── Cryptographic Hardening ──────────────────────────────────────────────────
  const jwtSecret = generateSecret(32);
  const refreshSecret = generateSecret(32);
  const csrfSecret = generateSecret(32);

  // ── Build .env Content ───────────────────────────────────────────────────────
  const envContent = `# ==============================================================================
# STORRA STORE CONFIGURATION: ${storeName.toUpperCase()}
# Auto-generated on ${new Date().toISOString()} via provisionStore.js
# ==============================================================================

PORT=${port}
NODE_ENV=production
ALLOWED_ORIGINS=${domainUrl},http://localhost:5173
STORE_DOMAIN=${domainUrl}

# ── Database & Free-Tier Pool Safeguards ──────────────────────────────────────
MONGO_URL=${mongoUrl}
MONGO_MAX_POOL_SIZE=10
MONGO_MIN_POOL_SIZE=2

# ── Cryptographic Security ────────────────────────────────────────────────────
JWT_SECRET=${jwtSecret}
REFRESH_TOKEN_SECRET=${refreshSecret}
CSRF_SECRET=${csrfSecret}

# ── Store Identity & Branding ─────────────────────────────────────────────────
STORE_NAME=${storeName}
STORE_TAGLINE=${tagline}
EMAIL_USER=${sharedEnv.EMAIL_USER || "support@storra.io"}
STOREFRONT_THEME_LAYOUT=${themeLayoutId}
VITE_THEME_LAYOUT=${themeLayoutId}

# ── Multi-Provider Payment Gateway ────────────────────────────────────────────
PAYMENT_GATEWAY_PROVIDER=${gatewayProvider}
RAZORPAY_KEY_ID=${resolvedRzpKey}
RAZORPAY_KEY_SECRET=${resolvedRzpSecret}
RAZORPAY_WEBHOOK_SECRET=${resolvedRzpWebhook}
CASHFREE_APP_ID=${cfAppId}
CASHFREE_SECRET_KEY=${cfSecret}
CASHFREE_ENV=sandbox
PHONEPE_CLIENT_ID=${ppClientId}
PHONEPE_CLIENT_SECRET=${ppClientSecret}
PHONEPE_CLIENT_VERSION=${ppClientVersion}
PHONEPE_ENV=UAT

# ── Media & Storage (Inherited Platform Settings) ─────────────────────────────
STORAGE_PROVIDER=${storageProvider}
CLOUDINARY_CLOUD_NAME=${sharedEnv.CLOUDINARY_CLOUD_NAME || ""}
CLOUDINARY_API_KEY=${sharedEnv.CLOUDINARY_API_KEY || ""}
CLOUDINARY_API_SECRET=${sharedEnv.CLOUDINARY_API_SECRET || ""}
R2_ACCOUNT_ID=${storageEnv.R2_ACCOUNT_ID || ""}
R2_ACCESS_KEY_ID=${storageEnv.R2_ACCESS_KEY_ID || ""}
R2_SECRET_ACCESS_KEY=${storageEnv.R2_SECRET_ACCESS_KEY || ""}
R2_BUCKET_NAME=${storageEnv.R2_BUCKET_NAME || ""}
R2_PUBLIC_DOMAIN=${storageEnv.R2_PUBLIC_DOMAIN || ""}
R2_MEDIA_PREFIX=${storageEnv.R2_MEDIA_PREFIX || ""}

# ── MSG91 Transactional Email & Mobile OTP ────────────────────────────────────
MSG91_WIDGET_ID=${sharedEnv.MSG91_WIDGET_ID || ""}
MSG91_TOKEN_AUTH=${sharedEnv.MSG91_TOKEN_AUTH || ""}
MSG91_AUTH_KEY=${sharedEnv.MSG91_AUTH_KEY || ""}
MSG91_EMAIL_DOMAIN=${sharedEnv.MSG91_EMAIL_DOMAIN || ""}
MSG91_EMAIL_FROM=${sharedEnv.MSG91_EMAIL_FROM || ""}
MSG91_EMAIL_FROM_NAME=${storeName}
MSG91_TEMPLATE_OTP=${sharedEnv.MSG91_TEMPLATE_OTP || ""}
MSG91_TEMPLATE_ORDER_CONFIRMATION=${sharedEnv.MSG91_TEMPLATE_ORDER_CONFIRMATION || ""}
MSG91_TEMPLATE_ORDER_STATUS=${sharedEnv.MSG91_TEMPLATE_ORDER_STATUS || ""}
MSG91_TEMPLATE_HEALTH_ALERT=${sharedEnv.MSG91_TEMPLATE_HEALTH_ALERT || ""}

# ── Notifications & WhatsApp Addon ───────────────────────────────────────────
FEATURE_WHATSAPP_CHAT=${isWhatsAppChatEnabled}
VITE_WHATSAPP_PHONE=${whatsAppPhone}
ENABLED_EXTENSIONS=${isWhatsAppChatEnabled ? "whatsapp-business" : ""}
VITE_ENABLED_EXTENSIONS=${isWhatsAppChatEnabled ? "whatsapp-business" : ""}

# ── Shipping Coordinates (Default Warehouse) ──────────────────────────────────
WAREHOUSE_LAT=9.9312
WAREHOUSE_LNG=76.2673
LOW_STOCK_THRESHOLD=5
`;

  // Write output .env file
  const targetEnvFile = cliArgs.out || path.join(rootDir, `.env.${slug}`);
  fs.writeFileSync(targetEnvFile, envContent, "utf-8");

  // Also create a copy as default .env if requested or if none exists
  const defaultEnvPath = path.join(backendDir, ".env");
  if (!fs.existsSync(defaultEnvPath) || cliArgs["set-active"]) {
    fs.writeFileSync(defaultEnvPath, envContent, "utf-8");
  }

  // ── Database Seeding & Verification ──────────────────────────────────────────
  console.log("\n========================================================");
  console.log("   🔄 TESTING DATABASE CONNECTION & SEEDING INITIAL DATA");
  console.log("========================================================");

  let dbConnected = false;
  const supportEmail = cliArgs["support-email"] || "support@storra.io";
  const supportPhone = cliArgs["support-phone"] || "9999999999";
  const supportPassword = cliArgs["support-pass"] || generatePassword(20);
  try {
    const mongoose = requireFromWorkspace("mongoose");
    console.log(`⏳ Connecting to: ${mongoUrl.replace(/\/\/([^:]+):([^@]+)@/, "//***:***@")} ...`);

    await mongoose.connect(mongoUrl, {
      maxPoolSize: 10,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 8000,
    });
    dbConnected = true;
    console.log("✅ MongoDB Atlas connection successful!");

    // Check if bcrypt is available
    let hashedPassword = adminPassword;
    try {
      const bcrypt = requireFromWorkspace("bcryptjs");
      hashedPassword = await bcrypt.hash(adminPassword, 12);
    } catch {
      console.log("ℹ️  (bcryptjs not found locally — password stored for first-run hash)");
    }

    // ── Seed User Accounts ───────────────────────────────────────────────────
    const UserSchema = new mongoose.Schema({}, { strict: false });
    const User = mongoose.models.User || mongoose.model("User", UserSchema, "users");

    // 1. Client Store Owner Account (Role: ADMIN)
    const existingClientAdmin = await User.findOne({ email: adminEmail });
    if (existingClientAdmin) {
      console.log(`ℹ️  Existing Store Admin found (${adminEmail}). Updating credentials...`);
      await User.updateOne(
        { _id: existingClientAdmin._id },
        {
          $set: {
            username: `${storeName} Admin`,
            email: adminEmail,
            phone: adminPhone,
            password: hashedPassword,
            role: "ADMIN",
            isVerified: true,
          },
        }
      );
    } else {
      await User.create({
        username: `${storeName} Admin`,
        email: adminEmail,
        phone: adminPhone,
        password: hashedPassword,
        role: "ADMIN",
        isVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      console.log(`✅ Client Store Owner (ADMIN) created successfully: ${adminEmail}`);
    }

    // 2. Storra Platform Support Account (Role: SUPER_ADMIN)
    let supportHashedPassword = supportPassword;
    try {
      const bcrypt = requireFromWorkspace("bcryptjs");
      supportHashedPassword = await bcrypt.hash(supportPassword, 12);
    } catch {}

    const existingSupport = await User.findOne({ role: "SUPER_ADMIN" });
    if (existingSupport) {
      console.log(`ℹ️  Storra Support account confirmed: ${existingSupport.email || existingSupport.username}`);
    } else {
      await User.create({
        username: "Storra Platform Support",
        email: supportEmail,
        phone: supportPhone,
        password: supportHashedPassword,
        role: "SUPER_ADMIN",
        isVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      console.log(`✅ Storra Platform Support (SUPER_ADMIN) created: ${supportEmail}`);
    }

    // Upsert AppSettings for branding, layout, and payment gateway
    const AppSettingSchema = new mongoose.Schema({ key: String, value: mongoose.Schema.Types.Mixed }, { strict: false });
    const AppSetting = mongoose.models.AppSetting || mongoose.model("AppSetting", AppSettingSchema, "appsettings");

    await AppSetting.updateOne({ key: "COMPANY_NAME" }, { $set: { key: "COMPANY_NAME", value: storeName } }, { upsert: true });
    await AppSetting.updateOne({ key: "STORE_NAME" }, { $set: { key: "STORE_NAME", value: storeName } }, { upsert: true });
    await AppSetting.updateOne({ key: "COMPANY_TAGLINE" }, { $set: { key: "COMPANY_TAGLINE", value: tagline } }, { upsert: true });
    await AppSetting.updateOne({ key: "MSG91_EMAIL_FROM_NAME" }, { $set: { key: "MSG91_EMAIL_FROM_NAME", value: storeName } }, { upsert: true });
    await AppSetting.updateOne({ key: "STORE_DOMAIN" }, { $set: { key: "STORE_DOMAIN", value: domainUrl } }, { upsert: true });
    await AppSetting.updateOne({ key: "THEME_LAYOUT_ID" }, { $set: { key: "THEME_LAYOUT_ID", value: themeLayoutId } }, { upsert: true });
    await AppSetting.updateOne({ key: "PAYMENT_GATEWAY_PROVIDER" }, { $set: { key: "PAYMENT_GATEWAY_PROVIDER", value: gatewayProvider } }, { upsert: true });
    if (isWhatsAppChatEnabled) {
      await AppSetting.updateOne({ key: "FEATURE_WHATSAPP_CHAT" }, { $set: { key: "FEATURE_WHATSAPP_CHAT", value: true } }, { upsert: true });
    }

    console.log("✅ Store branding and layout settings seeded successfully into AppSetting!");
    await mongoose.disconnect();
  } catch (err) {
    console.warn(`⚠️  Database auto-connect skipped or timed out: ${err.message}`);
    console.log("   (The .env file was generated. Once the DB cluster is ready, run 'npm run db:init'.)");
  }

  // ── Success Summary ──────────────────────────────────────────────────────────
  console.log("\n========================================================");
  console.log("   🎉 STORE PROVISIONING COMPLETE!");
  console.log("========================================================");
  console.log(`📁 Config File Created  : ${targetEnvFile}`);
  console.log(`🏪 Store Name           : ${storeName}`);
  console.log(`🎨 Layout Archetype     : ${themeLayoutId}`);
  console.log(`💳 Payment Gateway      : ${gatewayProvider.toUpperCase()}`);
  console.log(`📱 WhatsApp Chat        : ${isWhatsAppChatEnabled ? "ENABLED (" + whatsAppPhone + ")" : "DISABLED"}`);
  console.log(`🔒 Atlas Free-Tier Pool : Capped at maxPoolSize=10`);
  console.log("--------------------------------------------------------");
  console.log("👤 CLIENT CREDENTIALS (Hand over to Store Owner):");
  console.log(`   Role     : ADMIN (Full Store Management)`);
  console.log(`   Email    : ${adminEmail}`);
  console.log(`   Phone    : ${adminPhone}`);
  console.log(`   Password : ${adminPassword}`);
  console.log(`   Portal   : ${domainUrl}/login  --> Lands in /admin-dashboard`);
  console.log("--------------------------------------------------------");
  console.log("🛠️  STORRA SUPPORT CREDENTIALS (Internal Storra Team Only):");
  console.log(`   Role     : SUPER_ADMIN (Monitoring & Invisible Intervention)`);
  console.log(`   Email    : ${supportEmail}`);
  console.log(`   Password : ${supportPassword}`);
  console.log(`   Portal   : ${domainUrl}/login  --> Lands in /super-admin-dashboard`);
  console.log("   Notice   : Super Admin actions are automatically hidden from Client Admin logs.");
  console.log("--------------------------------------------------------");
  console.log("🚀 NEXT STEPS TO LAUNCH:");
  console.log(`   1. Deploy or start backend: cd backend && npm run dev`);
  console.log(`   2. Launch storefront      : cd frontend && npm run dev`);
  console.log(`   3. Give Client their ADMIN credentials above.`);
  console.log("========================================================\n");
}

main().catch((err) => {
  console.error("\n❌ Fatal error provisioning store:", err);
  process.exit(1);
});
