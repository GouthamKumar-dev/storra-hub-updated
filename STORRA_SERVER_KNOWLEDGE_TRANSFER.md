# Storra Server Deployment and Operations Knowledge Transfer

This handover explains how to start, deploy, operate and recover a Storra store using the current repository. It is intended for developers and operators taking over the project.

**Scope:** commands are based on the repository, not a verified live deployment. Replace placeholders with the correct values for the target store. Confirm the hosting topology, access, secrets and recovery ownership before making production changes. Never put real credentials in this document or a Git repository.

# 1. System overview

Storra contains a React/Vite frontend and a Node.js/Express backend using MongoDB through Mongoose. The same codebase can be deployed for separate stores with store-specific configuration and databases. The repository also contains built-in connectors, including PostBus and WhatsApp, which can be enabled per store.

```mermaid
flowchart LR
  Browser[Customer or admin browser] --> Proxy[Caddy or hosting proxy]
  Proxy --> App[Express API and built frontend]
  App --> DB[(MongoDB)]
  App --> Media[R2 media or Cloudinary]
  App --> Services[Payments, messaging and extensions]
  App --> Backup[Private R2 backup storage]
```

In the Docker deployment, Caddy handles incoming HTTPS and forwards requests to the API. The backend serves the built frontend and exposes the API. Socket.IO is used for live notifications. The example Compose file describes a single store instance; it is not a complete multi-store orchestration setup.

# 2. Repository map

| Path | Purpose |
| --- | --- |
| `frontend/src` | Storefront, admin and Super Admin React application |
| `frontend/vite.config.ts` | Development server and proxy settings |
| `backend/src/server.ts` | HTTP server, middleware, routes and startup sequence |
| `backend/src/config/env.ts` | Backend environment validation and defaults |
| `backend/src/config/database.ts` | MongoDB connection |
| `backend/src/config/storage.ts` | Cloudinary and R2 image uploads |
| `backend/src/services/storeBackup.cjs` | Database archive creation and optional R2 upload |
| `backend/src/services/scheduledBackup.service.ts` | Optional daily backup scheduler |
| `backend/src/core/extensionLoader.ts` | Built-in extension registry and activation |
| `backend/scripts` | Provisioning, deployment, migration, backup and restore tools |
| `docker-compose.yml`, `Dockerfile`, `Caddyfile` | VPS deployment configuration |
| `backend/R2_MEDIA_SETUP.md` | R2 media, private bucket and backup setup |
| `cloudflare/media-worker` | Worker for controlled media delivery from a private R2 bucket |

# 3. Access and prerequisites

Obtain authorized access to the source repository, hosting account or VPS, DNS provider, MongoDB deployment, storage account, and any payment, messaging and extension provider used by the store. Record who owns each account, the production domain, environment, database, backup destination and escalation contact in a secure inventory.

The Dockerfile uses Node.js 22. For local development, install a compatible Node.js/npm version, Git and access to a development MongoDB database. For the Docker path, install Docker and Docker Compose on the host. Do not use production credentials or a production database for routine development.

# 4. Environment configuration

The backend validates configuration through `backend/src/config/env.ts`. Copy `backend/.env.example` to `backend/.env` for local development, and supply real values through a secure mechanism. For Docker Compose, the repository-root `.env` is used both by Compose and as the API container environment file. These are different locations; confirm which one a command reads.

| Setting | Purpose |
| --- | --- |
| `MONGO_URL` | MongoDB connection string used by the application |
| `JWT_SECRET`, `REFRESH_TOKEN_SECRET`, `CSRF_SECRET` | Authentication and request-protection secrets |
| `PORT` | Backend listening port; Compose overrides it to 5000 |
| `ALLOWED_ORIGINS` | Comma-separated browser origins permitted by CORS and Socket.IO |
| `DOMAIN_NAME`, `LETSENCRYPT_EMAIL` | Caddy domain and certificate contact in Compose |
| `STORE_NAME`, `STORE_DOMAIN` | Store identity and domain settings |
| `STORAGE_PROVIDER` | `cloudinary` or `r2` for new image uploads |
| `R2_*` | Media account, credentials, bucket, public delivery domain and optional prefix |
| `BACKUP_*` | Backup directory, schedule, store identifier and independent R2 settings |
| `PAYMENT_GATEWAY_PROVIDER` and provider keys | Payment gateway selection and credentials |
| `MSG91_*` | Messaging and email integration configuration |
| `ENABLED_EXTENSIONS` | Initial built-in extension selection; database settings may override it |

