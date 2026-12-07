import { env } from "../config/env";

export function backupR2Configuration() {
  const values = [env.BACKUP_STORE_ID, env.BACKUP_R2_ENDPOINT, env.BACKUP_R2_ACCESS_KEY_ID, env.BACKUP_R2_SECRET_ACCESS_KEY, env.BACKUP_R2_BUCKET_NAME];
  if (values.every((value) => !value.trim())) return null;
  if (values.some((value) => !value.trim())) throw new Error("R2 backup configuration is incomplete");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(env.BACKUP_STORE_ID)) throw new Error("BACKUP_STORE_ID must be a lowercase store slug");
  const endpoint = new URL(env.BACKUP_R2_ENDPOINT);
  if (endpoint.protocol !== "https:" || !/^[a-z0-9]+\.r2\.cloudflarestorage\.com$/.test(endpoint.hostname) || endpoint.pathname !== "/" || endpoint.search || endpoint.hash || endpoint.username || endpoint.password || endpoint.port) throw new Error("Invalid BACKUP_R2_ENDPOINT");
  if (env.STORAGE_PROVIDER === "r2" && env.R2_BUCKET_NAME === env.BACKUP_R2_BUCKET_NAME &&
      (env.BACKUP_ALLOW_SHARED_PRIVATE_BUCKET !== "true" || !/^storra-media\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(env.R2_MEDIA_PREFIX))) {
    throw new Error("Shared R2 bucket requires the private media Worker configuration");
  }
  return {
    store: env.BACKUP_STORE_ID,
    r2Endpoint: env.BACKUP_R2_ENDPOINT,
    r2AccessKeyId: env.BACKUP_R2_ACCESS_KEY_ID,
    r2SecretAccessKey: env.BACKUP_R2_SECRET_ACCESS_KEY,
    r2BucketName: env.BACKUP_R2_BUCKET_NAME,
  };
}
