# Backup, Restore & Disaster Recovery

**Status:** Pure-Node streaming backup engine, AES-256-GCM encryption at rest, isolated private Cloudflare R2 multipart uploads, MongoDB distributed lease locks (`BackupLock` / `BackupRun`), Super Admin UI monitoring, and host-cron multi-store orchestration are active.

---

## 1. Architecture — What Is Protected

Each Storra store runs as an **isolated single-store deployment** with its own:
- Application directory (`backend/`, `frontend/`, `backend/.env` or `ENV_FILE`)
- MongoDB database (`MONGO_URL`)
- Private Cloudflare R2 **backup** account/bucket (`BACKUP_R2_*` — strictly separate from public storefront `R2_*` media)
- Store-specific R2 object prefix safeguard (`backups/<BACKUP_STORE_PREFIX or BACKUP_STORE_ID or dbName>/`)
- Optional AES-256-GCM encryption key (`BACKUP_ENCRYPTION_KEY`)

**What is in database backups:**
- All MongoDB collections (users, orders, products, categories, staff, audit logs, capped `systemlogs` options) plus **all secondary index definitions** (`FORMAT_VERSION = 2`, Canonical Extended JSON).
- Archives are compressed with streaming gzip (`BACKUP_GZIP_LEVEL=5` default) and optionally encrypted (`STR1` header + 12-byte IV + AES-256-GCM ciphertext + 16-byte Auth Tag, saved as `.ndjson.gz.enc`).

**What is outside database backups (separate DR required):**
- **Media files** in the storefront `R2_BUCKET_NAME` or Cloudinary — enable Cloudflare R2 object versioning / replication independently.
- **Secrets & `.env` configuration** (`MONGO_URL`, `JWT_SECRET`, `REFRESH_TOKEN_SECRET`, `BACKUP_ENCRYPTION_KEY`, payment gateway keys) — **never** stored inside DB archives. Always store an independent offline encrypted copy of each store's `.env` and `BACKUP_ENCRYPTION_KEY`. Loss of `BACKUP_ENCRYPTION_KEY` makes `.ndjson.gz.enc` backups permanently unrecoverable.

---

## 2. RTO / RPO Targets

| Target | Value | Basis |
|---|---|---|
| **RPO** (Max Data Loss) | ≤ 24 hours | Automated daily backup (`host_cron` or staggered `node-cron`). Drops to seconds once a cluster upgrades to MongoDB Atlas M10+ with Continuous Cloud Backup / PITR. |
| **RTO** (Max Downtime) | ≤ 4 hours | Time to provision DB if lost, run `npm run restore` using `.meta.json` SHA-256 + `BACKUP_ENCRYPTION_KEY`, verify migrations, and restart app. |

---

## 3. Scheduling & Concurrency Isolation

### In-Process Staggered `node-cron` (`ENABLE_BACKUP_CRON=true`, Default)
```env
ENABLE_BACKUP_CRON=true
BACKUP_CRON_SCHEDULE=auto
BACKUP_TIMEZONE=Asia/Kolkata
```
`BACKUP_CRON_SCHEDULE=auto` deterministically hashes the store prefix/DB name into an off-peak `00:00–05:59` slot, while MongoDB `BackupLock` guarantees at most one worker runs per store. On failure, one automatic retry runs after 60 seconds.

### Alternative for Multi-Store Shared Hosting: Host OS Cron (`ENABLE_BACKUP_CRON=false`)
In `.env` for each co-located store:
```env
ENABLE_BACKUP_CRON=false
BACKUP_MAX_COPIES=7
BACKUP_KEEP_LOCAL_COPIES=0
```
Schedule [`scripts/host-cron-backup-all.sh`](../scripts/host-cron-backup-all.sh) via hosting cPanel/hPanel/crontab so stores execute sequentially (or `MAX_CONCURRENT_STORES=2`) outside Passenger HTTP workers, preventing event-loop spikes, Phusion Passenger worker races, and overnight idle-app suspension misses.

---

## 4. Retention Policy

- **Default Remote R2 Retention:** `BACKUP_MAX_COPIES=7` (14–30 recommended for high-transaction stores), strictly scoped to the store's prefix (`backups/<storePrefix>/`).
- **Default Local Disk Retention:** `BACKUP_KEEP_LOCAL_COPIES=0` (removes local disk archive & manifest immediately after verified R2 `HeadObject` check; keeps 1 local copy automatically if R2 is not configured).

---

## 5. Restore Procedure

### 5a. Scratch / Verification Restore
```bash
npm run restore -- --archive=./backups/backup_2026-12-09T02-00-00.ndjson.gz.enc --uri="mongodb+srv://.../scratch_db"
# Or pass key explicitly if not loaded from .env:
npm run restore -- --archive=./backups/backup_2026-12-09T02-00-00.ndjson.gz.enc --uri="mongodb+srv://.../scratch_db" --encryption-key="<hex-or-passphrase>"
```
Legacy unencrypted `.ndjson.gz` archives restore seamlessly using the same command.

### 5b. Production Restore (Disaster Recovery Only)
```bash
npm run restore -- --archive=<path> --uri="$MONGO_URL" --confirm-production
```
Requires `--confirm-production` when targeting live `MONGO_URL`, verifies SHA-256 + GCM authentication tag, restores collections, and recreates captured non-`_id_` indexes. Stop writes (or enable maintenance mode) before executing a live overwrite.

### 5c. Automated Monthly Restore Drill
```bash
npm run backup:drill
```
Dumps a fresh snapshot, restores into an ephemeral 38-byte-safe scratch DB, verifies collection document **and** index counts match 1:1, and drops the scratch DB automatically.
