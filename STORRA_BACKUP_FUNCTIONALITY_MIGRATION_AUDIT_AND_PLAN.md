# STORRA – Database Backup & Disaster Recovery Functionality Migration Audit & Implementation Plan

> **Document Status:** Phase 1 Comparative Audit & Migration Plan (Read-Only Audit Complete; No Code Changes Executed)  
> **Source Authoritative Reference:** `c:\Unaiz Code\storra-hub-updated\Storra`  
> **Target Repository:** `c:\Unaiz Code\storra-hub-updated`  
> **Scope Exclusion:** Storefront media migration (Cloudinary → Cloudflare R2) is strictly out of scope and remains untouched.

---

## 1. Executive Summary

This document presents the exhaustive comparative codebase audit, functional parity traceability matrix, architectural gap analysis, and phased implementation plan for migrating the production database backup and disaster recovery (DR) system from the authoritative **source** repository (`Storra/`) into the restructured **target** repository (`storra-hub-updated/`), while cleanly removing the conflicting GitHub Actions backup execution mechanism.

Both `Storra` and `storra-hub-updated` operate under an **isolated single-tenant store deployment model** (one application instance + one MongoDB database per store, parameterized via `.env`). However, the two codebases diverged significantly in their backup, scheduling, security, and platform architecture:

- **Source (`Storra`)** implements a complete, hardened, pure-Node.js backup and disaster recovery platform featuring:
  - In-process `node-cron` scheduler (`backupSchedule.service.ts`) with deterministic `"auto"` off-peak staggering (`00:00–05:59`), explicit timezone support, single 60-second transient retry, and graceful shutdown.
  - Pure-Node.js streaming backup engine (`databaseBackup.service.ts`, `FORMAT_VERSION = 2`) with Canonical Extended JSON (`BSON.EJSON`), collection options & secondary index capture, cooperative event-loop yielding, configurable Gzip compression, dual SHA-256 digests, optional AES-256-GCM encryption (`STR1` header), atomic `.tmp` writes, and companion `.meta.json` manifests.
  - Strictly isolated private Cloudflare R2 backup storage (`backupStorage.ts`) failing closed if `BACKUP_R2_*` credentials are missing or collide with public `R2_BUCKET_NAME`, store-scoped `backups/<slug>/` prefixes, 16 MB multipart uploads (`@aws-sdk/lib-storage`), post-upload `HeadObject` byte-size verification, 15-minute presigned download URLs (`@aws-sdk/s3-request-presigner`), and configurable remote/local retention pruning (`BACKUP_MAX_COPIES=7`, `BACKUP_KEEP_LOCAL_COPIES=0`).
  - MongoDB distributed lease locking (`BackupLock`) with 60-second heartbeat renewal, persistent run history (`BackupRun`), Super Admin failure notifications (in-app + MSG91 email), `healthMonitor.ts` missed/failed backup detection (28-hour threshold), `AuditLog` tracking, full Super Admin React UI (`SuperAdminBackups.tsx`), and CLI restore + isolated restore drill tooling (`restore.ts`, `restoreDrill.ts`, `host-cron-backup-all.sh`).
- **Target (`storra-hub-updated`)** introduces valuable platform improvements—an Extension & Hook Framework (`core/extensionLoader.ts`), Dynamic Feature Matrix (`config/features.ts`), Multi-Gateway Payment support, `ENV_FILE` multi-store override in `config/env.ts`, MongoDB connection pool caps, port-scoped auth/CSRF cookies (`utils/authCookies.ts`), `AuditLog.actorRole` filtering, React Query in `SuperAdminBackup.tsx`, and Docker/cPanel/VPS fleet packaging scripts—alongside a **simpler, conflicting backup implementation**:
  - Two GitHub Actions backup workflows (`.github/workflows/daily-backup.yml` and `backend/.github/workflows/daily-backup.yml`),
  - A CommonJS backup engine (`storeBackup.cjs`) lacking encryption, SHA-256 verification, manifests, multipart upload, and remote R2 pruning,
  - A basic `scheduledBackup.service.ts` (disabled by default, hardcoded `0 2 * * *`, no staggering/retry/history/alerts),
  - A single-latest-job `manualBackup.controller.ts` + simplified `SuperAdminBackup.tsx`, and
  - Older `FORMAT_VERSION = 1` CLI `scripts/backup.ts`, `scripts/restore.ts`, and `scripts/restoreDrill.ts` lacking index capture/restoration, checksum verification, and decryption.

**Conclusion:** All **69** discovered source backup/DR functionalities can be migrated into `storra-hub-updated` with **100% functional parity**, while preserving target's architectural improvements (extensions, feature matrix, `ENV_FILE`, port-scoped cookies, React Query, fleet/Docker/cPanel packaging). Existing source-generated v2 backups (both unencrypted `.ndjson.gz` and encrypted `.ndjson.gz.enc`) will be 100% restorable in the target implementation.

---

## 2. Workspace and Repository Identification

### 2.1 Repository Paths, Git Boundaries & Entry Points

| Attribute | Source (`Storra`) | Target (`storra-hub-updated`) |
|---|---|---|
| **Absolute Root Path** | `c:\Unaiz Code\storra-hub-updated\Storra` | `c:\Unaiz Code\storra-hub-updated` |
| **Git Boundary** | Nested independent Git repo (`Storra/.git`) | Root Git repo (`.git`) |
| **Git Remote / Branch** | `main...origin/main` | `origin`: `https://github.com/GouthamKumar-dev/storra-hub-updated.git` (`main...origin/main`) |
| **Uncommitted / Untracked State** | Multiple modified & untracked files (AI, subscriptions, backup security hardening) | Modified `backend/package-lock.json`, `frontend/package-lock.json`; untracked `Storra/` |
| **Backend Directory** | `Storra/backend` (`package.json`: `storra-api` v2.0.0) | `backend` (`package.json`: `storra-api` v2.0.0) |
| **Backend Entry Point** | `Storra/backend/src/server.ts` → `dist/server.js` | `backend/src/server.ts` → `dist/server.js` (also wrapped by cPanel `app.js` in `packageCpanel.js`) |
| **Frontend Directory** | `Storra/frontend` (`package.json`: `blueprint-crm` 0.0.0, ESM) | `frontend` (`package.json`: `blueprint-crm` 0.0.0, ESM) |
| **Frontend Entry Point** | `Storra/frontend/src/main.tsx` → `App.tsx` → `AppRoutes.tsx` | `frontend/src/main.tsx` → `App.tsx` → `AppRoutes.tsx` |
| **Root Monorepo Config** | None (no root `package.json`) | `package.json` (`storra-monorepo`, `private: true`) with fleet/Docker/cPanel scripts |

### 2.2 Exclusion & Contamination Audit for `Storra/`

Because the reference `Storra/` folder sits directly inside `c:\Unaiz Code\storra-hub-updated\Storra`, its accidental inclusion in target workflows was audited:

| Process / Context | Currently Excluded? | Findings & Risk | Recommended Safeguard |
|---|---|---|---|
| **Git commits** | **NO** | `git status` reports `?? Storra/`. `root/.gitignore` has no `Storra/` rule; `git add .` would stage `Storra` as a gitlink. | Add `Storra/` to root `.gitignore` (post-audit, upon approval). |
| **TypeScript compilation** | **YES** | `backend/tsconfig.json` includes `src/**/*` (`rootDir: "./src"`); `frontend/tsconfig.app.json` includes `src`. `Storra/` is outside both directories. | No change needed. |
| **Frontend Vite build** | **YES** | `frontend/vite.config.ts` builds strictly inside `frontend/`. | No change needed. |
| **Dependency installation** | **YES** | `npm --prefix backend` and `npm --prefix frontend` operate strictly inside `backend/` and `frontend/`. | No change needed. |
| **Docker build context** | **PARTIAL** | `Dockerfile` and `Dockerfile.lean` only `COPY frontend/` and `COPY backend/`, so `Storra/` is not copied into the image; however, `.dockerignore` does **not** exclude `Storra/`, forcing Docker to transmit `Storra/` (including `Storra/backend/node_modules`) to the build daemon. | Add `Storra` / `Storra/` to root `.dockerignore`. |
| **cPanel packaging (`packageCpanel.js`)** | **YES** | `backend/scripts/packageCpanel.js` copies strictly `frontend/dist`, `backend/dist`, `backend/src`, and `backend/package.json`. | No change needed. |
| **GitHub Actions workflows** | **YES** | `.github/workflows/release.yml` checks out tracked files from `origin`; `Storra/` is untracked. | Keep `Storra/` untracked and gitignored. |
| **Recursive test discovery** | **YES** | `jest` / `tsx` test runs target `backend/src` or `backend/tests`. | Keep `Storra/` excluded in any root `jest.config.cjs`. |

---

## 3. Source Codebase Architecture

The source repository (`Storra/`) is an isolated single-tenant e-commerce SaaS platform:

- **Backend (`Storra/backend`):** Express 5 (`^5.2.1`) + TypeScript (`^5.7.2`, CommonJS target `ES2022`) + Mongoose (`^8.14.0`) + MongoDB Node driver (`~6.20.0`) + custom Prisma-like Mongoose bridge (`src/config/prisma.ts`).
  - **Lifecycle (`src/server.ts`):** Registers `requestId`, `/health`, `helmet`, CORS allowlist, `trust proxy`, `express.json` (preserving `rawBody`), `cookieParser`, `ensureCsrfCookie`, `sanitizeRequest`, `csrfProtection` on `/api`, `generalLimiter`, `/uploads`, Socket.IO, 23 API route groups (including `/api/super-admin`, `/api/subscriptions`, `/api/ai`), SEO routes, and SPA catch-all. Starts HTTP server on `PORT` (`5001` default), then runs `connectDB().then(...)` to initialize `initMaintenanceSchedule()`, `initBackupSchedule()`, `startHealthMonitor()`, and 15-minute subscription reconciliation cron.
  - **Platform Features Unique to Source:** SaaS Subscription engine (`Store`, `SubscriptionPlan`, `CustomerSubscription`, `SubscriptionPayment`, quota reservations, `PLATFORM_RAZORPAY_*` vs `STORE_RAZORPAY_*` credential isolation) and AI Copilot suite (`services/ai/*`, `AiUsageLog`).
- **Frontend (`Storra/frontend`):** React 19 + Vite 7 + Tailwind CSS v4 + `@tanstack/react-query` + Zustand (`cartStore`, `wishlistStore`) + React Router v7 (`lazyWithRetry`). Includes `SubscriptionProvider`, `SuperAdminBackups.tsx` at `/super-admin-dashboard/backups`, and AI drawers/modals.

---

## 4. Target Codebase Architecture

The target repository (`storra-hub-updated/`) shares the same core Express 5 + Mongoose + Prisma-bridge + React 19 + Vite 7 foundation, restructured for universal multi-store deployment and extensibility:

- **Backend (`backend`):**
  - **Universal Multi-Store Configuration (`src/config/env.ts`):** Loads explicit `ENV_FILE` (`override: true`) before fallback `.env` paths, enabling multiple isolated store instances to run from a single compiled build. Configures `MONGO_MAX_POOL_SIZE` / `MONGO_MIN_POOL_SIZE` in `src/config/database.ts`.
  - **Extension & Strategy Architecture (`src/core/`):** `extensionLoader.ts`, `hooks.ts`, `extensionEvents.ts`, `strategies/payment.strategy.ts`, `strategies/shipping.strategy.ts`, and 7 pluggable extensions (`whatsapp-business`, `b2b-tax-invoice`, `postbus-india-post`, `announcement-bar`, `pincode-cod-guard`, `gift-order-notes`, `sample-custom-alerts`).
  - **Dynamic Feature Matrix (`src/config/features.ts`, `controllers/features.controller.ts`):** `FEATURE_REGISTRY` stored in `AppSetting` with 60s in-memory cache; toggled by `SUPER_ADMIN` via `/api/super-admin/features`.
  - **Multi-Provider Payment Gateway:** Razorpay, Cashfree, and PhonePe (`paymentGatewaySettings.service.ts`).
  - **Port-Scoped Cookies & Audit Isolation (`src/utils/authCookies.ts`, `auditLog.service.ts`):** Cookies (`jwt_<port>`, `csrfToken_<port>`) prevent localhost multi-store collisions; `AuditLogSchema` adds `actorRole` so `auditLog.controller.ts` hides `SUPER_ADMIN` actions from `ADMIN`/`STAFF`.
  - **Lifecycle (`src/server.ts`):** Supports numeric `PORT` (`5000` default) **or** Unix domain sockets/named pipes for cPanel Phusion Passenger; calls `startHealthMonitor()` on `server.listen()`, and inside `connectDB().then(...)` runs `await initExtensions()`, `initMaintenanceSchedule()`, and `initBackupSchedule()`.
- **Frontend (`frontend`):** Adds `FeatureProvider`, `SlotProvider` (`core/Slot`), `ThemeLayoutProvider` (`classic`, `quick-grocery`, `b2b-wholesale`), `FeatureManagement`, `ExtensionManagement`, and `SuperAdminBackup.tsx` at `/super-admin-dashboard/database-backups`.
- **DevOps & Fleet Packaging:** `Dockerfile`, `Dockerfile.lean`, `docker-compose.yml`, `Caddyfile`, `scripts/packageCpanel.js`, `scripts/provisionStore.js`, `scripts/fleetUpgrade.js`, `scripts/checkStoresHealth.js`, `scripts/deployVps.sh`, and `.github/workflows/release.yml`.

---

## 5. Comparative Architecture Analysis

| Architecture Area | Source: `Storra` | Target: `storra-hub-updated` | Identified Difference | Migration Impact |
|---|---|---|---|---|
| **Overall project structure** | `backend/` + `frontend/` | Root `package.json` + `backend/` + `frontend/` + `cloudflare/` + Docker/Caddy | Target adds monorepo fleet CLI scripts & container orchestration | Low — keep target root structure; ignore `Storra/` |
| **Frontend architecture** | React 19 SPA, `SubscriptionProvider`, AI components | React 19 SPA, `FeatureProvider`, `SlotProvider`, `ThemeLayoutProvider` | Target uses extension slots & theme layouts; no subscriptions/AI | Low — adapt backup page into target `SuperAdminDashboard` |
| **Backend architecture** | Express 5 monolithic routes/services + AI + Subscriptions | Express 5 + `core/extensionLoader` + `config/features` + Multi-PG | Target modularized extensions & feature flags | Low — backup remains core platform module (not an extension) |
| **Application initialization** | `server.ts`: `PORT=5001`, `initBackupSchedule()` + `startHealthMonitor()` after `connectDB()` | `server.ts`: `PORT=5000` or Unix socket, `startHealthMonitor()` on listen; `initExtensions()` + `initBackupSchedule()` after `connectDB()` | Target supports Passenger Unix sockets; `gracefulShutdown` lacks `stopBackupSchedule()` | Medium — preserve target socket listen; call `stopBackupSchedule()` on shutdown |
| **Database connection** | `mongoose.connect(url)` (default pool) | `mongoose.connect(url, { maxPoolSize, minPoolSize, serverSelectionTimeoutMS: 10000 })` | Target enforces M0 Atlas pool caps | Low — keep target `connectDB()`; backup engine uses dedicated `MongoClient` (`maxPoolSize: 5`) |
| **Database models** | Adds Subscription models, `AiUsageLog`, `BackupLock`, `BackupRun` | Core models + `AuditLog.actorRole`; **no** `BackupLock` or `BackupRun` | Target uses raw native collections `manualbackupjobs` & `scheduledbackuplocks` | High — add `BackupLock` & `BackupRun` schemas to `backend/src/models/mongoose.ts` |
| **Environment configuration** | Zod `env.ts` with `staging`, secret strength checks, `validateEnv()`, 19 backup vars | Zod `env.ts` with `ENV_FILE` multi-store override, no `staging`, 11 backup vars | Target omits encryption, lock TTL, cron schedule, gzip level, max copies, local copies | High — merge source backup env vars & validation into target `env.ts` while preserving `ENV_FILE` |
| **Service organization** | `backupSchedule.service.ts`, `backup.service.ts`, `databaseBackup.service.ts`, `config/backupStorage.ts` | `scheduledBackup.service.ts`, `backupConfig.ts`, `storeBackup.cjs` | Target splits CJS backup script into `src/services/storeBackup.cjs` | High — migrate source TS services & `backupStorage.ts`; retire `scheduledBackup.service.ts` & `backupConfig.ts` |
| **Controller organization** | `backup.controller.ts` (4 handlers, R2 presigned URLs, manifests, run history) | `manualBackup.controller.ts` (3 handlers, tmpdir local download) | Completely different endpoints, response shapes, and storage model | High — replace `manualBackup.controller.ts` with `backup.controller.ts` |
| **Routing architecture** | `/api/super-admin/backups*` (4 routes) | `/api/super-admin/backup*` (3 routes) | Plural `/backups` + `/:backupId` + `/trigger` vs singular `/backup` | High — migrate `/backups*` routes (update FE client accordingly) |
| **Authentication** | `auth.middleware.ts` reads `req.cookies.jwt`, checks `tokenVersion` & user existence for all roles | `auth.middleware.ts` uses `readRequestCookies(req)` (port-scoped), checks user existence for `ADMIN`/`STAFF` | Target skips `User.exists` check for `SUPER_ADMIN` in `authMiddleware`, though `manualBackup.controller` checked `User.exists` | Low — preserve target `auth.middleware.ts`; optionally keep `User.exists` defense-in-depth |
| **Authorization** | `authMiddleware` + `superAdminMiddleware` (`role === "SUPER_ADMIN"`) | `authMiddleware` + `superAdminMiddleware` | Equivalent role gate (`401`/`403`) | None |
| **SUPER_ADMIN permissions** | Exclusive access to `/api/super-admin/backups*`; AuditLog omits `actorRole` | Exclusive access to `/api/super-admin/*`; `AuditLog` uses `actorRole` | Target hides `SUPER_ADMIN` audit logs via `actorRole` | Medium — set `actorRole: "SUPER_ADMIN"` in backup audit logs |
| **Subscription entitlements** | Subscriptions exist; backups explicitly active across all plans | No subscription module (`subscription` removed) | Source confirms backups are **never** gated by subscriptions | None |
| **Scheduler architecture** | `backupSchedule.service.ts`: `ENABLE_BACKUP_CRON=true` default, `"auto"` off-peak hash, retry 60s, `stopBackupSchedule()` | `scheduledBackup.service.ts`: `BACKUP_SCHEDULE_ENABLED=false` default, hardcoded `0 2 * * *`, no retry/stop | Target scheduler lacks auto-staggering, retry, and shutdown cleanup | High — replace `scheduledBackup.service.ts` with `backupSchedule.service.ts` |
| **Cloudflare R2 integration** | Public `config/storage.ts` + strictly isolated private `config/backupStorage.ts` (`BACKUP_R2_*`, fail-closed) | Public `config/storage.ts` (`R2_MEDIA_PREFIX`) + `backupConfig.ts` (allows shared private bucket via Worker) | Target allows shared bucket via `BACKUP_ALLOW_SHARED_PRIVATE_BUCKET` | High — restore source's strict `backupStorage.ts` isolation |
| **Logging** | Winston + `MongoLogTransport` (`systemlogs` capped) | Winston + `MongoLogTransport` (`systemlogs` capped) | Identical logging stack | None |
| **Error handling** | `AppError` + `errorHandler`; backup controller handles 400/404/409/500 | `AppError` + `errorHandler`; `manualBackup` handles 403/404/409/503 | Compatible | Low |
| **Background processing** | In-process `node-cron` + async Promises + `setImmediate` yielding | In-process `node-cron` + async Promises + `AbortSignal` timeout | Identical in-process model (no Redis/BullMQ) | None |
| **API communication** | Axios (`withCredentials: true`, CSRF header, 401 refresh lock) | Axios (`withCredentials: true`, port-scoped CSRF header, 401+CSRF retry) | Target has enhanced CSRF retry; identical `api` export | None |
| **Frontend state management** | `SuperAdminBackups.tsx` uses `useState`/`useEffect` | `SuperAdminBackup.tsx` uses `@tanstack/react-query` (`useQuery`/`useMutation`) | Target standardized on React Query | Medium — adapt `SuperAdminBackups.tsx` cleanly (can preserve React Query or source polling; React Query recommended) |
| **Deployment architecture** | Bare-metal / Passenger (`deploy.sh`) + `host-cron-backup-all.sh` | Docker + Caddy (`Dockerfile`, `Dockerfile.lean`, `docker-compose.yml`) + cPanel (`packageCpanel.js`) + VPS fleet CLI | Target has multi-target packaging; `tsconfig.json` explicitly lists `storeBackup.cjs` | Medium — remove `storeBackup.cjs` from `tsconfig.json`; preserve Docker/cPanel builds |
| **GitHub Actions** | None | `.github/workflows/daily-backup.yml`, `backend/.github/workflows/daily-backup.yml`, `.github/workflows/release.yml` | Target runs backups via GH Actions | Critical — remove both `daily-backup.yml` workflows; preserve `release.yml` |
| **Testing architecture** | Jest (`jest.config.cjs`, `ts-jest`, 24 `*.test.ts` files) | `package.json` has `jest --coverage` script but **no** `jest.config.cjs`; 3 standalone `tsx` tests in `backend/tests/` | Target lacks Jest config; backup tests use `node:assert/strict` | Medium — add `jest.config.cjs` + `test/jest.setup.ts` to run migrated Jest tests |

