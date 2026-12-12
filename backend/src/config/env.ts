// src/config/env.ts
// Validates ALL environment variables at startup using Zod.
// The app will exit immediately with a clear error if any required variable is missing.
// Import { env } instead of process.env throughout the app.

import { z } from "zod";
import dotenv from "dotenv";
import path from "path";

// Load explicit ENV_FILE first when running multiple isolated store instances from one build,
// then fall back to default .env paths without overriding already-set store variables.
if (process.env.ENV_FILE) {
  dotenv.config({ path: path.resolve(process.env.ENV_FILE), override: true });
}
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

 console.log(".env loads");

const KNOWN_WEAK_BACKUP_KEYS = new Set([
  "secret",
  "changeme",
  "change_me",
  "replace_me",
  "placeholder",
  "default",
  "password",
  "123456",
  "mysecretkey123",
  "dev-secret",
  "test-secret",
  "your-secret-key",
  "your_secret_key",
]);

export const isWeakOrPlaceholderSecret = (value: string): boolean => {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (KNOWN_WEAK_BACKUP_KEYS.has(trimmed.toLowerCase())) return true;
  if (/(changeme|change_me|replace_me|placeholder|your[_-]?secret)/i.test(trimmed)) return true;
  if (new Set(trimmed).size < 4) return true;
  return false;
};

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.string().default("5000"),
  ALLOWED_ORIGINS: z.string().default("http://localhost:5173"),

  // Database — MONGO_URL is the only var Mongoose reads (see config/database.ts).
  MONGO_URL: z.string().min(1, "MONGO_URL is required"),

  // JWT
  JWT_SECRET: z.string().min(1, "JWT_SECRET is required"),
  REFRESH_TOKEN_SECRET: z
    .string()
    .min(1, "REFRESH_TOKEN_SECRET is required")
    .default("mysecretkey123_refresh"),

  // System alert recipient — the health monitor's "[System Alert]" emails go here.
  // Falls back to official platform support email.
  EMAIL_USER: z.string().default("support@storra.io"),

  // Store Brand Identity (optional overrides; dynamic AppSetting values take precedence)
  STORE_NAME: z.string().default(""),
  STORE_DOMAIN: z.string().default(""),
  STORE_LOGO: z.string().default(""),
  STORE_TAGLINE: z.string().default(""),

  // Storage Provider: "r2" (Cloudflare R2 - recommended) or "cloudinary"
  STORAGE_PROVIDER: z.enum(["r2", "cloudinary"]).default("cloudinary"),

  // Cloudflare R2 (10GB free, unlimited zero-cost egress) - Public Media
  R2_ACCOUNT_ID: z.string().default(""),
  R2_ACCESS_KEY_ID: z.string().default(""),
  R2_SECRET_ACCESS_KEY: z.string().default(""),
  R2_BUCKET_NAME: z.string().default(""),
  R2_PUBLIC_DOMAIN: z.string().default(""),
  R2_MEDIA_PREFIX: z.string().default(""),

  // Cloudflare R2 - Dedicated Private Database Backups (Strictly Private Bucket)
  BACKUP_R2_ACCOUNT_ID: z.string().default(""),
  BACKUP_R2_ACCESS_KEY_ID: z.string().default(""),
  BACKUP_R2_SECRET_ACCESS_KEY: z.string().default(""),
  BACKUP_R2_BUCKET_NAME: z.string().default(""),
  BACKUP_R2_ENDPOINT: z.string().default(""),

  // Cloudinary (legacy)
  CLOUDINARY_CLOUD_NAME: z.string().default(""),
  CLOUDINARY_API_KEY: z.string().default(""),
  CLOUDINARY_API_SECRET: z.string().default(""),

  // Multi-Provider Payment Gateway Configuration (Universal Codebase)
  PAYMENT_GATEWAY_PROVIDER: z.string().default("razorpay"),

  // Razorpay — storefront e-commerce checkout
  RAZORPAY_KEY_ID: z.string().default(""),
  RAZORPAY_KEY_SECRET: z.string().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().default(""),

  // Cashfree PG (Alternative Payment Provider)
  CASHFREE_APP_ID: z.string().default(""),
  CASHFREE_SECRET_KEY: z.string().default(""),
  CASHFREE_ENV: z.string().default("sandbox"),

  // PhonePe PG (Alternative Payment Provider)
  PHONEPE_MERCHANT_ID: z.string().default(""),
  PHONEPE_SALT_KEY: z.string().default(""),
  PHONEPE_SALT_INDEX: z.string().default("1"),
  PHONEPE_CLIENT_ID: z.string().default(""),
  PHONEPE_CLIENT_SECRET: z.string().default(""),
  PHONEPE_CLIENT_VERSION: z.coerce.number().int().positive().default(1),
  PHONEPE_ENV: z.string().default("UAT"),

  // MongoDB Atlas Connection Pool Safeguards (M0 Free Tier connection protection)
  MONGO_MAX_POOL_SIZE: z.coerce.number().default(10),
  MONGO_MIN_POOL_SIZE: z.coerce.number().default(2),

  // MSG91 Mobile OTP (SMS widget) — MSG91_AUTH_KEY is the account-wide key, also
  // used to authenticate the Email API calls below.
  MSG91_AUTH_KEY: z.string().default(""),
  MSG91_TOKEN_AUTH: z.string().default(""),
  MSG91_WIDGET_ID: z.string().default(""),

  // MSG91 Email API — replaces the old SMTP/nodemailer transport for every
  // transactional email (OTP, order confirmation, order status, system alerts).
  // MSG91_EMAIL_DOMAIN must be a domain verified in MSG91's Email dashboard, and
  // MSG91_EMAIL_FROM must be an address on that domain. Each MSG91_TEMPLATE_*
  // is the id of a template created in MSG91's dashboard (Email > Templates) with
  // {{variable}} placeholders matching what config/mailer.ts's payload builders
  // send — see that file's per-template variable list. Left blank, sendEmail()
  // logs a warning and no-ops instead of failing the request (see config/msg91Email.ts).
  MSG91_EMAIL_DOMAIN: z.string().default(""),
  MSG91_EMAIL_FROM: z.string().default(""),
  MSG91_EMAIL_FROM_NAME: z.string().default("Store"),
  MSG91_TEMPLATE_OTP: z.string().default(""),
  MSG91_TEMPLATE_ORDER_CONFIRMATION: z.string().default(""),
  MSG91_TEMPLATE_ORDER_STATUS: z.string().default(""),
  MSG91_TEMPLATE_HEALTH_ALERT: z.string().default(""),

  // Shipping
  WAREHOUSE_LAT: z.string().default("9.9312"),
  WAREHOUSE_LNG: z.string().default("76.2673"),

  // Background job / inventory alert config
  LOW_STOCK_THRESHOLD: z.string().default("5"),

  // Backup / disaster recovery (see docs/DISASTER_RECOVERY.md)
  BACKUP_DIR: z.string().default("./backups"),
  // Multi-copy remote retention policy (default: 7 remote R2 copies; 0 local copies once uploaded to R2)
  BACKUP_MAX_COPIES: z.string().default("7"),
  BACKUP_RETENTION_COUNT: z.string().default("7"),
  BACKUP_KEEP_LOCAL_COPIES: z.string().default("0"),
  BACKUP_RETENTION_DAYS: z.string().default("7"),
  BACKUP_RETENTION_WEEKS: z.string().default("1"),
  BACKUP_RETENTION_MONTHS: z.string().default("1"),
  // Server-side in-process backup cron (set ENABLE_BACKUP_CRON=false when using hosting-level OS cron)
  ENABLE_BACKUP_CRON: z.string().default("true"),
  // Accepts any 5-field cron expression or "auto" (deterministic off-peak slot inside 00:00–05:59)
  BACKUP_CRON_SCHEDULE: z.string().default("auto"),
  BACKUP_TIMEZONE: z.string().default("Asia/Kolkata"),
  // Gzip compression level (1-9; default 5 balances CPU load and archive size on shared hosting)
  BACKUP_GZIP_LEVEL: z.string().default("5"),
  // Store-specific R2 object prefix safeguard (falls back to legacy BACKUP_STORE_ID or DB name if omitted)
  BACKUP_STORE_PREFIX: z.string().default(""),
  BACKUP_STORE_ID: z.string().default(""),
  // Optional AES-256-GCM encryption key for archives (64 hex chars, 32-byte base64, or passphrase >= 16 chars)
  BACKUP_ENCRYPTION_KEY: z.string().default(""),
  // Distributed MongoDB backup lock lease duration in milliseconds (default 30 min)
  BACKUP_LOCK_TTL_MS: z.string().default("1800000"),

  // CSRF — secret used to sign the double-submit CSRF cookie/token pair.
  CSRF_SECRET: z.string().default("dev_csrf_secret_change_me"),
}).superRefine((data, ctx) => {
  const backupEncKey = data.BACKUP_ENCRYPTION_KEY.trim();
  if (backupEncKey) {
    const isHex64 = /^[0-9a-f]{64}$/i.test(backupEncKey);
    const isBase64_32 = Buffer.from(backupEncKey, "base64").length === 32 && backupEncKey.length >= 43;
    if (isWeakOrPlaceholderSecret(backupEncKey) || (!isHex64 && !isBase64_32 && backupEncKey.length < 16)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["BACKUP_ENCRYPTION_KEY"],
        message: "BACKUP_ENCRYPTION_KEY must be a 64-char hex key, 32-byte base64 key, or strong passphrase (>= 16 chars).",
      });
    }
  }
});

export type EnvConfig = z.infer<typeof envSchema>;

export const validateEnv = (rawEnv: Record<string, string | undefined>) => {
  return envSchema.safeParse(rawEnv);
};

const parsed = validateEnv(process.env);

if (!parsed.success) {
  console.error("\n❌ Invalid or missing environment variables:\n");
  const errors = parsed.error.flatten().fieldErrors;
  Object.entries(errors).forEach(([key, messages]) => {
    console.error(`  ${key}: ${messages?.join(", ")}`);
  });
  console.error("\nCreate a .env file based on .env.example and restart.\n");
  process.exit(1);
}

export const env = parsed.data;