The application uses `MONGO_URL`, not `DATABASE_URL`, for its primary MongoDB connection. The frontend's `VITE_API_URL` is a build-time setting and defaults to `/api`. Do not put backend secrets in `VITE_*` variables: Vite can expose them in browser assets.

Backend startup loads `ENV_FILE` first if supplied and applies its values with override, then reads default dotenv locations without replacing existing values. Review `env.ts` when diagnosing which configuration won. Use unique strong secrets per store and rotate any credentials that have been exposed.

# 5. Local development startup

Run these commands from the repository root in two terminals. The backend and frontend have separate dependency installations.

```powershell
# Terminal 1: install and start the backend
cd backend
npm ci
npm run dev
```

```powershell
# Terminal 2: install and start the frontend
cd frontend
npm ci
npm run dev
```

Configure `backend/.env` first, including a reachable development `MONGO_URL` and a `JWT_SECRET`. The backend defaults to port 5000. Vite requests port 5173 but may select another port if it is busy; read the terminal output. Vite proxies `/api`, `/socket.io` and `/uploads` to `http://localhost:5000`, so update the proxy if the backend uses another port.

Check `http://localhost:5000/health` and open the URL printed by Vite. A healthy response is HTTP 200 with `status: ok`; an unavailable database results in HTTP 503. A running HTTP listener alone is not proof that the database and application are ready.

For production builds, use `npm run build` in `frontend` and `npx tsc` in `backend`. The root `npm run build` uses a Windows-specific TypeScript executable path; do not assume it works on Linux.

# 6. What happens when the server starts

1. Environment variables are loaded and validated.

2. Express, HTTP and Socket.IO are initialized, routes are mounted, and the server starts listening.

3. MongoDB connects in the background. If the connection fails, startup exits.

4. Once MongoDB is connected, built-in extensions initialize, maintenance schedules are registered, and the daily backup schedule is registered if enabled and valid.

5. `/health` returns 200 only while Mongoose reports a connected database. Docker uses this endpoint for its health check; Caddy depends on a healthy API container during startup.

Scheduled jobs run in the application process. A stopped or sleeping process cannot execute a scheduled backup, and missed backup runs are not automatically replayed. Maintenance uses the server process timezone; the daily backup has its own `BACKUP_TIMEZONE` setting. Extension routes are mounted at startup and use runtime activation checks.

# 7. Production deployment with Docker and Caddy

## Prepare

1. Provision a server, configure DNS for the store hostname, and allow the required inbound ports 80 and 443. Confirm DNS resolves to the intended server before requesting TLS certificates.

2. Obtain the correct repository revision and create the repository-root `.env` securely. Set the domain, MongoDB connection, unique application secrets, allowed origins, storage and required service credentials.

3. Take and verify a current backup, record the running image/version, and review any database migration and rollback implications.

4. Check available disk space and Docker/Compose installation. Inspect the target environment without printing secrets.

The Compose file uses fixed container, network and volume names and host ports 80/443. Running multiple copies unchanged on one host can collide or share resources; design separate names, ports, proxy routing and volumes before attempting multiple stores on that host.

## Build and start

From the repository root on the target host:

```bash
docker compose build
docker compose up -d
docker compose ps
docker compose logs --tail=100 api
docker compose logs --tail=100 caddy
```

Verify `https://<store-domain>/health`, storefront loading, authentication, product images, an authorized admin page and any critical integration. Check the actual container health, not only the command exit code.

The Compose file persists Caddy data, Caddy configuration and `/app/uploads` in named volumes. It does not mount the default backup directory as a persistent volume. Database backups uploaded to R2 are off-container; local copies may be lost when the container is replaced.