---

## 6. Complete Source Backup Functionality Inventory

All source backup and disaster recovery components reside in `Storra/` across **28 files**:

1. **Configuration & Storage Isolation:**
   - `Storra/backend/src/config/backupStorage.ts` — Dedicated R2 client (`getBackupStorageCredentials`, `isBackupStorageConfigured`, `getStoreBackupPrefix`, `getBackupR2Client`, `resetBackupR2Client`, `getBackupBucketName`, `verifyR2ObjectUpload`, `generatePresignedDownloadUrl`).
   - `Storra/backend/src/config/env.ts` — Zod validation for 19 backup environment variables + `BACKUP_ENCRYPTION_KEY` strength refinement + `validateEnv()`.
   - `Storra/backend/src/config/mailer.ts` — `healthAlertEmailPayload()` for MSG91 failure alert emails.
   - `Storra/backend/src/utils/dbTools.ts` — `dbNameFromUri()` and `withDbName()`.
2. **Database Models:**
   - `Storra/backend/src/models/mongoose.ts` — `BackupLock` (`IBackupLock`), `BackupRun` (`IBackupRun`, `BackupRunTrigger`, `BackupRunStatus`), `AuditLog`, `Notification`, `User`.
3. **Core Services & Scheduler:**
   - `Storra/backend/src/services/databaseBackup.service.ts` — Streaming export/restore engine, AES-256-GCM encryption/decryption, SHA-256 hashing, R2 multipart upload, remote/local retention pruning.
   - `Storra/backend/src/services/backup.service.ts` — `BackupService` orchestrator (distributed `BackupLock` lease + heartbeat, `BackupRun` lifecycle, R2+local listing, manifest inspection, presigned download URLs, `AuditLog`, failure notifications).
   - `Storra/backend/src/services/backupSchedule.service.ts` — `node-cron` scheduler with deterministic `"auto"` staggering, timezone, single 60s retry, and graceful stop.
4. **API, Monitoring & Server Integration:**
   - `Storra/backend/src/controllers/backup.controller.ts` — `getBackups`, `getBackupDetails`, `getBackupDownloadUrl`, `triggerManualBackup`.
   - `Storra/backend/src/routes/superAdmin.routes.ts` — 4 routes guarded by `authMiddleware` + `superAdminMiddleware`.
   - `Storra/backend/src/monitoring/healthMonitor.ts` — Monitors `BackupRun` failures and missed backup age > 28h.
   - `Storra/backend/src/utils/notificationRecipients.ts` — `getSuperAdminRecipients()`.
   - `Storra/backend/src/server.ts` — Calls `initBackupSchedule()` post-DB connect and `stopBackupSchedule()` in `gracefulShutdown`.
5. **CLI Scripts & Runbooks:**
   - `Storra/backend/scripts/backup.ts`, `Storra/backend/scripts/backupAndUpload.ts`, `Storra/backend/scripts/database/uploadToR2.ts`, `Storra/backend/scripts/restore.ts`, `Storra/backend/scripts/restoreDrill.ts`, `Storra/backend/scripts/host-cron-backup-all.sh`, `Storra/backend/scripts/_dbTools.ts`, `Storra/backend/docs/DISASTER_RECOVERY.md`, `Storra/backend/.env.example`, `Storra/backend/package.json`.
6. **Tests:**
   - `Storra/backend/src/controllers/backup.controller.test.ts`
   - `Storra/backend/src/services/backupSecurityAndScalability.test.ts`
7. **Frontend:**
   - `Storra/frontend/src/dashboard/SuperAdminBackups.tsx`
   - `Storra/frontend/src/dashboard/SuperAdminDashboard.tsx`
   - `Storra/frontend/src/AppRoutes.tsx`

### Existing Source Backup Architecture (`Storra`)

```mermaid
flowchart TB
    subgraph SourceBE["Storra Backend (Express 5 + Node 22)"]
        S_SRV["server.ts (connectDB -> initBackupSchedule; shutdown -> stopBackupSchedule)"]
        S_SCH["backupSchedule.service.ts (ENABLE_BACKUP_CRON=true, auto 00:00-05:59, 60s retry)"]
        S_API["superAdmin.routes.ts (/api/super-admin/backups*) -> backup.controller.ts"]
        S_SVC["backup.service.ts (BackupService: BackupLock + heartbeat, BackupRun, AuditLog, alerts)"]
        S_ENG["databaseBackup.service.ts (v2 EJSON, indexes, gzip, SHA-256, AES-256-GCM, R2 multipart)"]
        S_STO["config/backupStorage.ts (strict BACKUP_R2_* isolation, HeadObject, 15m presigned URL)"]
        S_HM["monitoring/healthMonitor.ts (5m poll: FAILED & >28h missed alerts)"]
        S_CLI["CLI: backup.ts, backupAndUpload.ts, uploadToR2.ts, restore.ts, restoreDrill.ts, host-cron-backup-all.sh"]

        S_SRV --> S_SCH
        S_SCH --> S_SVC
        S_API --> S_SVC
        S_CLI --> S_SVC
        S_SVC --> S_ENG
        S_ENG --> S_STO
        S_HM --> S_SVC
    end

    subgraph SourceStore["Isolated Store DB & Storage"]
        S_DB[("Store MongoDB (BackupLock, BackupRun, AuditLog, Notifications)")]
        S_R2[("Private R2 Bucket (backups/<storePrefix>/*.ndjson.gz(.enc) + .meta.json)")]
    end

    subgraph SourceFE["Storra Frontend"]
        S_UI["SuperAdminBackups.tsx (/super-admin-dashboard/backups)"] --> S_API
    end

    S_SVC --> S_DB
    S_ENG --> S_R2
    S_STO --> S_R2
```

---

## 7. Source Scheduler Execution Flow

In `Storra/backend/src/server.ts` (lines 275–280), `connectDB().then(...)` invokes `initBackupSchedule()` after MongoDB connects, and `gracefulShutdown` (line 318) invokes `stopBackupSchedule()`.

1. **Enablement Check (`backupSchedule.service.ts:66-70`):** Evaluates `env.ENABLE_BACKUP_CRON !== "false"`. Enabled by default (`"true"`). When `"false"` (e.g., when delegating to `host-cron-backup-all.sh`), logs info and exits without registering a cron task.
2. **Schedule Resolution (`resolveBackupCronExpression`, lines 23–39):**
   - If `BACKUP_CRON_SCHEDULE` is not `"auto"` (case-insensitive) and non-empty, uses the literal 5-field cron expression.
   - If `"auto"` (default), computes `seed = env.BACKUP_STORE_PREFIX.trim() || dbNameFromUri(process.env.MONGO_URL ?? env.MONGO_URL ?? "storra")`, hashes via SHA-256, reads `hash.readUInt16BE(0) % 360`, and maps into `minute hour * * *` across `00:00–05:59` so co-hosted stores stagger automatically.
3. **Validation & Registration (lines 73–95):** Reads `env.BACKUP_TIMEZONE` (default `"Asia/Kolkata"`). Validates expression with `cron.validate()`. Stops any existing `scheduledTask` before calling `cron.schedule(scheduleExpression, ..., { timezone })`.
4. **Execution & Retry (`runScheduledBackupAttempt`, lines 41–63):**
   - Checks `await BackupService.isRunningAsync()`; skips cleanly if locked.
   - Calls `BackupService.triggerBackup("server_cron", "127.0.0.1", "server_cron")`.
   - On failure with `attempt === 1`, schedules a single automatic retry in `60_000` ms (`retryTimer.unref()`).
5. **Shutdown (`stopBackupSchedule`, lines 98–108):** Clears `retryTimer` and calls `scheduledTask.stop()`.

```mermaid
sequenceDiagram
    autonumber
    participant Boot as "server.ts (connectDB)"
    participant Sched as "backupSchedule.service.ts"
    participant BkpSvc as "BackupService"
    participant Lock as "MongoDB BackupLock"
    participant Engine as "databaseBackup.service.ts"
    participant R2 as "Cloudflare R2 (Private)"

    Boot->>Sched: "initBackupSchedule()"
    alt "ENABLE_BACKUP_CRON === 'false'"
        Sched-->>Boot: "Skip registration (expect host cron)"
    else "Enabled (default)"
        Sched->>Sched: "resolveBackupCronExpression('auto' -> 00:00-05:59 slot)"
        Sched->>Sched: "cron.validate() & cron.schedule({ timezone })"
    end

    Note over Sched: "At scheduled cron tick"
    Sched->>BkpSvc: "isRunningAsync()"
    alt "Lock held"
        BkpSvc-->>Sched: "true -> skip tick"
    else "Free"
        Sched->>BkpSvc: "triggerBackup('server_cron', '127.0.0.1', 'server_cron')"
        BkpSvc->>Lock: "findOneAndUpdate (upsert lease, TTL=BACKUP_LOCK_TTL_MS)"
        BkpSvc->>BkpSvc: "Create BackupRun (RUNNING) + start 60s heartbeat"
        BkpSvc->>Engine: "runBackupDetailed()"
        Engine->>R2: "uploadBackupToR2() + HeadObject verify + pruneR2Backups()"
        BkpSvc->>BkpSvc: "Update BackupRun (COMPLETED) + AuditLog"
        BkpSvc->>Lock: "releaseDistributedLock()"
        alt "Failure on attempt 1"
            BkpSvc->>BkpSvc: "Update BackupRun (FAILED) + notifyBackupFailure()"
            Sched->>Sched: "setTimeout(retry attempt 2, 60_000ms).unref()"
        end
    end
```

---

## 8. Source Backup Engine Analysis

Implemented in `Storra/backend/src/services/databaseBackup.service.ts` (`FORMAT_VERSION = 2`):

- **Database Connection & Selection:** Connects a dedicated `MongoClient` with `{ maxPoolSize: 5, readPreference: "secondaryPreferred" }` (minimizes primary load) using `MONGO_URL` (with fallback to `DATABASE_URL`). Extracts DB name via `dbNameFromUri(dbUri)`.
- **Atomic File Handling:** Creates `BACKUP_DIR` (`./backups` relative to `backend/`). Writes to `${archivePath}.tmp`; only renames to `archivePath` after stream completion. On any failure, destroys `gzip` & `fileStream` and unlinks `.tmp`.
- **Stream Pipeline & Hashing:**
  - Unencrypted: `gzip` → `plaintextHashStream` (SHA-256) → `fileStream` (`.ndjson.gz`).
  - Encrypted: `STR1` (4B magic) + `iv` (12B random) written first and hashed into `ciphertextHash`; `gzip` → `plaintextHashStream` → `aes-256-gcm` cipher → `ciphertextHashStream` → `fileStream` (`end: false`), followed on `end` by `cipher.getAuthTag()` (16B) hashed and written via `fileStream.end(authTag)` (`.ndjson.gz.enc`).
- **Compression & Encryption:**
  - `zlib.createGzip({ level })` with `BACKUP_GZIP_LEVEL` clamped `[1, 9]` (default `5`).
  - `resolveBackupEncryptionKey()` accepts 64-hex chars, 32-byte base64 (`length >= 43`), or passphrase derived via `crypto.scryptSync(keyStr, "storra-backup-encryption-v1", 32)`.
- **Serialization & Yielding:**
  - Header line: `{"__meta__":true,"formatVersion":2,"sourceDb":...,"storePrefix":...,"encrypted":...,"createdAt":...}`.
  - Collection enumeration via `db.listCollections().toArray()`; skips `type === "view"`; captures `options` (including capped settings) and `db.collection(name).indexes()`.
  - Cursor options: `find({}, { promoteValues: false }).batchSize(500)`. Each document serialized with `BSON.EJSON.stringify(doc, { relaxed: false })`, preserving `ObjectId`, `Date`, `Int32`, `Long`, `Double`, `Decimal128`, `Binary`.
  - Yields to Node event loop via `setImmediate` every `250` documents (`YIELD_INTERVAL_DOCS`) to avoid starving HTTP requests on shared hosting.
- **Manifest Output:** Writes `${archivePath}.meta.json` with `BackupResult` (`backupId`, `sha256`, `plaintextSha256`, `encrypted`, `storePrefix`, `fileSizeBytes`, `totalDocuments`, `collectionsCount`, `collections[]`, `sourceDb`, `createdAt`, `durationMs`).
- **Known Source Limitations (Documented, Not Altered):**
  1. Not a multi-collection point-in-time snapshot (`mongodump --oplog` equivalent); documents written mid-export across collections reflect point-of-read.
  2. `scripts/backup.ts` CLI calls `runBackupDetailed()` directly without acquiring `BackupLock` (whereas `scripts/backupAndUpload.ts` uses `BackupService.triggerBackup()` with `BackupLock`).
  3. `scripts/database/uploadToR2.ts` line 28 filters `.ndjson.gz` only when `--latest` is used, missing `.ndjson.gz.enc` (whereas runtime `BackupService` uses `isBackupArchiveFilename()` which supports both).

---

## 9. Source Cloudflare R2 Integration

Implemented in `Storra/backend/src/config/backupStorage.ts` and `uploadBackupToR2()` in `databaseBackup.service.ts`:

