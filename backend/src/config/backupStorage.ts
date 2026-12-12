// src/config/backupStorage.ts
//
// Dedicated S3 / Cloudflare R2 client strictly isolated for database backups and disaster recovery.
// Unlike storefront media storage (which serves public assets over a CDN domain),
// database backups contain sensitive business data, customer PII, order records, and password hashes.
// Backups MUST fail closed if dedicated BACKUP_R2_* credentials are absent and MUST NEVER
// silently fall back to the public storefront R2_* bucket.

import { S3Client, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "./env";
import { dbNameFromUri } from "../utils/dbTools";

let cachedClient: S3Client | null = null;
let cachedCredentialsSignature = "";

/**
 * Resolves strictly dedicated BACKUP_R2_* credentials with ZERO fallback to public R2_*.
 */
export function getBackupStorageCredentials() {
  const accountId = (env.BACKUP_R2_ACCOUNT_ID || "").trim();
  const accessKeyId = (env.BACKUP_R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (env.BACKUP_R2_SECRET_ACCESS_KEY || "").trim();
  const bucketName = (env.BACKUP_R2_BUCKET_NAME || "").trim();
  const customEndpoint = (env.BACKUP_R2_ENDPOINT || "").trim();

  const endpoint = customEndpoint || (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : "");

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    endpoint,
  };
}

/**
 * Verifies dedicated R2 backup credentials are configured AND distinct from the public storefront bucket.
 */
export function isBackupStorageConfigured(): boolean {
  const { accessKeyId, secretAccessKey, bucketName, endpoint } = getBackupStorageCredentials();
  if (!accessKeyId || !secretAccessKey || !bucketName || !endpoint) {
    return false;
  }
  const publicBucket = (env.R2_BUCKET_NAME || "").trim();
  if (publicBucket && bucketName === publicBucket) {
    return false;
  }
  return true;
}

/**
 * Computes a sanitized, store-specific R2 object prefix (e.g. "backups/store_a/")
 * as a defense-in-depth isolation boundary on top of separate per-store R2 accounts/buckets.
 * Supports BACKUP_STORE_PREFIX with fallback to legacy BACKUP_STORE_ID or database name.
 */
export function getStoreBackupPrefix(sourceDb?: string): string {
  const rawPrefix =
    (env.BACKUP_STORE_PREFIX || "").trim() ||
    (env.BACKUP_STORE_ID || "").trim() ||
    dbNameFromUri(process.env.MONGO_URL ?? env.MONGO_URL ?? sourceDb ?? "storra");

  const sanitized = rawPrefix
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  const slug = sanitized || "storra";
  return `backups/${slug}/`;
}

export function getBackupR2Client(): S3Client {
  const { accountId, accessKeyId, secretAccessKey, bucketName, endpoint } = getBackupStorageCredentials();

  if (!accessKeyId || !secretAccessKey || !bucketName || !endpoint) {
    throw new Error(
      "Dedicated Cloudflare R2 backup storage is not configured. Ensure BACKUP_R2_ACCESS_KEY_ID, " +
        "BACKUP_R2_SECRET_ACCESS_KEY, BACKUP_R2_BUCKET_NAME, and BACKUP_R2_ACCOUNT_ID (or BACKUP_R2_ENDPOINT) are set in .env.",
    );
  }

  const publicBucket = (env.R2_BUCKET_NAME || "").trim();
  if (publicBucket && bucketName === publicBucket) {
    throw new Error(
      "Security violation: BACKUP_R2_BUCKET_NAME cannot match the public storefront R2_BUCKET_NAME. " +
        "Backups must use a strictly isolated, private Cloudflare R2 bucket.",
    );
  }

  const signature = `${endpoint}|${accountId}|${accessKeyId}|${bucketName}`;
  if (cachedClient && cachedCredentialsSignature === signature) {
    return cachedClient;
  }

  cachedClient = new S3Client({
    region: "auto",
    endpoint,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
  cachedCredentialsSignature = signature;

  return cachedClient;
}

export function resetBackupR2Client(): void {
  cachedClient = null;
  cachedCredentialsSignature = "";
}

export function getBackupBucketName(): string {
  const { bucketName } = getBackupStorageCredentials();
  if (!bucketName) {
    throw new Error("BACKUP_R2_BUCKET_NAME is not configured.");
  }
  const publicBucket = (env.R2_BUCKET_NAME || "").trim();
  if (publicBucket && bucketName === publicBucket) {
    throw new Error("BACKUP_R2_BUCKET_NAME cannot match public R2_BUCKET_NAME.");
  }
  return bucketName;
}

/**
 * Verifies an uploaded object exists in R2 with the expected byte size.
 */
export async function verifyR2ObjectUpload(key: string, expectedSizeBytes: number): Promise<void> {
  const client = getBackupR2Client();
  const bucket = getBackupBucketName();
  const head = await client.send(
    new HeadObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );
  if (typeof head.ContentLength === "number" && head.ContentLength !== expectedSizeBytes) {
    throw new Error(
      `R2 upload verification mismatch for ${key}: expected ${expectedSizeBytes} bytes, got ${head.ContentLength} bytes.`,
    );
  }
}

/**
 * Generates a secure, short-lived presigned URL for Super Admin downloading.
 * Defaults to 15 minutes (900 seconds) expiration.
 */
export async function generatePresignedDownloadUrl(key: string, expiresInSeconds: number = 900): Promise<string> {
  const client = getBackupR2Client();
  const bucket = getBackupBucketName();

  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
    ResponseContentDisposition: `attachment; filename="${key.split("/").pop()}"`,
  });

  return await getSignedUrl(client, command, { expiresIn: expiresInSeconds });
}

export default {
  getBackupR2Client,
  resetBackupR2Client,
  getBackupBucketName,
  getStoreBackupPrefix,
  isBackupStorageConfigured,
  generatePresignedDownloadUrl,
  getBackupStorageCredentials,
  verifyR2ObjectUpload,
};