`backend/scripts/deployVps.sh` is an interactive helper that can create a root `.env` when missing and run Compose. Review its generated settings and secrets before use. It does not configure every integration or guarantee a complete production setup.

# 8. Migrations, updates and rollback

Migrations are an explicit step; application startup does not automatically apply them. Before changing production, inspect the migration files and current state:

```bash
cd backend
npm run migrate:status
```

Test migrations against staging or a restored copy with the correct environment. The shared-hosting `backend/scripts/deploy.sh` installs dependencies, builds both applications, copies frontend output to `backend/client`, runs `npm run migrate` and touches the Passenger restart file. Review the script and its active `MONGO_URL` before running it. The Docker Compose deployment does not automatically run migrations.

For an update, build and validate the new release, take a verified pre-change backup, plan the required migration and compatibility window, then deploy using the hosting platform's controlled procedure. Check health, logs, login, checkout, media and integrations after deployment.

For a code-only regression, roll back to a known-good image or revision with the matching configuration. An older application image does not automatically undo database migrations or data changes; assess schema compatibility first. Database restoration is a separate, potentially destructive operation.

# 9. Shared hosting and fleet tools

The repository includes `backend/scripts/deploy.sh` for a shared-hosting or Passenger-style deployment. It assumes the repository layout and uses the host's Node application restart mechanism. Confirm the hosting panel's application root, Node version, environment configuration, process restart behavior and file permissions. The script touches `backend/tmp/restart.txt`; some hosts may require a panel restart instead.

The root package also exposes `store:provision`, `stores:health`, `stores:upgrade`, `store:backup`, `stores:backup:all` and `store:restore`. Read each script's arguments and runbook before production use. `stores.fleet.example.json` is example inventory, not evidence of deployed stores. Protect real fleet files and environment files.

The store provisioner can create per-store configuration. When R2 is selected, it expects a store-specific `--storage-env` file; configure backup settings separately. Verify generated values and restrict the permissions of files containing secrets.

# 10. Images, R2 and extensions

New image uploads use the configured storage provider. Switching the provider does not move existing Cloudinary URLs. Keep the old provider available until existing assets have been migrated and verified.

If media and backups share an R2 bucket, the bucket must remain private. The repository's media Worker exposes the `storra-media/<store-slug>/...` prefix; backup archives use `backups/<store-slug>/...`. The Worker, its bucket binding, DNS and media hostname must actually be deployed and verified. Direct public access to the bucket bypasses that separation. Confirm any other project using the bucket will not be disrupted. Payment screenshots currently use the image path and can be accessed by anyone who knows their URLs; private receipt delivery is unfinished.

In the Extensions page, clients can add and configure the built-in connectors for their store. This is activation of code already included in the build, not installation of arbitrary third-party packages. PostBus credentials are configured per store; check provider compatibility and perform a live test before relying on it. The current code saves its credentials in database settings without application-level encryption.

# 11. Database backups and recovery

## Backup choices

- **Super Admin → Database Backups:** manually starts a backup, shows status and offers the latest local download when present. If R2 backup settings are valid, the manual backup also uploads to R2; with no R2 configuration it is local-only. Incomplete configuration blocks a manual backup.

- **Daily scheduled backup:** opt in with `BACKUP_SCHEDULE_ENABLED=true` and the required `BACKUP_R2_*` settings and unique `BACKUP_STORE_ID`. The default is 2:00 AM `Asia/Kolkata`; confirm the configured timezone. The database lease helps prevent concurrent scheduled runs for the same database.

- **CLI:** from the repository root, `npm run store:backup -- --env <store-env-file> --store <unique-store-slug> --upload-r2` invokes the store backup utility. `--upload-r2` requires the separate `BACKUP_R2_*` settings.

These archives contain database collections and index definitions; they do not contain R2 or Cloudinary image objects, local upload files, environment secrets, external provider state or in-flight jobs. The database export is not documented as a transactional point-in-time snapshot, so consistency during concurrent writes must be evaluated for the deployment. Remote archive retention is not automatically pruned by the scheduler; configure and verify a suitable R2 lifecycle policy. Local download files are temporary and may be unavailable after restart or across instances.