- **Strict Credential Isolation:** Reads exclusively `BACKUP_R2_ACCOUNT_ID`, `BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY`, `BACKUP_R2_BUCKET_NAME`, `BACKUP_R2_ENDPOINT` (fallback endpoint `https://${accountId}.r2.cloudflarestorage.com`). **Never** falls back to public storefront `R2_*` variables.
- **Fail-Closed Bucket Separation:** `isBackupStorageConfigured()`, `getBackupR2Client()`, and `getBackupBucketName()` explicitly reject and throw a `Security violation` error if `BACKUP_R2_BUCKET_NAME === env.R2_BUCKET_NAME`.
- **Store-Specific Object Prefix:** `getStoreBackupPrefix(sourceDb?)` sanitizes `env.BACKUP_STORE_PREFIX || dbNameFromUri(...)` with `replace(/[^a-zA-Z0-9_-]+/g, "-")` and formats as `backups/<slug>/`.
- **Multipart Upload & Verification:** Uses `@aws-sdk/lib-storage` `Upload` (`partSize: 16 * 1024 * 1024`, `queueSize: 2`) with `Metadata` (`x-sha256`, `x-created-at`, `x-source-db`, `x-store-prefix`, `x-encrypted`). Immediately verifies upload via `HeadObjectCommand` (`verifyR2ObjectUpload`) asserting `ContentLength === fileStats.size`, then uploads `${archiveKey}.meta.json` (`PutObjectCommand`).
- **Listing & Presigned Downloads:** `BackupService.listBackups()` lists `ListObjectsV2Command({ Bucket, Prefix: storePrefix })`, enriches with `.meta.json` manifests, and merges local disk backups. `generatePresignedDownloadUrl(key, 900)` uses `@aws-sdk/s3-request-presigner` with `ResponseContentDisposition: attachment; filename="..."`.
- **Local-Only Fallback:** When `isBackupStorageConfigured()` is `false`, backups still succeed locally (keeping at least 1 local copy), `listBackups()` returns `storageLocation: "local"`, and `getDownloadUrl()` throws an explicit error explaining R2 is required for presigned downloads.

---

## 10. Source Concurrency and Locking Mechanisms

Implemented in `Storra/backend/src/services/backup.service.ts` and `BackupLock` in `mongoose.ts`:

- **Two-Layer Guard:**
  1. Fast in-process boolean `isBackupRunningLocal`.
  2. Store-wide MongoDB atomic lease in `backuplocks` (`key: "database_backup"` unique index).
- **Atomic Lease Acquisition (`acquireDistributedLock`):** Uses `BackupLock.findOneAndUpdate({ key: BACKUP_LOCK_KEY, $or: [{ lockedUntil: { $lte: now } }, { ownerId }] }, { $set: { ownerId, executionWindowId, triggerSource, lockedUntil, heartbeatAt }, $setOnInsert: { key } }, { upsert: true, new: true })`. Duplicate key `E11000` returns `false` cleanly.
- **Owner & Lease TTL:** `ownerId = ${os.hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`. `BACKUP_LOCK_TTL_MS` defaults to `1800000` (30 min), floored at `60_000` ms.
- **Heartbeat Renewal:** `setInterval(..., 60_000)` with `.unref()` updates `lockedUntil` and `heartbeatAt` while backup runs.
- **Release Guarantee:** `finally` block clears `renewalTimer`, sets `isBackupRunningLocal = false`, and runs `BackupLock.deleteOne({ key: BACKUP_LOCK_KEY, ownerId })`.
- **Overlap Prevention:** Shared across `server_cron`, `host_cron` (`backupAndUpload.ts`), and `manual_ui` (`startBackupAsync()`). Stale locks from crashed workers automatically expire after `lockedUntil`.

---

## 11. Source Backup Retention and Verification

- **Remote R2 Retention (`pruneR2Backups`):** Lists objects under `storePrefix`, filters archives via `isBackupArchiveFilename()`, sorts descending by `LastModified`, keeps the latest `Math.max(1, parseInt(env.BACKUP_MAX_COPIES || env.BACKUP_RETENTION_COUNT || "7", 10) || 7)` copies, and deletes older archives **and** their `.meta.json` manifests. Pruning occurs **only after** the new upload & `HeadObject` verification succeed, protecting valid recovery points.
- **Local Disk Retention (`pruneOldLocalBackups`):**
  - During `runBackupDetailed()`, keeps `Math.max(1, parseInt(env.BACKUP_KEEP_LOCAL_COPIES || "1", 10) || 1)` so the newly created archive is never deleted before `uploadBackupToR2()` runs (and remains on disk in local-only mode).
  - After verified R2 upload in `uploadBackupToR2()`, keeps `Math.max(0, parseInt(env.BACKUP_KEEP_LOCAL_COPIES || "0", 10) || 0)` (default `0`, deleting both local archive and `.meta.json`).
  - Cleans stale `.tmp` files older than 2 hours.
- **Unused Env Vars Note:** `BACKUP_RETENTION_DAYS`, `BACKUP_RETENTION_WEEKS`, and `BACKUP_RETENTION_MONTHS` are declared in `Storra/backend/src/config/env.ts` (lines 147–149) and `.env.example`, but are not referenced by pruning code (count-based retention is used).
- **Verification Mechanisms:**
  1. SHA-256 `Transform` digest during backup creation.
  2. R2 `HeadObject` byte-size verification post-upload.
  3. Pre-restore SHA-256 verification against `--checksum` or `.meta.json`.
  4. AES-256-GCM 16-byte authentication tag verification during decryption.
  5. Automated `restoreDrill.ts` comparing document counts **and** index counts across all collections.

---

## 12. Source Backup History and Monitoring

- **`BackupRun` Collection (`mongoose.ts:1690-1753`):** Tracks `backupId` (unique), `triggerSource` (`server_cron | host_cron | manual_ui | cli`), `triggeredBy`, `status` (`RUNNING | COMPLETED | FAILED`, indexed), `executionWindowId` (`YYYY-MM-DD` in `BACKUP_TIMEZONE`, indexed), `storePrefix`, `sourceDb`, `filename`, `sizeBytes`, `sha256`, `plaintextSha256`, `encrypted`, `r2Uploaded`, `r2Key`, `totalDocuments`, `collectionsCount`, `durationMs`, `errorMessage`, `startedAt`, `finishedAt`. Compound indexes: `{ status: 1, startedAt: -1 }` and `{ startedAt: -1 }`.
- **`AuditLog` Records:** `BackupService` logs `SUPER_ADMIN_BACKUP_TRIGGER` (details: `backupId`, `filename`, `triggerSource`, `sha256`, `encrypted`, `fileSizeBytes`, `totalDocuments`, `collectionsCount`, `r2Uploaded`, `r2Key`) and `SUPER_ADMIN_BACKUP_DOWNLOAD`.
- **Failure Alerts (`notifyBackupFailure`):** Sends in-app `Notification` (`type: "GENERAL"`) to all `SUPER_ADMIN` users via `getSuperAdminRecipients()` and sends MSG91 email (`healthAlertEmailPayload`) to `env.EMAIL_USER`.
- **Health Monitor (`healthMonitor.ts:62-93`):** Polls every 5 minutes (`CHECK_INTERVAL_MS`). When DB is connected, queries latest `BackupRun` and latest `COMPLETED` `BackupRun`:
  - Edge-triggers `"Database Backup Failed"` alert if latest run is `FAILED`.
  - Edge-triggers `"Missed Scheduled Database Backup"` alert if no `COMPLETED` run exists within `28 hours` (`MISSED_BACKUP_THRESHOLD_MS`).
  - Does **not** mark HTTP `/health` unhealthy.

---

## 13. Source Restore and Disaster Recovery Functionality

### 13.1 CLI Scripts & Package Commands Inventory

| Command / Script | File | Supported Flags / Behavior |
|---|---|---|
| `npm run backup` | `Storra/backend/scripts/backup.ts` | Calls `runBackupDetailed()` locally; prints R2 upload reminder. |
| `npm run backup:upload` | `Storra/backend/scripts/backupAndUpload.ts` | `--require-r2`, `--skip-if-completed`. Connects DB, acquires `BackupLock`, runs `BackupService.triggerBackup("host_cron", ...)`, uploads to R2, prunes. |
| `npx tsx scripts/database/uploadToR2.ts` | `Storra/backend/scripts/database/uploadToR2.ts` | `--archive=<path>`, `--latest`. Uploads local archive to R2 and runs `pruneR2Backups()`. |
| `npm run restore` | `Storra/backend/scripts/restore.ts` | `--archive=<path>` (req), `--uri=<mongo_uri>` (req), `--checksum=<sha256>`, `--encryption-key=<key>`, `--confirm-production`, `--source-db` (ignored). |
| `npm run backup:drill` | `Storra/backend/scripts/restoreDrill.ts` | Creates fresh backup, restores into 38-byte-safe `<db>_drill_<hex>` DB, compares doc & index counts per collection, drops scratch DB. |
| Host OS Cron | `Storra/backend/scripts/host-cron-backup-all.sh` | `[STORES_ROOT]`, env `MAX_CONCURRENT_STORES=1`. Uses `flock` lock and calls `backupAndUpload.ts --require-r2 --skip-if-completed`. |

### 13.2 Restoration Engine Behavior (`runRestore` in `databaseBackup.service.ts:436-605`)

1. Checks archive file existence.
2. Resolves expected SHA-256 from `opts.expectedSha256` or companion `${archivePath}.meta.json`. If `verifyChecksum !== false` and expected hash is available, computes `calculateFileSha256(archivePath)` and aborts on mismatch.
3. Compares `targetUri` against `process.env.MONGO_URL ?? process.env.DATABASE_URL`; throws unless `opts.allowProduction` (`--confirm-production`) is set.
4. Opens `buildDecryptedGunzipStream(archivePath, opts.encryptionKey)` **before** connecting to MongoDB so missing/invalid encryption key fails fast:
   - Reads first 16 bytes; if prefix matches `STR1`, validates minimum size (`4 + 12 + 16 = 32` bytes), resolves `BACKUP_ENCRYPTION_KEY` / `opts.encryptionKey`, reads 16B GCM authTag from EOF, and pipes `readStream -> decipher -> gunzip`.
   - Otherwise treats archive as unencrypted `.ndjson.gz` (full backward compatibility with unencrypted v1/v2 archives).
5. Connects `MongoClient` to `targetUri` and streams lines via `readline`:
   - `__meta__`: logs `sourceDb`, `createdAt`, `formatVersion`.
   - `__collection__`: flushes prior collection, recreates non-`_id_` indexes on prior collection, then resets new collection (`dropCollection` + `createCollection(name, options)` for capped collections; `createCollection` + `deleteMany({})` for ordinary collections).
   - Document lines: `BSON.EJSON.parse(line, { relaxed: false })`, inserted in ordered batches of `500`.
6. **Target Schema Compatibility:** Both `Storra` and `storra-hub-updated` use the same core MongoDB collection schemas (`users`, `orders`, `products`, `categories`, `systemlogs`, etc.) and `FORMAT_VERSION = 2` EJSON + collection options + index format. Therefore, **backups generated by `Storra` restore directly into `storra-hub-updated` with zero transformation required**.

```mermaid
flowchart TD
    A["CLI: npm run restore -- --archive=... --uri=..."] --> B{"Archive exists?"}
    B -- No --> ERR1["Throw Archive not found"]
    B -- Yes --> C["Resolve expectedSha256 (CLI arg or .meta.json)"]
    C --> D{"verifyChecksum && expectedHash?"}
    D -- Yes --> E["Compute SHA-256 stream"]
    E --> F{"Hash matches?"}
    F -- No --> ERR2["Abort: SHA-256 mismatch"]
    F -- Yes --> G{"targetUri === live MONGO_URL?"}
    D -- No --> G
    G -- Yes & no confirm --> ERR3["Abort: Production protection"]
    G -- Allowed --> H{"Header starts with STR1?"}
    H -- Yes --> I["Validate key + read IV & 16B GCM tag -> decipher -> gunzip"]
    H -- No --> J["Plain gunzip stream"]
    I --> K["Connect MongoClient & read NDJSON lines"]
    J --> K
    K --> L["__collection__: drop+create capped OR create+deleteMany"]
    L --> M["Batch 500 BSON.EJSON.parse -> insertMany(ordered:true)"]
    M --> N["Recreate non-_id_ indexes (createIndex)"]
    N --> O["Close MongoClient & report totals"]
```

---

## 14. Source Super Admin Frontend Functionality

Implemented in `Storra/frontend/src/dashboard/SuperAdminBackups.tsx` (573 lines), mounted in `AppRoutes.tsx` at `/super-admin-dashboard/backups` inside `<ProtectedRoute requiredRoles={["SUPER_ADMIN"]}>`, and linked in `SuperAdminDashboard.tsx` sidebar (`name: "Database Backups"`, `ShieldCheckIcon`).

**Capabilities & UX:**
- **Header Controls:** `Refresh` button (with spin state) and `Create Backup Now` button (`POST /super-admin/backups/trigger`, disabled while `triggering || isRunning`, 30s timeout).
- **Live Polling:** Automatically polls `GET /super-admin/backups` quietly every **4 seconds** while `isRunning || triggering` is true; stops polling when idle.
- **Security Notice Banner:** Explains PII confidentiality, 15-minute presigned URLs, and AuditLog recording.
- **4 KPI Cards:**
  1. *Storage Engine:* `Cloudflare R2` (`Private Bucket (Isolated)`) vs `Local Disk Only` (`Warning: No Offsite Backup`).
  2. *Retention Mode:* `Last N Snapshots` + `AES-256-GCM encrypted in R2` vs `Gzip compressed archive`.
  3. *Latest Snapshot:* Relative time (`just now`, `Xm ago`, `Xh ago`, `Xd ago`) + formatted byte size.
  4. *Engine Status:* `In Progress` (`Lock Active` pulsing badge) vs `Ready / Idle` (`Operational` badge).
- **Failure Alert Banner:** Renders `recentRuns[0]` error banner when `recentRuns[0]?.status === "FAILED"`.
- **Archive History Table:** Columns for Snapshot Name (with `totalDocuments` & `collectionsCount`), Created (relative + locale string), Size (`B/KB/MB/GB`), Storage Location badge (`Cloudflare R2` vs `Local Disk`), SHA-256 Checksum (truncated clickable pill + copy icon with `Check` confirmation & toast), and Actions (`Manifest` modal button + `Download` button shown for `storageLocation === "r2"`). Note: no client/server pagination is implemented in source; lists all returned snapshots.
- **Manifest Details Modal:** Displays filename, `sourceDb`, `formatVersion`, `totalDocuments`, `fileSizeBytes`, full SHA-256 digest, and scrollable table of `collections[]` (`name`, `documentCount`, `indexCount`).
- **Dark/Light Theme:** Full Tailwind `dark:` utility class support.

---

## 15. Existing Target Backup Implementation

Audit of `storra-hub-updated/` reveals the following coworker-implemented backup components and their classifications:

| Target Component | Path | Classification | Assessment |
|---|---|---|---|
| **Root GH Workflow** | `.github/workflows/daily-backup.yml` | **Requires Removal** | Executes `backupAllStores.js` via GitHub Actions cron (`0 2 * * *` UTC). Directly conflicts with backend scheduler requirement. |
| **Backend GH Workflow** | `backend/.github/workflows/daily-backup.yml` | **Requires Removal** | Matrix GitHub Actions workflow running `storeBackup.cjs` at `30 20 * * *` UTC. Directly conflicts with backend scheduler requirement. |
| **Release GH Workflow** | `.github/workflows/release.yml` | **Unrelated (Must Remain Untouched)** | Builds/typechecks, packages cPanel zip, publishes Docker image to GHCR. |
| **CJS Backup Engine** | `backend/src/services/storeBackup.cjs` | **Requires Removal / Replacement** *(See §35)* | Lacks encryption, SHA-256, `.meta.json`, multipart upload, `HeadObject` verify, and remote R2 pruning. Referenced by `tsconfig.json` `files` and `backupStore.js`. |
| **R2 Config Validator** | `backend/src/services/backupConfig.ts` | **Requires Removal / Replacement** | Allows shared bucket (`BACKUP_ALLOW_SHARED_PRIVATE_BUCKET`) and requires `BACKUP_STORE_ID` + strict `BACKUP_R2_ENDPOINT`. Incompatible with source `backupStorage.ts` fail-closed isolation. |
| **Target Cron Service** | `backend/src/services/scheduledBackup.service.ts` | **Requires Replacement** | Disabled by default, hardcoded `0 2 * * *`, no auto-stagger, no retry, no `BackupRun`, no alerts, no `stopBackupSchedule()`. |
| **Manual Controller** | `backend/src/controllers/manualBackup.controller.ts` | **Requires Replacement** | Uses `manualbackupjobs` collection, writes to `os.tmpdir()`, streams local files instead of R2 presigned URLs, no backup history/manifests. |
| **Super Admin Backup UI** | `frontend/src/dashboard/SuperAdminBackup.tsx` | **Requires Replacement (Adapt React Query)** | Only shows single latest manual job + schedule summary; lacks archive list, SHA-256 copy, manifest modal, R2 presigned download, KPI cards, failure banner. Uses `@tanstack/react-query` cleanly. |
| **Super Admin Routes** | `backend/src/routes/superAdmin.routes.ts` | **Reusable with Adaptation** | Replace `/backup*` routes with source `/backups*` routes; preserve `/features*` routes! |
| **Old v1 Backup/Restore Scripts** | `backend/scripts/backup.ts`, `restore.ts`, `restoreDrill.ts` | **Requires Replacement** | Format v1 (`backup.ts`), no index capture/restore, no SHA-256 check, no encryption. |
| **Fleet CLI Wrappers** | `backend/scripts/backupStore.js`, `backupAllStores.js`, `restoreStore.js` | **Conflicting / Requires Decision** *(See §35)* | `fleetUpgrade.js --pre-backup` calls `backupStore.js`. If kept, `backupStore.js`/`restoreStore.js` must be updated to use `databaseBackup.service.ts` (or `fleetUpgrade.js` updated to `backupAndUpload.ts`). |
| **Target Backup Tests** | `backend/tests/backup-r2.test.ts`, `manual-backup.test.ts` | **Requires Replacement** | Test `storeBackup.cjs` and `manualBackup.controller.ts` which are being replaced. |
| **Media R2 Storage** | `backend/src/config/storage.ts`, `tests/r2-storage.test.ts` | **Unrelated (Must Remain Untouched)** | Storefront media storage; strictly out of scope. |
| **Target `env.ts` `ENV_FILE`** | `backend/src/config/env.ts` (lines 12–17) | **Reusable with Adaptation** | Superior multi-store `ENV_FILE` loading pattern; retain while merging source backup env schema. |

