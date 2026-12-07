# R2 media and backup setup

The application can put storefront media and database backups in the same **private** R2 bucket. The media Worker in `cloudflare/media-worker` exposes only `storra-media/<store-slug>/...`. Backups use `backups/<store-slug>/...`, which the Worker never serves. Choose store slugs that do not collide with another project's keys.

## Required Cloudflare setup

1. Rotate any credentials that were exposed in chat. Create an R2 token scoped to the intended bucket and keep the secret out of source control.
2. Keep the shared bucket private. Disable its `r2.dev` URL and any direct public custom-domain connections; a public bucket bypasses the Worker and exposes backups. Check that the other project does not rely on public access before making any changes.
3. Set `bucket_name` in `cloudflare/media-worker/wrangler.toml`, bind it as `MEDIA_BUCKET`, deploy the Worker and route a dedicated media hostname to it. Do not replace or reconfigure an existing hostname used by another project without checking its dependencies. Worker routes, DNS and credentials must be configured in Cloudflare by an authorized operator. See https://developers.cloudflare.com/r2/api/workers/workers-api-reference/.
4. Set the following in each store's server-side environment, replacing the placeholders:

```env
STORAGE_PROVIDER=r2
R2_ACCOUNT_ID=<account-id>
R2_ACCESS_KEY_ID=<media-key-id>
R2_SECRET_ACCESS_KEY=<media-secret>
R2_BUCKET_NAME=<private-bucket-name>
R2_PUBLIC_DOMAIN=https://<worker-media-hostname>
R2_MEDIA_PREFIX=storra-media/<unique-store-slug>

BACKUP_SCHEDULE_ENABLED=true
BACKUP_TIMEZONE=Asia/Kolkata
BACKUP_STORE_ID=<unique-store-slug>
BACKUP_ALLOW_SHARED_PRIVATE_BUCKET=true
BACKUP_R2_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com
BACKUP_R2_ACCESS_KEY_ID=<backup-key-id>
BACKUP_R2_SECRET_ACCESS_KEY=<backup-secret>
BACKUP_R2_BUCKET_NAME=<private-bucket-name>
```

The media domain must point to the Worker, not directly to the bucket. The `BACKUP_R2_*` settings configure backup storage; they do not configure media uploads. If using separate buckets instead, keep the backup bucket private, set `BACKUP_ALLOW_SHARED_PRIVATE_BUCKET=false`, and follow the appropriate public media delivery setup. Never commit environment files or credentials.

The Worker serves all uploaded images under the media prefix to anyone who knows their URLs. **Payment screenshots currently use the same upload path and are public via those URLs.** Private receipt storage and authorized access have not been implemented; do not use this media setup for sensitive screenshots until that is addressed.

For provisioning, pass `--storage-env path/to/store-media.env`; this file must contain the R2 media settings above. R2 settings are not inherited from the shared backend environment. Configure backup settings in the generated environment separately.

Existing Cloudinary URLs are not migrated automatically. Keep the old Cloudinary credentials configured until those images have been migrated or are no longer needed. Keep the same media domain and prefix configured to allow deletion of its objects.

## Daily backup behavior

The job runs at 02:00 in `BACKUP_TIMEZONE` while the server and database are running. A database lease prevents concurrent scheduled jobs for the same database. The archive contains database collections; it does not include R2 media objects, local uploads, environment configuration or external services. Local retention uses `BACKUP_RETENTION_COUNT`; remote archives are not automatically pruned. Configure a suitable R2 lifecycle policy separately and test restoring archives. The job logs failures, does not retry or catch up missed runs, and requires monitoring. Use an external scheduler if catch-up guarantees are needed.

Super Admins can open **Database Backups** in the portal to see the schedule and trigger a manual backup. When the R2 backup settings are valid, the manual backup is uploaded to R2 and also temporarily available for local download. With no R2 settings it is local-only; incomplete settings prevent a backup from starting. The portal's R2 status describes configuration only, not a live connection check. Downloads use local temporary storage and may disappear on restart or be unavailable across server instances.

Manual CLI off-site uploads use `--upload-r2` with the `BACKUP_R2_*` settings. They no longer automatically use the public media bucket when `STORAGE_PROVIDER=r2`.

## Local checks

Run `npx tsx tests/r2-storage.test.ts` and `npx tsx tests/backup-r2.test.ts` from `backend`, and `node cloudflare/media-worker/worker.test.mjs` from the repository root. These use mocks; they do not verify the real bucket, Cloudflare deployment, scheduler, or restore.