## Restore safely

A restore can clear or replace target collections. Start with an isolated scratch database and validate the selected archive and target before any write. The store restore tool supports an archive-only dry run:

```bash
npm run store:restore -- --archive <path-to-backup.ndjson.gz> --dry-run
```

Then follow the restore tool's documented options to restore to an explicitly identified scratch database. Inspect collection counts, indexes and representative records; confirm application behavior before any production recovery. The production guard compares connection-string text and is not a substitute for independently verifying the target: equivalent URIs can represent the same database.

The older `backend/docs/DISASTER_RECOVERY.md` describes a historical deployment and contains statements that conflict with the newer scheduling and R2 code. Use it for historical context, and verify the active deployment and the selected backup/restore tool before relying on its claims. Perform and record restore drills; a successful upload alone does not prove recovery.

# 12. Operating commands and checks

```bash
# From the repository root on a Compose host
docker compose ps
docker compose logs --tail=100 api
docker compose logs --tail=100 caddy
docker compose logs -f api
docker compose restart api
```

Use `docker compose down` only when stopping the store is intended; do not add volume-removal options unless their consequences are understood. Avoid printing environment files, database URIs or provider secrets into logs or tickets.

For a routine health check, inspect the HTTPS endpoint, container health, database connectivity, application logs, backup result and recent integration failures. Confirm the Super Admin backup page and the actual R2 object exist. Review storage usage and lifecycle policies, certificate status and disk capacity. Verify that the people responsible for alerts and recovery are assigned.

# 13. Troubleshooting

| Symptom | First checks |
| --- | --- |
| Backend fails at startup | Inspect API logs and required environment variables; verify MongoDB reachability, DNS, credentials and network allowlist. |
| `/health` returns 503 | Check Mongoose/MongoDB connectivity and startup logs. Do not assume the listener being open means the service is ready. |
| Frontend API requests fail | Confirm `VITE_API_URL`, Vite proxy or production reverse proxy, backend port, CORS origins and browser cookies/CSRF handling. |
| HTTPS or domain fails | Check DNS, ports, Caddy logs, domain and certificate contact; confirm the hostname points to the intended server. |
| Images fail to load | Check the selected provider, bucket credentials, media prefix, Worker binding/domain and browser URL. Existing Cloudinary URLs remain dependent on Cloudinary. |
| Backup did not appear in R2 | Check schedule enabled, timezone, process uptime, store ID, private bucket configuration, logs, permissions and object prefix. Check actual R2 contents. |
| Local backup download unavailable | The archive lives in temporary local storage; a restart, cleanup or another server instance may make it unavailable. Check the R2 copy if one was recorded. |
| Extension appears inactive or fails | Verify the store-specific activation, permissions and settings; inspect extension activity and backend logs. Check the provider separately. |
| Login or state-changing requests fail | Check domain, allowed origins, cookie handling, CSRF token and server/client time; inspect the request and backend logs without exposing secrets. |

# 14. Handover checklist

- [ ] Record production and staging domains, hosting providers, server locations and deployment owners.

- [ ] Record the source revision, running image and release procedure for every store.

- [ ] Confirm the actual database topology and each store's `MONGO_URL` destination without exposing credentials.

- [ ] Store secrets in an approved vault; rotate any exposed credentials and assign renewal owners.

- [ ] Confirm R2 bucket privacy, media Worker routing, per-store prefixes and other-project dependencies.

- [ ] Enable and verify backups only after R2 configuration is complete; establish alerts and remote retention.

- [ ] Restore an archive to a scratch database and record the result.

- [ ] Agree how media and local uploads are backed up, since database archives exclude them.

- [ ] Test an update and rollback procedure, including migration compatibility.

- [ ] Identify the on-call contact and escalation path for hosting, database, DNS and payment incidents.

Key repository references: `README_VPS.md`, `backend/R2_MEDIA_SETUP.md`, `backend/.env.example`, `backend/scripts/deploy.sh`, `backend/scripts/deployVps.sh`, `backend/scripts/restoreStore.js`, `backend/src/server.ts` and `docker-compose.yml`.