### Target Existing Backup Architecture (Current State)

```mermaid
flowchart TB
    subgraph GHA["GitHub Actions (To Be Removed)"]
        WF1[".github/workflows/daily-backup.yml (cron 0 2 * * *)"]
        WF2["backend/.github/workflows/daily-backup.yml (cron 30 20 * * *)"]
        WF1 --> BAS["scripts/backupAllStores.js"]
        WF2 --> SB1["scripts/backupStore.js"]
    end

    subgraph TargetBE["storra-hub-updated Backend"]
        SC["scheduledBackup.service.ts (0 2 * * *, opt-in)"] --> CJS["storeBackup.cjs (no enc, no sha256, no R2 prune)"]
        MC["manualBackup.controller.ts (/backup, /backup/download)"] --> CJS
        MC --> TMP["os.tmpdir() single archive"]
        SC --> LOCK["scheduledbackuplocks / manualbackupjobs"]
        CJS --> R2["Cloudflare R2 (PutObject only, shared bucket allowed)"]
    end

    subgraph TargetFE["storra-hub-updated Frontend"]
        UI["SuperAdminBackup.tsx (/database-backups)"] --> MC
    end
```

---

## 16. Target GitHub Actions Backup Logic Audit

Inspection of `.github/workflows/` and `backend/.github/workflows/` identified **three** workflow files:

1. **`.github/workflows/daily-backup.yml` (Root — 61 lines):**
   - Triggers: `schedule` (`0 2 * * *` UTC) and `workflow_dispatch` (`stores`, `upload_r2`).
   - Action: Checks out repo, installs `mongodb` & `@aws-sdk/client-s3`, executes `node backend/scripts/backupAllStores.js $FLAG_STORES --upload-r2`, uploads `backups/*.json` and `backups/*.ndjson.gz` as 14-day GitHub Artifacts.
   - Secrets used: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` (**security issue:** reuses public media `R2_*` secret names!).
2. **`backend/.github/workflows/daily-backup.yml` (Nested — 96 lines):**
   - Triggers: `schedule` (`30 20 * * *` UTC = 02:00 IST) and `workflow_dispatch`.
   - Permissions: `contents: read`; Concurrency: `daily-database-backups`.
   - Matrix: `freshmart-organics` (`BACKUP_MONGO_FRESHMART`), `luxecraft-wholesale` (`BACKUP_MONGO_LUXECRAFT`).
   - Action: Runs `npm ci --omit=dev` (inside `backend/` if run there, though workflow doesn't `cd backend`), executes inline Node invoking `./scripts/backupStore.js` with `uploadR2: true`.
   - Secrets/Vars used: `BACKUP_MONGO_FRESHMART`, `BACKUP_MONGO_LUXECRAFT`, `BACKUP_R2_ACCOUNT_ID`, `BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY`, `BACKUP_R2_BUCKET_NAME`, `BACKUP_RUNNER_LABEL`.
3. **`.github/workflows/release.yml` (Root — 120 lines):**
   - Triggers: `push` tags `v*`, `workflow_dispatch`.
   - Jobs: `build-typecheck-and-package` (backend/frontend `tsc`, Vite build, `packageCpanel.js`, GitHub Release upload) and `publish-docker-image` (GHCR multi-stage Docker build).
   - **Contains ZERO database backup logic.**

---

## 17. GitHub Actions Backup Removal Plan

### 17.1 Exact Removals & Preservations

- **Remove Completely:**
  1. `.github/workflows/daily-backup.yml`
  2. `backend/.github/workflows/daily-backup.yml`
- **Preserve Untouched:**
  1. `.github/workflows/release.yml` (all build, typecheck, cPanel packaging, and GHCR Docker publishing jobs).
  2. Shared runtime dependencies (`mongodb`, `@aws-sdk/client-s3`) — still required by backend & backup engine.
- **Manual Post-Implementation Repository Cleanup (Do NOT Execute Automatically):**
  - After backend scheduler is verified in production, the repository owner should manually review/revoke obsolete GitHub Actions secrets/variables (`BACKUP_MONGO_FRESHMART`, `BACKUP_MONGO_LUXECRAFT`, `BACKUP_RUNNER_LABEL`, and GitHub-only `BACKUP_R2_*` / `R2_*` secrets if no longer needed by CI) in GitHub Repository Settings → Secrets and variables → Actions.
  - Review and delete any historical `storra-backup-reports-*` GitHub Actions workflow artifacts containing unencrypted database dumps if no longer required.

### 17.2 Safe Cutover Sequence (Zero Duplicate Backups, Zero Coverage Gap)

```mermaid
sequenceDiagram
    autonumber
    participant Ops as "Operator / DevOps"
    participant StoreEnv as "Store .env Configs"
    participant BE as "Target Backend Scheduler"
    participant GHA as "GitHub Actions (daily-backup.yml)"
    participant R2 as "Private R2 Backup Bucket"

    Ops->>StoreEnv: "1. Configure BACKUP_R2_*, BACKUP_ENCRYPTION_KEY, ENABLE_BACKUP_CRON=true"
    Ops->>BE: "2. Deploy migrated backend & frontend (while GHA still exists on old commit or disabled)"
    Ops->>BE: "3. Verify startup logs: 'Server-side backup cron initialized' & trigger manual test backup"
    BE->>R2: "4. Verify encrypted archive + .meta.json uploaded & HeadObject verified"
    Ops->>GHA: "5. Merge/push removal of both daily-backup.yml files (or disable workflow first in GH UI)"
    Ops->>R2: "6. Confirm next scheduled backend cron run completes & BackupRun records COMPLETED"
    Ops->>GHA: "7. Manually clean up obsolete GitHub backup secrets & old artifacts"
```

---

## 18. Complete Functional Parity and Traceability Matrix

| ID | Area | Source File & Function / Lines | Existing Behavior | Inputs | Outputs | Validation / Failure Behavior | Target Equivalent | Proposed Target Path | Action | Expected Parity | Test Requirement | Risk |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `BKP-SCH-001` | Scheduler | `Storra/backend/src/server.ts` (`connectDB().then`, L275-280) | Initializes backup cron only after MongoDB connects | `connectDB()` resolution | Registered cron job | Startup catch exits(1) on DB failure | `backend/src/server.ts` L282-288 | `backend/src/server.ts` | Adapt | Exact | Startup integration test | High |
| `BKP-SCH-002` | Scheduler | `backupSchedule.service.ts` (`initBackupSchedule`, L65-70) | Enabled by default unless `ENABLE_BACKUP_CRON === "false"` | `env.ENABLE_BACKUP_CRON` | Logs & skips if `"false"` | String strict inequality `!== "false"` | `scheduledBackup.service.ts` L49 (`==="true"`) | `backend/src/services/backupSchedule.service.ts` | Replace | Exact (default enabled) | Unit test toggle true/false | High |
| `BKP-SCH-003` | Scheduler | `backupSchedule.service.ts` (`resolveBackupCronExpression`, L23-39) | Hashes `BACKUP_STORE_PREFIX \|\| dbName` via SHA-256 into deterministic `00:00-05:59` cron slot when `"auto"` | `BACKUP_CRON_SCHEDULE`, `BACKUP_STORE_PREFIX`, `MONGO_URL` | `minute hour * * *` | Falls back to `"storra"` seed | None (hardcoded `0 2 * * *`) | `backend/src/services/backupSchedule.service.ts` | Create | Exact | Jest slot distribution test | Medium |
| `BKP-SCH-004` | Scheduler | `backupSchedule.service.ts` (`initBackupSchedule`, L75-78) | Validates cron expression via `cron.validate()`; logs error & aborts registration if invalid | `scheduleExpression` | Cron task or error log | Does not crash server on invalid cron | None | `backend/src/services/backupSchedule.service.ts` | Create | Exact | Unit test invalid cron | Medium |
| `BKP-SCH-005` | Scheduler | `backupSchedule.service.ts` (`initBackupSchedule`, L73,90) | Passes `{ timezone }` from `env.BACKUP_TIMEZONE` (default `"Asia/Kolkata"`) | `env.BACKUP_TIMEZONE` | Timezone-aware schedule | Defaults to `"Asia/Kolkata"` | `scheduledBackup.service.ts` L51,54 | `backend/src/services/backupSchedule.service.ts` | Replace | Exact | Unit test timezone option | Low |
| `BKP-SCH-006` | Scheduler | `backupSchedule.service.ts` (`initBackupSchedule`, L80-82) | Calls `scheduledTask.stop()` if already registered before creating new task | `scheduledTask` | Single active task | Prevents duplicate triggers | None | `backend/src/services/backupSchedule.service.ts` | Create | Exact | Unit test double init | Medium |
| `BKP-SCH-007` | Scheduler | `backupSchedule.service.ts` (`runScheduledBackupAttempt`, L41-45) | Checks `BackupService.isRunningAsync()` before triggering | `BackupLock` / local flag | Skips if locked | Logs warning & returns | `scheduledBackup.service.ts` L18-26 | `backend/src/services/backupSchedule.service.ts` | Replace | Exact | Unit test lock skip | High |
| `BKP-SCH-008` | Scheduler | `backupSchedule.service.ts` (`runScheduledBackupAttempt`, L47-52) | Calls `BackupService.triggerBackup("server_cron", "127.0.0.1", "server_cron")` and logs stats | None | `BackupResult` | Catch enters retry logic | `scheduledBackup.service.ts` L32 | `backend/src/services/backupSchedule.service.ts` | Replace | Exact | Mocked execution test | High |
| `BKP-SCH-009` | Scheduler | `backupSchedule.service.ts` (`runScheduledBackupAttempt`, L53-62) | On `attempt === 1` failure, schedules single retry in `60_000` ms (`retryTimer.unref()`) | `attempt` | `setTimeout` retry | Logs error; no retry on `attempt === 2` | None | `backend/src/services/backupSchedule.service.ts` | Create | Exact | Fake-timer retry test | Medium |
| `BKP-SCH-010` | Scheduler | `backupSchedule.service.ts` (`stopBackupSchedule`, L98-108) & `server.ts` L318 | Clears `retryTimer`, stops `scheduledTask` on `SIGTERM`/`SIGINT` | Signal | Stopped cron & cleared timer | Safe when null | None (`server.ts` lacks stop call) | `backend/src/services/backupSchedule.service.ts` + `server.ts` | Create / Modify | Exact | Shutdown unit test | Medium |
| `BKP-ENG-001` | Engine | `databaseBackup.service.ts` (`runBackupDetailed`, L168-179) & `dbTools.ts` | Resolves `MONGO_URL ?? env.MONGO_URL ?? DATABASE_URL` & parses DB name | `MONGO_URL`, `DATABASE_URL` | `dbUri`, `dbName` | Throws `"MONGO_URL is not set."` | `scripts/_dbTools.ts` | `backend/src/utils/dbTools.ts` + `databaseBackup.service.ts` | Create | Exact | Unit test URI parsing | High |
| `BKP-ENG-002` | Engine | `databaseBackup.service.ts` (`getBackupDirectory`, L79-84, L173-185) | Resolves `BACKUP_DIR` relative to `backend/`, creates dir, builds `backup_<ts>.ndjson.gz(.enc)` | `env.BACKUP_DIR`, key | `archivePath`, `manifestPath` | `mkdirSync({ recursive: true })` | `storeBackup.cjs` L186-191 | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | Unit test path resolution | Medium |
| `BKP-ENG-003` | Engine | `databaseBackup.service.ts` (L184,319-332) | Streams to `.tmp` file; renames atomically; destroys streams & unlinks `.tmp` on error | `tempPath`, `archivePath` | Complete archive | Cleanup non-blocking in `catch` | `storeBackup.cjs` L221,274-277 | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | Error-path `.tmp` cleanup test | High |
| `BKP-ENG-004` | Engine | `databaseBackup.service.ts` (L189-192,334) | Connects dedicated `MongoClient` (`maxPoolSize: 5`, `readPreference: "secondaryPreferred"`), closes in `finally` | `dbUri` | `MongoClient` | `client.close()` guaranteed | `storeBackup.cjs` L219 | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | Unit/integration test | Medium |
| `BKP-ENG-005` | Engine | `databaseBackup.service.ts` (L261-271) | Writes NDJSON `__meta__` line (`formatVersion: 2`, `sourceDb`, `storePrefix`, `encrypted`, `createdAt`) | DB metadata | First NDJSON line | Stream error aborts | `storeBackup.cjs` L228-234 (no `storePrefix`/`encrypted`) | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | Archive header assertion | Medium |
| `BKP-ENG-006` | Engine | `databaseBackup.service.ts` (L273-281) | Enumerates `listCollections()`, skips `type === "view"`, preserves collection `options` (e.g. capped) | `db` | Collection headers | Views logged & skipped | `storeBackup.cjs` L236-241 | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | View/capped collection test | High |
| `BKP-ENG-007` | Engine | `databaseBackup.service.ts` (L283-297) | Captures all `indexes()` per collection; logs warning and continues if index read fails | `db.collection(name)` | `indexes` array in header | Non-fatal catch warning | `storeBackup.cjs` L245-253 (excludes `_id_`) | `backend/src/services/databaseBackup.service.ts` | Replace | Exact (keep source behavior) | Index capture test | High |
| `BKP-ENG-008` | Engine | `databaseBackup.service.ts` (L299-303) | Cursor `find({}, { promoteValues: false }).batchSize(500)` + `BSON.EJSON.stringify(doc, { relaxed: false })` | Collection docs | Canonical EJSON lines | Preserves all BSON subtypes | `storeBackup.cjs` L255-260 | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | BSON round-trip test | Critical |
| `BKP-ENG-009` | Engine | `databaseBackup.service.ts` (L31,305-307) | Yields event loop via `setImmediate` every 250 documents | `count` | Non-blocking export | Prevents HTTP starvation | None | `backend/src/services/databaseBackup.service.ts` | Create | Exact | Large collection test | Medium |
| `BKP-ENG-010` | Engine | `databaseBackup.service.ts` (L188,194) | Gzip compression level clamped `[1, 9]` from `BACKUP_GZIP_LEVEL` (default `5`) | `env.BACKUP_GZIP_LEVEL` | `zlib.createGzip` | Invalid values default to `5` | `storeBackup.cjs` L270 (fixed `6`) | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | Gzip level test | Low |
| `BKP-ENG-011` | Engine | `databaseBackup.service.ts` (L195-215,339-340) | Computes `plaintextSha256` & `ciphertextSha256` via `Transform` streams; `sha256` is ciphertext hash if encrypted | Stream chunks | Hex SHA-256 digests | Stream errors reject promise | None | `backend/src/services/databaseBackup.service.ts` | Create | Exact | Checksum verification test | Critical |
| `BKP-ENG-012` | Engine | `databaseBackup.service.ts` (`resolveBackupEncryptionKey`, L90-102,217-250) | Optional AES-256-GCM (`STR1` + 12B IV + ciphertext + 16B tag); supports 64-hex, 32B base64, scrypt passphrase | `BACKUP_ENCRYPTION_KEY` | `.ndjson.gz.enc` | Invalid/short key blocked by `env.ts` | None | `backend/src/services/databaseBackup.service.ts` | Create | Exact | Encrypt/decrypt round-trip test | Critical |
| `BKP-ENG-013` | Engine | `databaseBackup.service.ts` (L343-362) | Writes companion `.meta.json` manifest with `BackupResult` & `collections[]` | `result` | `.meta.json` file | Synchronous write after rename | None | `backend/src/services/databaseBackup.service.ts` | Create | Exact | Manifest JSON schema test | High |
| `BKP-R2-001` | R2 Storage | `backupStorage.ts` (`getBackupStorageCredentials`, L20-36) | Resolves `BACKUP_R2_*` only with zero fallback to `R2_*` | `env.BACKUP_R2_*` | Credentials + endpoint | Empty strings if unset | `backupConfig.ts` | `backend/src/config/backupStorage.ts` | Replace | Exact | Fail-closed isolation test | Critical |
| `BKP-R2-002` | R2 Storage | `backupStorage.ts` (`isBackupStorageConfigured`, `getBackupR2Client`, `getBackupBucketName`, L41-51,69-120) | Blocks if missing creds OR `BACKUP_R2_BUCKET_NAME === R2_BUCKET_NAME` | `BACKUP_R2_*`, `R2_BUCKET_NAME` | `boolean` / `S3Client` | Throws `"Security violation"` | `backupConfig.ts` L10-13 (allows shared) | `backend/src/config/backupStorage.ts` | Replace | Exact (strict isolation) | Bucket collision Jest test | Critical |
| `BKP-R2-003` | R2 Storage | `backupStorage.ts` (`getStoreBackupPrefix`, L57-67) | Sanitizes `BACKUP_STORE_PREFIX \|\| dbNameFromUri(...)` to `backups/<slug>/` | `BACKUP_STORE_PREFIX`, `MONGO_URL` | `backups/<slug>/` | Fallback slug `"storra"` | `backupConfig.ts` (`BACKUP_STORE_ID`) | `backend/src/config/backupStorage.ts` | Replace | Exact (optional `BACKUP_STORE_ID` fallback if approved) | Prefix sanitization Jest test | High |
| `BKP-R2-004` | R2 Storage | `backupStorage.ts` (L69-108) | Caches `S3Client` keyed by credential signature; exposes `resetBackupR2Client()` | Credentials | Cached `S3Client` | Throws if unconfigured | None (instantiates each upload) | `backend/src/config/backupStorage.ts` | Create | Exact | Client caching test | Low |
| `BKP-R2-005` | R2 Storage | `databaseBackup.service.ts` (`uploadBackupToR2`, L611-678) | Multipart upload (`Upload`, `partSize: 16MB`, `queueSize: 2`) with `ContentType` & `x-*` metadata | `archivePath` | `UploadResult` | Throws if file/R2 missing | `storeBackup.cjs` L149 (single `PutObjectCommand`) | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | Mocked multipart upload test | High |
| `BKP-R2-006` | R2 Storage | `backupStorage.ts` (`verifyR2ObjectUpload`, L125-139) & `databaseBackup.service.ts` L679 | `HeadObjectCommand` checks `ContentLength === fileStats.size` | `archiveKey`, `size` | Verified void | Throws on byte mismatch | None | `backend/src/config/backupStorage.ts` | Create | Exact | Size mismatch unit test | High |
| `BKP-R2-007` | R2 Storage | `databaseBackup.service.ts` (L682-694) | Uploads `.meta.json` (`PutObjectCommand`, `application/json`, `x-sha256`) | `manifestData` | Remote manifest object | Throws on S3 error | None | `backend/src/services/databaseBackup.service.ts` | Create | Exact | Mocked manifest upload test | High |
| `BKP-R2-008` | R2 Storage | `backup.service.ts` (`listBackups`, L238-353) | Lists R2 objects under `storePrefix`, enriches from R2 `.meta.json`, merges local files, sorts newest first | `storePrefix`, `BACKUP_DIR` | `BackupItem[]` | Non-blocking catch logs R2/local err | None (only latest local) | `backend/src/services/backup.service.ts` | Create | Exact | R2 + local merge test | High |
| `BKP-R2-009` | R2 Storage | `backup.service.ts` (`getBackupDetails`, `resolveArchiveFilename`, L355-417) | Resolves `.enc`/`.gz` filename, reads local `.meta.json` or falls back to R2 `.meta.json` | `backupId` | Manifest object | Throws `"Backup details manifest not found"` | None | `backend/src/services/backup.service.ts` | Create | Exact | Manifest lookup test | Medium |
| `BKP-R2-010` | R2 Storage | `backupStorage.ts` (`generatePresignedDownloadUrl`, L145-156) & `backup.service.ts` L422-481 | Generates 900s presigned `GetObjectCommand` URL with attachment filename; logs AuditLog | `backupId`, `userId`, `ip` | `{ downloadUrl, filename, sha256, encrypted, expiresInSeconds: 900 }` | Throws if R2 unconfigured | `manualBackup.controller.ts` L169 (local `res.download`) | `backend/src/config/backupStorage.ts` + `backup.service.ts` | Replace | Exact | Presigned URL & local-only error test | High |
| `BKP-LCK-001` | Locking | `backup.service.ts` (`isRunning`, `isRunningAsync`, L110-131) | Checks `isBackupRunningLocal` or `BackupLock.findOne({ key, lockedUntil: { $gt: now } })` | None | `boolean` | Falls back to local flag on query error | `manualBackup.controller` / `scheduledBackup` separate checks | `backend/src/services/backup.service.ts` | Replace | Exact | Distributed lock state test | High |
| `BKP-LCK-002` | Locking | `backup.service.ts` (`acquireDistributedLock`, L137-171) | Atomic `BackupLock.findOneAndUpdate` upsert with `BACKUP_LOCK_TTL_MS` (default 30m, min 60s) | `ownerId`, `triggerSource`, `executionWindowId` | `boolean` | `E11000` returns `false` | `scheduledBackup.service` L19 (`scheduledbackuplocks`) | `backend/src/services/backup.service.ts` | Replace | Exact | Concurrent acquisition test | Critical |
| `BKP-LCK-003` | Locking | `backup.service.ts` (`renewDistributedLock`, L173-189,567-570) | Renews `lockedUntil` & `heartbeatAt` every 60s (`unref()`) | `ownerId` | Updated lease | Logs warning on error | None | `backend/src/services/backup.service.ts` | Create | Exact | Heartbeat interval test | Medium |
| `BKP-LCK-004` | Locking | `backup.service.ts` (`releaseDistributedLock`, L191-198,653-657) | Clears heartbeat, resets `isBackupRunningLocal`, deletes `BackupLock` matching `ownerId` | `ownerId` | Lock released | Runs in `finally`; warns on delete error | `scheduledBackup.service` L44 | `backend/src/services/backup.service.ts` | Replace | Exact | Lock release on failure test | Critical |
| `BKP-LCK-005` | Locking | `backup.service.ts` (`startBackupAsync`, L486-510) | Synchronously acquires distributed lock, sets local flag, fires background `executeLockedBackup`, returns `{ runId, executionWindowId }` | `userId`, `ip`, `triggerSource` | `{ runId, executionWindowId }` | Throws `"already in progress"` | `manualBackup.controller.ts` L133-167 | `backend/src/services/backup.service.ts` | Replace | Exact | 202 async + 409 conflict test | High |
| `BKP-LCK-006` | Locking | `backup.service.ts` (`triggerBackup`, L515-535) | Acquires lock & awaits `executeLockedBackup` for cron/CLI | `userId`, `ip`, `triggerSource` | `BackupResult` | Throws on lock contention or backup error | `scheduledBackup.service.ts` | `backend/src/services/backup.service.ts` | Replace | Exact | Sync execution test | High |
| `BKP-RET-001` | Retention | `databaseBackup.service.ts` (`pruneR2Backups`, L714-758) | Keeps latest `BACKUP_MAX_COPIES \|\| BACKUP_RETENTION_COUNT \|\| 7` archives under `storePrefix`; deletes archive + `.meta.json` | `explicitPrefix` | Pruned count | Non-blocking warn per delete failure | None (documented missing in KT) | `backend/src/services/databaseBackup.service.ts` | Create | Exact | Mocked S3 pruning order test | High |
| `BKP-RET-002` | Retention | `databaseBackup.service.ts` (L371-372) | Keeps `Math.max(1, BACKUP_KEEP_LOCAL_COPIES \|\| 1)` local copies after dump | `backupDir`, `localKeep` | Local files pruned | Non-blocking warn | `storeBackup.cjs` L290 (`keep=14`) | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | Local retention test | Medium |
| `BKP-RET-003` | Retention | `databaseBackup.service.ts` (L698-699) | Trims local files + `.meta.json` to `BACKUP_KEEP_LOCAL_COPIES` (default `0`) after verified R2 upload | `archivePath` | Local cleaned up | Only runs after `verifyR2ObjectUpload` | None | `backend/src/services/databaseBackup.service.ts` | Create | Exact | Post-upload local deletion test | Medium |
| `BKP-RET-004` | Retention | `databaseBackup.service.ts` (`pruneOldLocalBackups`, L123-136) | Deletes stale `.tmp` files older than 2 hours | `dir` | Clean directory | Non-blocking catch | None | `backend/src/services/databaseBackup.service.ts` | Create | Exact | Stale `.tmp` cleanup test | Low |
| `BKP-MON-001` | Monitoring | `backup.service.ts` (L547-652) & `mongoose.ts` (`BackupRun`) | Persists `BackupRun` (`RUNNING` → `COMPLETED` with hashes/R2 key/stats or `FAILED` with `errorMessage`) | Execution metadata | `BackupRun` document | Catch warns/ignores DB write error | `manualbackupjobs` / `daily-status` | `backend/src/models/mongoose.ts` + `backup.service.ts` | Replace | Exact | Run lifecycle test | High |
| `BKP-MON-002` | Monitoring | `backup.service.ts` (`hasCompletedForWindow`, `getRecentRuns`, L203-233) | Checks `COMPLETED` run for `executionWindowId` (YYYY-MM-DD in `BACKUP_TIMEZONE`) & lists recent runs | `executionWindowId`, `limit` | `boolean` / `BackupRunSummary[]` | Returns false/`[]` if DB disconnected | None | `backend/src/services/backup.service.ts` | Create | Exact | Window & history query test | Medium |
| `BKP-MON-003` | Monitoring | `backup.service.ts` (L449-472,605-634) | Records `AuditLog` for `SUPER_ADMIN_BACKUP_TRIGGER` & `SUPER_ADMIN_BACKUP_DOWNLOAD` | `userId`, `ip`, details | `AuditLog` doc | Fallback to first `SUPER_ADMIN`; non-blocking catch | `manualBackup.controller.ts` L165 (`START_MANUAL_BACKUP`) | `backend/src/services/backup.service.ts` | Adapt | Exact + set `actorRole: "SUPER_ADMIN"` | AuditLog creation & visibility test | Medium |
| `BKP-MON-004` | Monitoring | `backup.service.ts` (`notifyBackupFailure`, L85-104) | Sends in-app `Notification` (`GENERAL`) to `getSuperAdminRecipients()` + MSG91 email to `EMAIL_USER` on failure | `triggerSource`, `reason` | Notifications + email | Catches & logs alert errors | None | `backend/src/services/backup.service.ts` | Create | Exact | Failure alert dispatch test | High |
| `BKP-MON-005` | Monitoring | `Storra/backend/src/monitoring/healthMonitor.ts` (L62-93) | Polls every 5m; edge-triggers Super Admin alert on latest `FAILED` `BackupRun` or >28h since last `COMPLETED` | `BackupRun` | Edge-triggered alert | Keeps `/health` unaffected | `backend/src/monitoring/healthMonitor.ts` (no backup checks) | `backend/src/monitoring/healthMonitor.ts` | Modify | Exact | Missed & failed alert test | High |
| `BKP-API-001` | API/Auth | `Storra/backend/src/routes/superAdmin.routes.ts` (L28-33) | Protects all 4 `/api/super-admin/backups*` endpoints with `authMiddleware` + `superAdminMiddleware` | `req.cookies.jwt`, `req.user` | Next or 401/403 | Non-SUPER_ADMIN gets 403 | `backend/src/routes/superAdmin.routes.ts` L23-25 | `backend/src/routes/superAdmin.routes.ts` | Adapt | Exact (preserve target `/features*` routes) | RBAC 401/403 integration test | Critical |
| `BKP-API-002` | API/Auth | `backup.controller.ts` (`getBackups`, L18-44) | `GET /api/super-admin/backups`: returns `backups`, `recentRuns`, `r2Configured`, `encryptedEnabled`, `storePrefix`, `retentionMaxCopies`, `isRunning` | None | `200 JSON` | `500` on unexpected error | `manualBackup.controller.ts` (`getManualBackup`) | `backend/src/controllers/backup.controller.ts` | Replace | Exact | Jest controller test | High |
| `BKP-API-003` | API/Auth | `backup.controller.ts` (`getBackupDetails`, L46-67) | `GET /api/super-admin/backups/:backupId`: returns manifest `details` | `req.params.backupId` | `200 { success, details }` | `400` if empty; `404` if missing | None | `backend/src/controllers/backup.controller.ts` | Create | Exact | Jest controller test | Medium |
| `BKP-API-004` | API/Auth | `backup.controller.ts` (`getBackupDownloadUrl`, L69-93) | `GET /api/super-admin/backups/:backupId/download`: returns presigned URL payload | `backupId`, `userId`, `ip` | `200 { success, downloadUrl, ... }` | `400` if empty; `500` if R2 unconfigured | `manualBackup.controller.ts` (`downloadManualBackup`) | `backend/src/controllers/backup.controller.ts` | Replace | Exact | Jest controller test | High |
| `BKP-API-005` | API/Auth | `backup.controller.ts` (`triggerManualBackup`, L95-124) | `POST /api/super-admin/backups/trigger`: starts async backup under lock | `userId`, `ip` | `202 { success, runId, executionWindowId, status: "RUNNING" }` | `409` if already running; `500` on error | `manualBackup.controller.ts` (`startManualBackup`) | `backend/src/controllers/backup.controller.ts` | Replace | Exact | Jest 202 & 409 test | High |
| `BKP-RES-001` | Restore | `databaseBackup.service.ts` (`runRestore`, L441-470) | Verifies archive SHA-256 against `expectedSha256` or `.meta.json` before DB connect | `archivePath`, `expectedSha256` | Verified stream | Throws on checksum mismatch | None | `backend/src/services/databaseBackup.service.ts` | Create | Exact | Corrupted archive test | Critical |
| `BKP-RES-002` | Restore | `databaseBackup.service.ts` (`runRestore`, L472-481) | Blocks overwrite when `targetUri === liveUri` unless `allowProduction` (`--confirm-production`) | `targetUri`, `allowProduction` | Guard pass/throw | Throws safety error | `scripts/restore.ts` L56-65 | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | Live DB protection test | Critical |
| `BKP-RES-003` | Restore | `databaseBackup.service.ts` (`buildDecryptedGunzipStream`, L382-431) | Detects `STR1` header, validates key, verifies 16B GCM tag, decrypts & gunzips; also reads plain `.ndjson.gz` | `archivePath`, `encryptionKey` | Readable NDJSON stream | Fails fast on missing/wrong key or tamper | `scripts/restore.ts` (plain gunzip only) | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | Encrypted + legacy unencrypted restore test | Critical |
| `BKP-RES-004` | Restore | `databaseBackup.service.ts` (`resetCollection`, L539-557) | Drops & recreates capped collections with `options`; `createCollection` + `deleteMany({})` for ordinary collections | `name`, `options` | Empty ready collection | Ignores `NamespaceExists` / `NamespaceNotFound` | `scripts/restore.ts` L99-110 (no `createCollection` for ordinary) | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | Capped & new collection test | High |
| `BKP-RES-005` | Restore | `databaseBackup.service.ts` (L513-519,590-591) | Parses `BSON.EJSON.parse(line, { relaxed: false })`, inserts in batches of 500 (`ordered: true`) | NDJSON lines | Restored documents | Propagates insert/stream errors | `scripts/restore.ts` L88-94 | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | EJSON data type restore test | Critical |
| `BKP-RES-006` | Restore | `databaseBackup.service.ts` (`applyIndexes`, L521-537) | Recreates all non-`_id_` indexes (`createIndex(key, options)`) | `indexes[]` | Recreated indexes | Non-fatal warning per index error | `scripts/restore.ts` (no indexes) | `backend/src/services/databaseBackup.service.ts` | Replace | Exact | Index recreation test | High |
| `BKP-RES-007` | Restore/CLI | `scripts/backup.ts`, `backupAndUpload.ts`, `database/uploadToR2.ts`, `restore.ts`, `_dbTools.ts` | CLI wrappers for local backup, locked R2 upload pipeline (`--require-r2`, `--skip-if-completed`), manual R2 upload, and restore (`--checksum`, `--encryption-key`, `--confirm-production`) | CLI flags | Exit 0 / 1 | `process.exit(1)` on missing args or failure | `scripts/backup.ts`, `restore.ts` (v1) | `backend/scripts/*` | Create / Replace | Exact | CLI dry/isolated run tests | High |
| `BKP-RES-008` | Restore/DR | `Storra/backend/scripts/restoreDrill.ts` | Backs up DB, restores into 38-byte-safe `<db>_drill_<hex>` DB, compares **doc + index counts** across all collections, drops scratch DB | `MONGO_URL` | PASS/FAIL + cleanup | Drops scratch DB in `finally`; exits 1 on mismatch | `backend/scripts/restoreDrill.ts` (doc count only) | `backend/scripts/restoreDrill.ts` | Replace | Exact | Isolated drill execution | High |
| `BKP-RES-009` | Restore/DR | `Storra/backend/scripts/host-cron-backup-all.sh` | OS cron sweep across `STORES_ROOT` with `flock` & `MAX_CONCURRENT_STORES` calling `backupAndUpload.ts --require-r2 --skip-if-completed` | `STORES_ROOT`, `MAX_CONCURRENT_STORES` | Sequential/bounded backups | Exit 1 on any store failure | None (`backupAllStores.js` uses `storeBackup.cjs`) | `backend/scripts/host-cron-backup-all.sh` | Create | Exact | Shellcheck / dry verification | Medium |
| `BKP-UI-001` | Frontend | `AppRoutes.tsx` L87,409 & `SuperAdminDashboard.tsx` L173-176 | Lazy-loaded Super Admin route + sidebar nav link `"Database Backups"` | Authenticated `SUPER_ADMIN` | Rendered backup page | Non-SUPER_ADMIN redirected | `AppRoutes.tsx` (`/database-backups`) & `SuperAdminDashboard.tsx` | `frontend/src/AppRoutes.tsx` + `SuperAdminDashboard.tsx` | Adapt | Keep target `/database-backups` URL (+ optional `/backups` redirect) | Route & nav smoke test | Medium |
| `BKP-UI-002` | Frontend | `SuperAdminBackups.tsx` (L246-358) | Security notice banner, 4 KPI cards (Storage Engine, Retention Mode, Latest Snapshot, Engine Status), failure alert banner | `/super-admin/backups` JSON | Dashboard cards | Shows `recentRuns[0]` error banner when `FAILED` | `SuperAdminBackup.tsx` (2 basic cards) | `frontend/src/dashboard/SuperAdminBackup.tsx` (or `SuperAdminBackups.tsx`) | Replace | Exact (adapted to React Query) | UI render & state test | Medium |
| `BKP-UI-003` | Frontend | `SuperAdminBackups.tsx` (L133-159,226-243) | Refresh button, Create Backup Now (`POST /super-admin/backups/trigger`), disabled while running, 4s auto-poll while active | User click | 202 toast + auto-refresh | Toast error on 409/500 | `SuperAdminBackup.tsx` (`useMutation` + `refetchInterval`) | `frontend/src/dashboard/SuperAdminBackup.tsx` | Replace | Exact | Trigger & polling test | High |
| `BKP-UI-004` | Frontend | `SuperAdminBackups.tsx` (L360-485) | Archive history table with doc/collection counts, relative+locale timestamps, byte size, R2/Local badge, SHA-256 copy pill, loading & empty states | `backups[]` | Interactive table | Clipboard copy toast; empty state CTA | None | `frontend/src/dashboard/SuperAdminBackup.tsx` | Create | Exact | Table & clipboard test | Medium |
| `BKP-UI-005` | Frontend | `SuperAdminBackups.tsx` (L184-196,487-570) | Manifest inspection modal (`GET /super-admin/backups/:backupId`) with metadata, SHA-256, and collection/index table | `backupId` | Modal dialog | Error toast on 404 | None | `frontend/src/dashboard/SuperAdminBackup.tsx` | Create | Exact | Manifest modal test | Medium |
| `BKP-UI-006` | Frontend | `SuperAdminBackups.tsx` (L161-182,468-477) | Download button for `r2` backups (`GET /super-admin/backups/:backupId/download`), generates 15-min presigned URL & triggers browser download | `backupId` | File download + toast | Error toast if R2 unconfigured | `SuperAdminBackup.tsx` (local `/backup/download` link) | `frontend/src/dashboard/SuperAdminBackup.tsx` | Replace | Exact | Presigned download UI test | High |
| `BKP-ENV-001` | Config | `Storra/backend/src/config/env.ts` (L84-90,141-163,330-341) | Zod schema for all 19 backup env vars + `BACKUP_ENCRYPTION_KEY` format/length validation | `process.env` | Typed `env` | `process.exit(1)` on invalid key without leaking secret | `backend/src/config/env.ts` (partial, `ENV_FILE`) | `backend/src/config/env.ts` | Adapt | Exact backup validation + keep target `ENV_FILE` | `envSecurity` & `backupSecurity` Jest tests | Critical |

---

## 19. Dependency Comparison

### 19.1 Backend (`backend/package.json` vs `Storra/backend/package.json`)

| Dependency | Source (`Storra`) | Target (`storra-hub-updated`) | Backup Usage | Compatibility | Required Action |
|---|---|---|---|---|---|
| `mongodb` | `~6.20.0` | `~6.20.0` | `MongoClient`, `BSON.EJSON`, `MongoServerError` | Identical | None |
| `mongoose` | `^8.14.0` | `^8.14.0` | `BackupLock`, `BackupRun`, `AuditLog`, `Notification`, `User` | Identical | None |
| `node-cron` | `^3.0.3` | `^3.0.3` | In-process scheduled cron (`backupSchedule.service.ts`) | Identical | None |
| `@types/node-cron` | `^3.0.11` | `^3.0.11` | TypeScript types for `node-cron` | Identical | None |
| `@aws-sdk/client-s3` | `^3.1160.0` | `^3.1160.0` | `S3Client`, `ListObjectsV2Command`, `GetObjectCommand`, `PutObjectCommand`, `DeleteObjectCommand`, `HeadObjectCommand` | Identical | None |
| **`@aws-sdk/lib-storage`** | **`^3.1187.0`** | **Missing** | Streaming multipart `Upload` (`databaseBackup.service.ts`) | Compatible (Node 22, CJS) | **Add `^3.1187.0` to `backend/package.json`** |
| **`@aws-sdk/s3-request-presigner`** | **`^3.1160.0`** | **Missing** | `getSignedUrl` 15-min R2 downloads (`backupStorage.ts`) | Compatible (Node 22, CJS) | **Add `^3.1160.0` to `backend/package.json`** |
| `zod` | `^3.23.8` | `^3.23.8` | Startup environment validation (`config/env.ts`) | Identical | None |
| `dotenv` | `^16.4.7` | `^16.4.7` | `.env` / `ENV_FILE` loading | Identical | None |
| `winston` / `winston-transport` | `^3.17.0` / `^4.9.0` | `^3.17.0` / `^4.9.0` | Logging & `SystemLog` Mongo transport | Identical | None |
| `tsx` | `^4.19.2` | `^4.19.2` | CLI execution (`backup.ts`, `backupAndUpload.ts`, `restore.ts`, `restoreDrill.ts`) | Identical | None |
| `typescript` | `^5.7.2` | `^5.7.2` | `ES2022` / `commonjs` compilation | Identical | None |
| `jest` / `ts-jest` / `@types/jest` | `^29.7.0` / `^29.2.5` / `^29.5.14` | `^29.7.0` / `^29.2.5` / `^29.5.14` | Unit test execution (`npm test`) | Missing `jest.config.cjs` in target | **Create `backend/jest.config.cjs` & `backend/test/jest.setup.ts`** |

### 19.2 Frontend (`frontend/package.json` vs `Storra/frontend/package.json`)

| Dependency | Source | Target | Usage | Required Action |
|---|---|---|---|---|
| `lucide-react` | `^0.548.0` | `^0.548.0` | Icons in `SuperAdminBackups.tsx` | None |
| `react-hot-toast` | `^2.6.0` | `^2.6.0` | Action & clipboard toasts | None |
| `axios` | `^1.12.2` | `^1.12.2` | `utils/api.ts` | None |
| `@tanstack/react-query` | `^5.90.21` | `^5.90.21` | Recommended for adapted UI state/polling | None |
| `@heroicons/react` | `^2.2.0` | `^2.2.0` | Sidebar navigation icon | None |

---

## 20. Environment Configuration Comparison

### 20.1 Backup Environment Variable Matrix

| Environment Variable | Source Usage | Target Usage | Req/Opt | Source Default | Migration Action |
|---|---|---|---|---|---|
| `BACKUP_R2_ACCOUNT_ID` | R2 endpoint derivation `https://<id>.r2.cloudflarestorage.com` | **Missing** (requires full `BACKUP_R2_ENDPOINT`) | Optional* | `""` | **Add** to target `env.ts` & `.env.example` |
| `BACKUP_R2_ACCESS_KEY_ID` | Dedicated R2 backup access key | Same | Optional* | `""` | **Reuse** |
| `BACKUP_R2_SECRET_ACCESS_KEY` | Dedicated R2 backup secret key | Same | Optional* | `""` | **Reuse** |
| `BACKUP_R2_BUCKET_NAME` | Private backup bucket (must differ from `R2_BUCKET_NAME`) | Same (but target allowed sharing via Worker flag) | Optional* | `""` | **Reuse** (enforce strict isolation) |
| `BACKUP_R2_ENDPOINT` | Optional custom S3 endpoint override | Required if R2 backup enabled | Optional | `""` | **Reuse** (as optional override) |
| `BACKUP_DIR` | Local archive staging/storage dir | Same | Optional | `"./backups"` | **Reuse** |
| `BACKUP_MAX_COPIES` | Max remote R2 snapshots retained per store prefix | **Missing** | Optional | `"7"` | **Add** |
| `BACKUP_RETENTION_COUNT` | Fallback remote retention count | Local retention count (`"14"`) | Optional | `"7"` (target `"14"`) | **Adapt** default to `"7"` to match source |
| `BACKUP_KEEP_LOCAL_COPIES` | Local copies kept after verified R2 upload (`0` deletes local) | **Missing** | Optional | `"0"` | **Add** |
| `BACKUP_RETENTION_DAYS` | Declared in `env.ts` (unused in pruning code) | **Missing** | Optional | `"7"` | **Add** for schema parity (document unused) |
| `BACKUP_RETENTION_WEEKS` | Declared in `env.ts` (unused in pruning code) | **Missing** | Optional | `"1"` | **Add** for schema parity (document unused) |
| `BACKUP_RETENTION_MONTHS` | Declared in `env.ts` (unused in pruning code) | **Missing** | Optional | `"1"` | **Add** for schema parity (document unused) |
| `ENABLE_BACKUP_CRON` | Enables in-process `node-cron` (`!== "false"`) | **Missing** | Optional | `"true"` | **Add** |
| `BACKUP_CRON_SCHEDULE` | 5-field cron or `"auto"` (`00:00–05:59` staggered slot) | **Missing** | Optional | `"auto"` | **Add** |
| `BACKUP_TIMEZONE` | IANA timezone for cron & `executionWindowId` | Same | Optional | `"Asia/Kolkata"` | **Reuse** |
| `BACKUP_GZIP_LEVEL` | Gzip compression level (`1–9`) | **Missing** (hardcoded `6`) | Optional | `"5"` | **Add** |
| `BACKUP_STORE_PREFIX` | Store-specific R2 prefix override (`backups/<slug>/`) | **Missing** (uses `BACKUP_STORE_ID`) | Optional | `""` | **Add** (see §35 on `BACKUP_STORE_ID` fallback) |
| `BACKUP_ENCRYPTION_KEY` | AES-256-GCM key (64 hex, 32B base64, or passphrase ≥16 chars) | **Missing** | Optional | `""` | **Add** with `env.ts` `superRefine` validation |
| `BACKUP_LOCK_TTL_MS` | MongoDB distributed lock lease duration (ms) | **Missing** | Optional | `"1800000"` | **Add** |
| `BACKUP_SCHEDULE_ENABLED` | **Not used** | `"true" \| "false"` (default `"false"`) | Deprecated | N/A | **Deprecate / Remove** (replaced by `ENABLE_BACKUP_CRON`) |
| `BACKUP_STORE_ID` | **Not used** | Store slug in `backupConfig.ts` | Deprecated | N/A | **Deprecate / Optional Fallback** for `BACKUP_STORE_PREFIX` |
| `BACKUP_ALLOW_SHARED_PRIVATE_BUCKET` | **Not used** | Allowed sharing R2 bucket with media | Deprecated | N/A | **Remove** (conflicts with strict isolation security rule) |

*\*Required when offsite R2 backup replication is active; otherwise system runs in local-disk-only mode.*

### 20.2 Proposed Sanitized Target `.env.example` Backup Section

```env
# ── Cloudflare R2 - Dedicated Private Database Backups (Strictly Private Bucket) ─
# MUST be a separate private bucket with NO public domain or public access.
BACKUP_R2_ACCOUNT_ID=
BACKUP_R2_ACCESS_KEY_ID=
BACKUP_R2_SECRET_ACCESS_KEY=
BACKUP_R2_BUCKET_NAME=
# Optional custom S3 endpoint override (defaults to https://<BACKUP_R2_ACCOUNT_ID>.r2.cloudflarestorage.com)
BACKUP_R2_ENDPOINT=

# ── Backup / disaster recovery ─────────────────────────────────────────────────
BACKUP_DIR=./backups
# Keep at least 7 remote backup snapshots in private R2; delete local files after verified R2 upload (0)
BACKUP_MAX_COPIES=7
BACKUP_RETENTION_COUNT=7
BACKUP_KEEP_LOCAL_COPIES=0
BACKUP_RETENTION_DAYS=7
BACKUP_RETENTION_WEEKS=1
BACKUP_RETENTION_MONTHS=1
# Set ENABLE_BACKUP_CRON=false when using hosting-level OS cron (recommended for multi-store Passenger hosting)
ENABLE_BACKUP_CRON=true
# Supports any 5-field cron or "auto" (deterministic off-peak offset between 00:00 and 05:59)
BACKUP_CRON_SCHEDULE=auto
BACKUP_TIMEZONE=Asia/Kolkata
# Gzip level 1-9 (5 recommended for shared hosting CPU efficiency)
BACKUP_GZIP_LEVEL=5
# Store-specific R2 object prefix safeguard (e.g. store-a; defaults from DB name if blank)
BACKUP_STORE_PREFIX=
# AES-256-GCM encryption key (generate via: openssl rand -hex 32) — MUST keep an offline recovery copy!
BACKUP_ENCRYPTION_KEY=
BACKUP_LOCK_TTL_MS=1800000
```

---

## 21. Database Model and Schema Compatibility

### 21.1 Schema Comparison

| Model / Collection | Source (`Storra/backend/src/models/mongoose.ts`) | Target (`backend/src/models/mongoose.ts`) | Compatibility & Action |
|---|---|---|---|
| `BackupLock` (`backuplocks`) | `key` (unique), `ownerId`, `executionWindowId`, `triggerSource`, `lockedUntil`, `heartbeatAt`, timestamps | **Missing** (uses unmodeled `scheduledbackuplocks` / `manualbackupjobs`) | **Add `BackupLockSchema` & `BackupLock` model** |
| `BackupRun` (`backupruns`) | `backupId` (unique), `triggerSource` (`server_cron\|host_cron\|manual_ui\|cli`), `triggeredBy`, `status` (`RUNNING\|COMPLETED\|FAILED`, idx), `executionWindowId` (idx), `storePrefix`, `sourceDb`, `filename`, `sizeBytes`, `sha256`, `plaintextSha256`, `encrypted`, `r2Uploaded`, `r2Key`, `totalDocuments`, `collectionsCount`, `durationMs`, `errorMessage`, `startedAt`, `finishedAt`, timestamps; idx `{status:1,startedAt:-1}`, `{startedAt:-1}` | **Missing** | **Add `BackupRunSchema` & `BackupRun` model** |
| `AuditLog` (`auditlogs`) | `userId`, `action`, `entity`, `entityId`, `details`, `ipAddress`, timestamps | Same **plus** `actorRole?: 'SUPER_ADMIN'\|'ADMIN'\|'STAFF'\|'CUSTOMER'` (indexed) | **Compatible.** Adapt `BackupService` to pass `actorRole: "SUPER_ADMIN"` so target `auditLog.controller.ts` hides backup logs from `ADMIN`/`STAFF`. |
| `Notification` (`notifications`) | `message`, `type`, `recipientId`, etc. | Identical | **100% Compatible** |
| `User` (`users`) | `role` (`SUPER_ADMIN`, etc.) | Identical | **100% Compatible** |

### 21.2 Tenancy & Backup Ownership Verification

- Both codebases operate **one database per deployed store instance** (`MONGO_URL`).
- Therefore, each store's backup represents **that store's entire database**, isolated from all other stores by:
  1. Independent `MONGO_URL`,
  2. Independent `BACKUP_R2_*` credentials/buckets (or isolated `backups/<storePrefix>/` prefix),
  3. Independent `BACKUP_ENCRYPTION_KEY`, and
  4. Independent `BackupLock` and `BackupRun` collections inside that store's database.
- **No semantic tenancy conflict exists.** Unrelated target business schemas (`Product`, `Order`, `Cart`, `AppSetting`, etc.) require **zero** modifications.

---

## 22. API Contract and Authorization Comparison

| Source Endpoint | Target Equivalent | Auth & RBAC | Request / Response Compatibility | Required Change |
|---|---|---|---|---|
| `GET /api/super-admin/backups` | `GET /api/super-admin/backup` | `authMiddleware` + `superAdminMiddleware` (`SUPER_ADMIN` only; 401/403 otherwise) | **Incompatible:** Source returns `{ success, count, backups[], recentRuns[], r2Configured, encryptedEnabled, storePrefix, retentionMaxCopies, isRunning }`; Target returns single `{ status, completedAt, downloadAvailable, r2Uploaded, r2Configuration, schedule }`. | **Replace** target route & controller with `getBackups`. |
| `GET /api/super-admin/backups/:backupId` | None | `authMiddleware` + `superAdminMiddleware` | Returns `{ success: true, details: <manifest> }` (or 400/404). | **Create** route & `getBackupDetails`. |
| `GET /api/super-admin/backups/:backupId/download` | `GET /api/super-admin/backup/download` | `authMiddleware` + `superAdminMiddleware` | **Incompatible:** Source returns JSON `{ success, downloadUrl, filename, sha256, encrypted, expiresInSeconds: 900 }`; Target streams local file attachment. | **Replace** with `getBackupDownloadUrl` (presigned R2 URL + `AuditLog`). |
| `POST /api/super-admin/backups/trigger` | `POST /api/super-admin/backup` | `authMiddleware` + `superAdminMiddleware` + `csrfProtection` | **Incompatible:** Source returns `202 { success, message, runId, executionWindowId, status: "RUNNING" }` (or `409`); Target returns `202` empty body. | **Replace** with `triggerManualBackup`. |

**Authorization & Security Verification:**
- `authMiddleware` + `superAdminMiddleware` strictly blocks `ADMIN`, `STAFF`, and `CUSTOMER` (`403 Forbidden`) and unauthenticated callers (`401 Unauthorized`).
- `csrfProtection` on `/api` validates double-submit cookie `csrfToken` (port-scoped on localhost in target via `authCookies.ts` / `csrf.ts`) on `POST /api/super-admin/backups/trigger`. Target `frontend/src/utils/api.ts` already attaches `X-CSRF-Token` automatically.
- Database restoration is **never** exposed over HTTP APIs (CLI-only with `--confirm-production` safeguard).

---

## 23. Proposed Target Backup Architecture

```mermaid
flowchart TB
    subgraph TargetApp["storra-hub-updated Backend (Express 5 + Node 22)"]
        SRV["server.ts (connectDB -> initBackupSchedule; shutdown -> stopBackupSchedule)"]
        SCH["backupSchedule.service.ts (ENABLE_BACKUP_CRON=true, auto-stagger 00:00-05:59, 60s retry)"]
        API["superAdmin.routes.ts (/api/super-admin/backups*) -> backup.controller.ts"]
        SVC["backup.service.ts (BackupService: distributed lock, heartbeat, BackupRun, AuditLog, alerts)"]
        ENG["databaseBackup.service.ts (v2 EJSON, indexes, gzip, SHA-256, optional AES-256-GCM, R2 multipart)"]
        STO["config/backupStorage.ts (strict BACKUP_R2_* isolation, HeadObject verify, 15m presigned URL)"]
        HMON["monitoring/healthMonitor.ts (5m poll: FAILED & >28h missed alerts)"]
        CLI["CLI: backup.ts, backupAndUpload.ts, restore.ts, restoreDrill.ts, host-cron-backup-all.sh"]

        SRV --> SCH
        SCH --> SVC
        API --> SVC
        CLI --> SVC
        SVC --> ENG
        ENG --> STO
        HMON --> SVC
    end

    subgraph Storage["External & Database Isolation"]
        MDB[("Store MongoDB (BackupLock, BackupRun, AuditLog, Notifications)")]
        R2[("Private Cloudflare R2 Bucket (backups/<storePrefix>/*.ndjson.gz(.enc) + .meta.json)")]
    end

    subgraph TargetUI["storra-hub-updated Frontend (React 19 + React Query)"]
        FE["SuperAdminBackup.tsx (/super-admin-dashboard/database-backups)"] --> API
    end

    SVC --> MDB
    ENG --> R2
    STO --> R2
```

---

## 24. Scheduler Integration Strategy

1. **Initialization Hook (`backend/src/server.ts:282-292`):**
   - Preserve target's port/Unix-socket `server.listen(...)` and `startHealthMonitor()`.
   - Inside `connectDB().then(async () => { ... })`, after `await initExtensions()` and `initMaintenanceSchedule()`, call `initBackupSchedule()` (replacing target's `scheduledBackup.service.ts` import).
2. **Configuration & Store Identification:**
   - Target `config/env.ts` preserves `ENV_FILE` override loading, so each isolated store process loads its own `MONGO_URL`, `BACKUP_STORE_PREFIX`, `BACKUP_R2_*`, `BACKUP_ENCRYPTION_KEY`, and `ENABLE_BACKUP_CRON`.
   - `resolveBackupCronExpression()` deterministically hashes `BACKUP_STORE_PREFIX || dbNameFromUri(MONGO_URL)` into a `00:00–05:59` slot in `BACKUP_TIMEZONE` when `BACKUP_CRON_SCHEDULE=auto`.
3. **Concurrency & Multi-Worker Safety (Phusion Passenger / PM2):**
   - `BackupLock` in MongoDB ensures only **one** worker/process executes a backup per store even if Passenger spawns multiple Node workers or an admin clicks "Create Backup Now" near the scheduled cron tick.
4. **Graceful Shutdown (`backend/src/server.ts:298-314`):**
   - Update `gracefulShutdown` to call `stopBackupSchedule()` alongside `stopHealthMonitor()`, preventing open retry timers or scheduled tasks from delaying shutdown.
5. **Host OS Cron Option (`host-cron-backup-all.sh`):**
   - Preserved verbatim for multi-store shared-hosting deployments that prefer setting `ENABLE_BACKUP_CRON=false` to avoid Passenger idle process sleep.

### Automatic & Manual Execution Sequence (Proposed Target)

```mermaid
sequenceDiagram
    autonumber
    participant UI as "SuperAdminBackup.tsx"
    participant API as "backup.controller.ts"
    participant SVC as "BackupService"
    participant DB as "MongoDB (BackupLock / BackupRun / AuditLog)"
    participant ENG as "databaseBackup.service.ts"
    participant R2 as "Private R2 Bucket"

    UI->>API: "POST /api/super-admin/backups/trigger (Cookie + X-CSRF-Token)"
    API->>SVC: "isRunningAsync()"
    alt "Already running"
        SVC-->>API: "true"
        API-->>UI: "409 Conflict"
    else "Idle"
        API->>SVC: "startBackupAsync(userId, ip, 'manual_ui')"
        SVC->>DB: "acquireDistributedLock() -> BackupLock upsert"
        SVC-->>API: "{ runId, executionWindowId }"
        API-->>UI: "202 Accepted (starts 4s polling)"
        SVC->>DB: "Create BackupRun (RUNNING) + 60s heartbeat"
        SVC->>ENG: "runBackupDetailed() -> .tmp -> .ndjson.gz(.enc) + .meta.json"
        ENG->>R2: "Multipart upload + HeadObject size check + manifest PutObject"
        ENG->>R2: "pruneR2Backups(storePrefix) + prune local (keep 0)"
        SVC->>DB: "Update BackupRun (COMPLETED) + AuditLog (actorRole: SUPER_ADMIN)"
        SVC->>DB: "releaseDistributedLock()"
        UI->>API: "GET /api/super-admin/backups (4s poll)"
        API-->>UI: "200 { backups, recentRuns, isRunning: false }"
    end
```

---

## 25. Security and Store Isolation Assessment

| Security Dimension | Source Control | Target Migration Verification |
|---|---|---|
| **Public Media vs Private Backup Separation** | `backupStorage.ts` fails closed if `BACKUP_R2_BUCKET_NAME === R2_BUCKET_NAME` or `BACKUP_R2_*` missing | Must remove target `BACKUP_ALLOW_SHARED_PRIVATE_BUCKET` so public/media buckets can never host DB dumps. |
| **Per-Store Prefix Isolation** | `getStoreBackupPrefix()` forces `backups/<sanitized-slug>/` | Preserved; `listBackups()` and `pruneR2Backups()` strictly pass `Prefix: storePrefix`. |
| **Encryption at Rest** | Optional AES-256-GCM (`STR1` + 12B IV + tag); `env.ts` rejects weak keys | Preserved; `env.ts` `superRefine` rejects short/placeholder `BACKUP_ENCRYPTION_KEY`. |
| **Manifest Confidentiality** | `.meta.json` stored alongside archive inside private `BACKUP_R2_BUCKET_NAME` | Preserved; never uploaded to public CDN bucket. |
| **Presigned URL Security** | 900s (15 min) expiry, `ResponseContentDisposition: attachment`, `SUPER_ADMIN` only, logged to `AuditLog` | Preserved; eliminates target's unverified local `/tmp` file streaming. |
| **Cross-Store Backup Exposure** | Each store runs independent `.env` + DB + `BACKUP_R2_*` + `storePrefix` | Preserved; `SuperAdmin` can only list/download keys under current store's `storePrefix`. |
| **Secret Exposure in Logs** | `env.ts` never prints secret values on validation error; `databaseBackup.service.ts` logs `dbName` and path, not `MONGO_URL` credentials | Preserved; `restore.ts` / CLI never logs URI passwords. |
| **Temporary File Safety** | Atomic `.tmp` inside `BACKUP_DIR`, cleaned on error or >2h stale | Preserved (note: `fs.mkdirSync(backupDir, { recursive: true })` can optionally keep `0o700` on dir creation for shared hosting). |
| **Audit Trail Isolation** | `AuditLog` entries created for trigger/download | Enhanced for target by setting `actorRole: "SUPER_ADMIN"` so `ADMIN`/`STAFF` cannot view Super Admin backup actions. |

---

## 26. Shared Hosting and Deployment Compatibility

- **Multiple Independent Store Deployments:** Supported natively via per-store `.env` (or `ENV_FILE` in target `env.ts`), distinct `BACKUP_STORE_PREFIX`, and distinct `BACKUP_R2_*`.
- **Anti-Stampede Staggering:** `BACKUP_CRON_SCHEDULE=auto` deterministically spreads co-hosted stores across `00:00–05:59` (`360` slots).
- **Bounded Resource Usage on Shared Hosting / Low-RAM VPS:**
  - `MongoClient` pool capped at `maxPoolSize: 5` with `readPreference: "secondaryPreferred"`.
  - Cursor `batchSize(500)` + `setImmediate` yield every `250` docs prevents blocking Express event loop.
  - Streaming `zlib` + `crypto` + `Upload` (`partSize: 16 MB`, `queueSize: 2`) keeps memory bounded regardless of DB size.
  - Default `BACKUP_GZIP_LEVEL=5` balances CPU vs archive size.
- **Idle-App Suspension & Multi-Worker Passenger:**
  - If Phusion Passenger suspends idle apps overnight, `ENABLE_BACKUP_CRON=false` + `scripts/host-cron-backup-all.sh` runs backups via OS crontab (`flock`, `MAX_CONCURRENT_STORES=1`), sharing the exact same `BackupLock` & `BackupRun` models so manual UI triggers still coordinate safely.
- **Docker Container Compatibility (`Dockerfile` / `docker-compose.yml`):**
  - Container runs as non-root `node` user in `/app` (`dist/` compiled JS + `src/`). `getBackupDirectory()` resolves `./backups` relative to `/app`, which is writable by `node` (per `chown -R node:node /app` in `Dockerfile:54`), and `BACKUP_KEEP_LOCAL_COPIES=0` ensures container overlay disk does not fill up once uploaded to R2.
- **No Unnecessary Infrastructure:** Zero Redis, BullMQ, Kubernetes, or external orchestrator added.

---

## 27. File-by-File Migration Plan

| Phase | Source File | Target File | Operation | Proposed Target Behavior & Adaptation | Parity IDs | Risk | Rollback |
|---|---|---|---|---|---|---|---|
| 1 | *(audit)* | `.gitignore` | Modify | Add `Storra/` exclusion so reference repo is never committed | — | Low | Remove line |
| 1 | *(audit)* | `.dockerignore` | Modify | Add `Storra/` exclusion so Docker build context skips reference repo | — | Low | Remove line |
| 1 | `Storra/backend/package.json` | `backend/package.json` | Modify | Add `@aws-sdk/lib-storage` (`^3.1187.0`), `@aws-sdk/s3-request-presigner` (`^3.1160.0`), `"backup:upload": "tsx scripts/backupAndUpload.ts"` | `BKP-R2-005`, `BKP-R2-010`, `BKP-RES-007` | Low | Revert `package.json` & lockfile |
| 1 | `Storra/backend/jest.config.cjs`, `test/jest.setup.ts` | `backend/jest.config.cjs`, `backend/test/jest.setup.ts` | Create | Enable Jest `ts-jest` unit test execution matching source | — | Low | Delete files |
| 1 | `Storra/backend/.env.example` | `backend/.env.example` | Modify | Document all 19 backup env vars & private `BACKUP_R2_*` isolation | `BKP-ENV-001` | Low | Git revert |
| 1 | `Storra/backend/src/config/env.ts` | `backend/src/config/env.ts` | Modify | Merge 19 backup env vars + `BACKUP_ENCRYPTION_KEY` validation (`superRefine`); remove `BACKUP_SCHEDULE_ENABLED`, `BACKUP_ALLOW_SHARED_PRIVATE_BUCKET`; keep target `ENV_FILE` & payment/media vars | `BKP-ENV-001` | Critical | Restore prior `env.ts` |
| 1 | `Storra/backend/src/models/mongoose.ts` | `backend/src/models/mongoose.ts` | Modify | Add `BackupLock`, `BackupRun`, `BackupRunTrigger`, `BackupRunStatus` schemas & indexes | `BKP-LCK-002`, `BKP-MON-001` | Medium | Revert schema addition |
| 2 | `Storra/backend/src/utils/dbTools.ts` | `backend/src/utils/dbTools.ts` | Create | Shared `dbNameFromUri` & `withDbName` in `src/utils/` | `BKP-ENG-001` | Low | Delete file |
| 2 | `Storra/backend/src/config/backupStorage.ts` | `backend/src/config/backupStorage.ts` | Create | Strict `BACKUP_R2_*` client, fail-closed bucket check, `storePrefix`, `HeadObject` verify, 15m presigned URLs | `BKP-R2-001..004`, `006`, `010` | Critical | Delete file |
| 2 | — | `backend/src/services/backupConfig.ts` | Remove | Obsoleted by `config/backupStorage.ts` | `BKP-R2-001..002` | Medium | Restore from git |
| 2 | `Storra/backend/src/services/databaseBackup.service.ts` | `backend/src/services/databaseBackup.service.ts` | Create | Streaming v2 EJSON + indexes export/restore, AES-256-GCM, dual SHA-256, R2 multipart upload, remote/local pruning | `BKP-ENG-001..013`, `BKP-R2-005..007`, `BKP-RET-001..004`, `BKP-RES-001..006` | Critical | Delete file |
| 2 | — | `backend/src/services/storeBackup.cjs` | Remove | Replaced by `databaseBackup.service.ts` (update `tsconfig.json` `files` entry) | `BKP-ENG-*` | Medium | Restore from git |
| 2 | — | `backend/tsconfig.json` | Modify | Remove `"files": ["src/services/storeBackup.cjs"]` | — | Low | Revert line |
| 3 | `Storra/backend/src/services/backup.service.ts` | `backend/src/services/backup.service.ts` | Create | `BackupService`: `BackupLock` lease + heartbeat, `BackupRun` history, R2+local listing, manifests, presigned URLs, failure alerts, `AuditLog` (adapted to pass `actorRole: "SUPER_ADMIN"`) | `BKP-LCK-001..006`, `BKP-R2-008..010`, `BKP-MON-001..004` | Critical | Delete file |
| 3 | `Storra/backend/src/services/backupSchedule.service.ts` | `backend/src/services/backupSchedule.service.ts` | Create | `initBackupSchedule`, `stopBackupSchedule`, `"auto"` staggering, 60s retry | `BKP-SCH-001..010` | High | Delete file |
| 3 | — | `backend/src/services/scheduledBackup.service.ts` | Remove | Replaced by `backupSchedule.service.ts` | `BKP-SCH-*` | Medium | Restore from git |
| 3 | `Storra/backend/src/monitoring/healthMonitor.ts` | `backend/src/monitoring/healthMonitor.ts` | Modify | Add `BackupRun` failure & >28h missed backup monitoring while keeping target `startupHandle` / `checking` guards | `BKP-MON-005` | Medium | Revert `healthMonitor.ts` |
| 3 | `Storra/backend/src/server.ts` | `backend/src/server.ts` | Modify | Import `initBackupSchedule` & `stopBackupSchedule` from `backupSchedule.service`; call `stopBackupSchedule()` in `gracefulShutdown` | `BKP-SCH-001`, `BKP-SCH-010` | High | Revert `server.ts` |
| 4 | `Storra/backend/src/controllers/backup.controller.ts` | `backend/src/controllers/backup.controller.ts` | Create | 4 Super Admin handlers (`getBackups`, `getBackupDetails`, `getBackupDownloadUrl`, `triggerManualBackup`) | `BKP-API-002..005` | High | Delete file |
| 4 | — | `backend/src/controllers/manualBackup.controller.ts` | Remove | Replaced by `backup.controller.ts` | `BKP-API-*` | Medium | Restore from git |
| 4 | `Storra/backend/src/routes/superAdmin.routes.ts` | `backend/src/routes/superAdmin.routes.ts` | Modify | Replace `/backup*` routes with `/backups`, `/backups/:backupId`, `/backups/:backupId/download`, `/backups/trigger`; preserve `/features*` routes | `BKP-API-001..005` | High | Revert routes |
| 5 | `Storra/frontend/src/dashboard/SuperAdminBackups.tsx` | `frontend/src/dashboard/SuperAdminBackup.tsx` *(or `SuperAdminBackups.tsx`)* | Replace / Adapt | Migrate full UI (4 KPI cards, security/failure banners, archive table, SHA-256 copy, manifest modal, 15m presigned download, 4s active polling) using target's `@tanstack/react-query` (`useQuery`/`useMutation`) & `api` | `BKP-UI-001..006` | High | Restore prior `SuperAdminBackup.tsx` |
| 5 | `Storra/frontend/src/AppRoutes.tsx`, `SuperAdminDashboard.tsx` | `frontend/src/AppRoutes.tsx`, `SuperAdminDashboard.tsx` | Modify | Keep `/super-admin-dashboard/database-backups` (and add `<Route path="backups" element={<Navigate to="/super-admin-dashboard/database-backups" replace />} />` for route parity) | `BKP-UI-001` | Low | Revert route/nav |
| 6 | `Storra/backend/scripts/backup.ts`, `restore.ts`, `restoreDrill.ts`, `_dbTools.ts` | `backend/scripts/backup.ts`, `restore.ts`, `restoreDrill.ts`, `_dbTools.ts` | Replace / Modify | Upgrade to v2 engine (`databaseBackup.service.ts`), index verification in `restoreDrill.ts`, SHA-256 & decryption in `restore.ts` | `BKP-RES-001..008` | High | Revert scripts |
| 6 | `Storra/backend/scripts/backupAndUpload.ts`, `database/uploadToR2.ts`, `host-cron-backup-all.sh` | `backend/scripts/backupAndUpload.ts`, `database/uploadToR2.ts`, `host-cron-backup-all.sh` | Create | Migrate automated R2 upload pipeline, manual R2 uploader, and multi-store OS cron script | `BKP-RES-007`, `BKP-RES-009` | Medium | Delete files |
| 6 | `backend/scripts/backupStore.js`, `backupAllStores.js`, `restoreStore.js`, `fleetUpgrade.js` | Same | Adapt / Decision *(§35)* | Update `fleetUpgrade.js` / CLI fleet scripts so they use `databaseBackup.service.ts` / `backupAndUpload.ts` (avoiding unencrypted v1 divergence) | `BKP-RES-007` | Medium | Revert scripts |
| 6 | `Storra/backend/docs/DISASTER_RECOVERY.md` | `backend/docs/DISASTER_RECOVERY.md` | Replace | Update runbook with v2 encrypted backup/restore/drill & scheduler docs | `BKP-RES-*` | Low | Revert doc |
| 7 | — | `.github/workflows/daily-backup.yml` | Remove | Remove conflicting root GitHub Actions backup workflow | — | High | Restore from git |
| 7 | — | `backend/.github/workflows/daily-backup.yml` | Remove | Remove conflicting nested GitHub Actions backup workflow | — | High | Restore from git |
| 8 | `Storra/backend/src/controllers/backup.controller.test.ts`, `services/backupSecurityAndScalability.test.ts` | Same paths under `backend/src/` (plus remove `backend/tests/backup-r2.test.ts`, `manual-backup.test.ts`) | Create / Remove | Migrate Jest test suites covering controller, isolation, scheduling, encryption; remove obsolete `storeBackup.cjs` tests | All | Medium | Revert test files |

---

## 28. Phased Implementation Roadmap

1. **Phase 1 – Architecture & Configuration Alignment:** Update `.gitignore` & `.dockerignore`, install `@aws-sdk/lib-storage` & `@aws-sdk/s3-request-presigner`, add `jest.config.cjs`, update `env.ts` & `.env.example`, add `BackupLock` & `BackupRun` to `mongoose.ts`. *Acceptance:* `npm run typecheck` passes with zero errors.
2. **Phase 2 – Backup Infrastructure Migration:** Migrate `utils/dbTools.ts`, `config/backupStorage.ts`, `services/databaseBackup.service.ts`; remove `backupConfig.ts` & `storeBackup.cjs` (and update `tsconfig.json`). *Acceptance:* Unit tests for credential isolation, prefix sanitization, EJSON export, and AES-256-GCM encryption pass.
3. **Phase 3 – Scheduler & Execution Management:** Migrate `services/backup.service.ts` (with `actorRole: "SUPER_ADMIN"`), `services/backupSchedule.service.ts`; update `monitoring/healthMonitor.ts` & `server.ts`; remove `scheduledBackup.service.ts`. *Acceptance:* `initBackupSchedule()` and `stopBackupSchedule()` tested; lock acquisition/release/retry verified.
4. **Phase 4 – Backend API Integration:** Migrate `controllers/backup.controller.ts`; update `routes/superAdmin.routes.ts`; remove `manualBackup.controller.ts`. *Acceptance:* All 4 `/api/super-admin/backups*` routes return expected codes (200/202/400/401/403/404/409/500) in Jest + HTTP tests.
5. **Phase 5 – Frontend Integration:** Migrate `SuperAdminBackups` functionality into `frontend/src/dashboard/SuperAdminBackup.tsx` (using React Query) and update `AppRoutes.tsx` / `SuperAdminDashboard.tsx`. *Acceptance:* `npm --prefix frontend run build` and `tsc -b frontend --noEmit` pass; all UI interactions verified.
6. **Phase 6 – Restore & Disaster Recovery:** Migrate `backup.ts`, `backupAndUpload.ts`, `database/uploadToR2.ts`, `restore.ts`, `restoreDrill.ts`, `host-cron-backup-all.sh`, `DISASTER_RECOVERY.md`; align fleet scripts (`fleetUpgrade.js` / `backupStore.js`). *Acceptance:* Isolated `npm run backup:drill` passes on synthetic/test DB; source-generated v2 archive restores cleanly.
7. **Phase 7 – GitHub Actions Backup Transition:** Validate backend scheduler on staging/target stores, disable old workflow triggers, remove `.github/workflows/daily-backup.yml` and `backend/.github/workflows/daily-backup.yml`, confirm `.github/workflows/release.yml` intact.
8. **Phase 8 – Testing & Functional Parity Verification:** Run full Jest suite, `typecheck`, `lint`, frontend build, Docker build, cPanel package build, and isolated DR drill.
9. **Phase 9 – Deployment Preparation:** Publish updated `.env` checklist for deployed stores (ensuring `BACKUP_R2_*` and `BACKUP_ENCRYPTION_KEY` offline custody) and execute controlled rollout.

---

## 29. Functional Regression and Testing Strategy

- **Q1. Scheduler Testing:** Verify `ENABLE_BACKUP_CRON=true` vs `false`, deterministic `"auto"` slot hashing across distinct `BACKUP_STORE_PREFIX` values, invalid cron handling, `Asia/Kolkata` timezone passing, 60-second retry on attempt 1 failure (mocked timers), and `stopBackupSchedule()` on `SIGTERM`.
- **Q2. Backup Engine Testing:** Test empty collections, views skipped, capped collections preserved, BSON subtypes (`ObjectId`, `Date`, `Decimal128`, `Long`, `Binary`), gzip level clamping, plaintext + ciphertext SHA-256 accuracy, AES-256-GCM encryption/decryption (64-hex, base64, passphrase), `.tmp` cleanup on stream error, and `.meta.json` manifest schema.
- **Q3. R2 Storage Testing:** Verify fail-closed when only `R2_*` set, throw when `BACKUP_R2_BUCKET_NAME === R2_BUCKET_NAME`, prefix isolation (`backups/<slug>/`), mocked multipart `Upload`, `HeadObject` byte-size mismatch error, R2 manifest upload, presigned URL generation (900s), and retention pruning deleting both archive and `.meta.json`.
- **Q4. Restoration Testing:** Restore both **source-generated** v2 `.ndjson.gz` / `.ndjson.gz.enc` and **target-generated** archives into an isolated test MongoDB; verify SHA-256 mismatch rejection, wrong/missing encryption key rejection, live `MONGO_URL` block without `--confirm-production`, index count parity, and `npm run backup:drill` end-to-end pass.
- **Q5. Frontend Testing:** Verify `SUPER_ADMIN` access vs `ADMIN`/`STAFF`/`CUSTOMER` block, KPI cards, failure banner, manual trigger 202 + 4s polling + 409 conflict toast, SHA-256 copy, manifest modal, presigned R2 download, empty/loading/error states, dark mode, and responsive layout.
- **Q6. GitHub Actions Regression Testing:** Verify `.github/workflows/release.yml` succeeds (`npm run typecheck`, frontend build, `packageCpanel.js`, Docker build) and zero backup workflows remain.
- **Q7. General Regression Testing:** Verify store startup, auth (`authCookies.ts`), CSRF, `FeatureManagement`, `ExtensionManagement`, media `config/storage.ts` (`tests/r2-storage.test.ts`), orders/payments, and `AuditLog` (`ADMIN` cannot view `SUPER_ADMIN` backup audit logs).

---

## 30. Migration Acceptance Criteria

Migration is complete only when all 22 conditions are satisfied:
1. All 69 traceability matrix entries are implemented and verified.
2. Zero source backup/DR business rules are silently omitted.
3. Backend `node-cron` scheduler auto-triggers backups in target (`ENABLE_BACKUP_CRON=true`).
4. Manual backup UI trigger (`202 Accepted` / `409 Conflict`) works end-to-end.
5. Isolated private Cloudflare R2 multipart upload + `HeadObject` verification + 15m presigned download work.
6. Distributed `BackupLock` lease + 60s heartbeat prevent all overlapping runs.
7. Remote (`BACKUP_MAX_COPIES=7`) and local (`BACKUP_KEEP_LOCAL_COPIES=0`) retention policies work.
8. Dual SHA-256 digests and AES-256-GCM encryption/decryption work.
9. `BackupRun` history, `AuditLog` (`actorRole: "SUPER_ADMIN"`), failure notifications, and `healthMonitor.ts` (28h missed + failed alerts) operate accurately.
10. All CLI restore and `backup:drill` scripts work; source-generated backups restore cleanly in an isolated test DB.
11. `SuperAdminBackups` UI retains 100% of source features inside target dashboard.
12. Non-`SUPER_ADMIN` users receive `403`; zero cross-store prefix exposure occurs.
13. Both `daily-backup.yml` workflows are removed; `.github/workflows/release.yml` remains functional.
14. `Storra/` remains completely unmodified and excluded from Git/Docker.
15. All target tests, `typecheck`, `lint`, and builds pass.

---

## 31. Safe Cutover and Deployment Strategy

1. **Pre-Cutover:** Provision private `BACKUP_R2_*` credentials and generate `BACKUP_ENCRYPTION_KEY` (`openssl rand -hex 32`) per deployed store; back up `.env` and encryption keys in an offline password manager/vault.
2. **Deploy Backend & Frontend:** Roll out target build (via `release.yml` Docker image / cPanel zip / `deploy.sh`) with `ENABLE_BACKUP_CRON=true` (or `false` if using `host-cron-backup-all.sh`).
3. **Disable GitHub Backup Trigger Immediately:** Disable or remove `.github/workflows/daily-backup.yml` and `backend/.github/workflows/daily-backup.yml` in the same release window so GitHub Actions and backend cron never race on the same night.
4. **Post-Deploy Verification:** Confirm `/health` 200, check startup log for `Server-side backup cron initialized`, trigger one manual backup via Super Admin UI, verify R2 object + `.meta.json` in private bucket, and execute an isolated `npm run restore` drill on a scratch DB.

---

## 32. Rollback Strategy

- **Code Rollback:** Revert the migration commit/PR (or redeploy prior GHCR Docker image tag / cPanel zip via `fleetUpgrade.js` rollback).
- **Database Safety:** `BackupLock` and `BackupRun` collections are purely additive and ignored by all business endpoints; rolling back application code leaves existing business collections untouched.
- **Archive Compatibility:** Restoring pre-migration target `.ndjson.gz` (v1/v2 unencrypted) backups remains 100% supported by `databaseBackup.service.ts`'s `buildDecryptedGunzipStream` fallback.

---

## 33. Identified Gaps and Risks

| ID | Area | Source | Target | Identified Gap | Severity | Recommended Action |
|---|---|---|---|---|---|---|
| `GAP-01` | GitHub Actions | None | Two `daily-backup.yml` workflows | Target executes unencrypted backups via GitHub Actions (reusing `R2_*` in root workflow) | **Critical** | Remove both `daily-backup.yml` files via controlled cutover |
| `GAP-02` | Encryption & Integrity | AES-256-GCM + dual SHA-256 + `.meta.json` | None (`storeBackup.cjs`) | Target archives are unencrypted and unverified | **Critical** | Migrate `databaseBackup.service.ts` |
| `GAP-03` | R2 Security Isolation | Strict `BACKUP_R2_*` fail-closed | `BACKUP_ALLOW_SHARED_PRIVATE_BUCKET` | Target permits sharing public media bucket | **Critical** | Migrate `backupStorage.ts` strict isolation |
| `GAP-04` | Scheduler & Retry | `"auto"` stagger, default on, 60s retry, graceful stop | Hardcoded `0 2 * * *`, default off, no retry/stop | Stampede risk on shared hosting & silent failures | **High** | Migrate `backupSchedule.service.ts` & wire `stopBackupSchedule()` |
| `GAP-05` | Monitoring & History | `BackupRun` + `healthMonitor.ts` 28h missed/failed alerts | Only single `daily-status` doc, no alerts | Silent missed/failed backups in target | **High** | Migrate `BackupRun` & `healthMonitor.ts` checks |
| `GAP-06` | Restore & Drills | Captures & recreates indexes, verifies SHA-256, decrypts | `restore.ts` skips indexes, no SHA-256, no decrypt | Scratch restores lose indexes & unverified | **High** | Migrate v2 `restore.ts` & `restoreDrill.ts` |
| `GAP-07` | AWS SDK Deps & Jest | `@aws-sdk/lib-storage`, `s3-request-presigner`, `jest.config.cjs` | Missing from `backend/package.json` & root | Build/tests fail without adding packages & Jest config | **High** | Add 2 AWS packages + `jest.config.cjs` |
| `GAP-08` | AuditLog Visibility | `AuditLog.create` (no `actorRole`) | `auditLog.controller` filters `actorRole !== "SUPER_ADMIN"` | Target `ADMIN` might see Super Admin logs if `actorRole` omitted | **Medium** | Pass `actorRole: "SUPER_ADMIN"` in `BackupService` |
| `GAP-09` | Fleet CLI Scripts | `host-cron-backup-all.sh` | `backupStore.js`, `backupAllStores.js`, `restoreStore.js`, `fleetUpgrade.js` | Target fleet scripts wrap `storeBackup.cjs` | **Medium** | Align `fleetUpgrade.js` / fleet scripts (Approval #3) |
| `GAP-10` | Source Limitations | `scripts/backup.ts` bypasses `BackupLock`; `uploadToR2.ts --latest` ignores `.enc`; `BACKUP_RETENTION_DAYS/WEEKS/MONTHS` unused; `listBackups` unpaginated >1000 objects; crashed `BackupRun` stays `RUNNING` | N/A | Minor pre-existing source limitations | **Low / Info** | Preserve parity; document for optional future hardening |

---

## 34. Completeness Verification Report

A second independent pass across `Storra/` (every `cron`, `backup`, `restore`, `R2`, `superAdmin`, `healthMonitor`, `package.json`, `.env.example`, and frontend route reference) reconciled all items against Section 18:

| Coverage Metric | Count |
|---|---:|
| Source backup-related files discovered (`Storra/`) | **28** |
| Source backup-related functions/methods discovered | **39** |
| Source API endpoints discovered | **4** |
| Source backup-specific environment variables discovered | **19** |
| Source database models discovered (2 dedicated + 3 supporting) | **5** |
| Source frontend components discovered (1 page + 2 routing/nav integrations) | **3** |
| Source backup/restore CLI commands discovered | **6** |
| Individual functionality IDs identified | **69** |
| Functionality IDs mapped to target | **69** |
| Functionality IDs requiring architectural adaptation / approval | **11** |
| Unresolved / unmapped functionality IDs | **0** |

*Counts are exact and derived directly from source inspection in this audit session.*

---

## 35. Architectural Decisions Requiring Approval

1. **API & Frontend Route Naming Alignment:**
   - *Options:* (A) Adopt source API paths (`/api/super-admin/backups*`) and keep target frontend route `/super-admin-dashboard/database-backups` with a redirect from `/super-admin-dashboard/backups` *(Recommended)*; or (B) keep `/api/super-admin/backup*`.
2. **Strict R2 Bucket Isolation vs Target `BACKUP_ALLOW_SHARED_PRIVATE_BUCKET`:**
   - *Options:* (A) Enforce source's fail-closed isolation (`BACKUP_R2_BUCKET_NAME !== R2_BUCKET_NAME`) and remove `BACKUP_ALLOW_SHARED_PRIVATE_BUCKET` *(Recommended — matches strict security requirement)*; or (B) retain `BACKUP_ALLOW_SHARED_PRIVATE_BUCKET` opt-in.
3. **Target Fleet CLI Scripts (`backupStore.js`, `backupAllStores.js`, `restoreStore.js`, `fleetUpgrade.js --pre-backup`):**
   - *Options:* (A) Remove `storeBackup.cjs` and update `backupStore.js`/`restoreStore.js`/`fleetUpgrade.js` to invoke `databaseBackup.service.ts` / `backupAndUpload.ts` so encrypted v2 backups are universal across fleet & server *(Recommended)*; or (B) keep `storeBackup.cjs` strictly for offline `backupAllStores.js` CLI usage only.
4. **Frontend Implementation Pattern (`SuperAdminBackups`):**
   - *Options:* (A) Adapt `SuperAdminBackups.tsx` onto target's `@tanstack/react-query` (`useQuery`/`useMutation`) inside `SuperAdminBackup.tsx` while preserving 100% of source UI, KPI cards, modal, SHA-256 copy, 4s polling, and presigned downloads *(Recommended)*; or (B) copy `SuperAdminBackups.tsx` verbatim with `useState`/`useEffect`.
5. **Prefix Env Var Fallback (`BACKUP_STORE_PREFIX` vs `BACKUP_STORE_ID`):**
   - *Options:* (A) Use `BACKUP_STORE_PREFIX` with fallback to `BACKUP_STORE_ID` if set, then `dbNameFromUri` *(Recommended for backward compatibility with existing target `.env` files)*; or (B) strictly `BACKUP_STORE_PREFIX` only.
6. **`env.ts` Validation Scope (`staging` + strict secret enforcement):**
   - *Options:* (A) Add `validateEnv()` + `BACKUP_ENCRYPTION_KEY` validation + `BACKUP_*` fields while preserving target's `ENV_FILE` loader and `NODE_ENV` enum *(Recommended — zero risk of breaking existing target `.env` deployments)*; or (B) also import source's strict `JWT_SECRET`/`REFRESH_TOKEN_SECRET` production checks (requires verifying all deployed store `.env` files meet 32-char secret rules first).

---

## 36. Final Recommendation

Proceed with the **9-Phase Migration Roadmap** upon approval of the six architectural decisions in Section 35. The migration achieves **100% functional parity** across all **69** identified source behaviors, completely eliminates the conflicting GitHub Actions backup workflows while keeping CI/CD (`release.yml`) intact, upgrades target backups to AES-256-GCM encrypted & SHA-256 verified v2 archives on isolated private Cloudflare R2 storage, and preserves backward compatibility with existing unencrypted archives.
