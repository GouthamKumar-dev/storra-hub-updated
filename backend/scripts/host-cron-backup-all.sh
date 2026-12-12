#!/usr/bin/env bash
# backend/scripts/host-cron-backup-all.sh
#
# Shared-hosting / VPS OS cron orchestrator for multi-store Storra deployments.
# Executes each store's standalone backup pipeline sequentially (or bounded via
# MAX_CONCURRENT_STORES) so co-located Node.js Express storefront workers suffer
# zero cron thundering-herd spikes and zero Passenger idle-sleep missed backups.
#
# Recommended setup on each deployed store:
#   ENABLE_BACKUP_CRON=false   # disables in-process node-cron inside Passenger HTTP workers
#   BACKUP_MAX_COPIES=7
#   BACKUP_KEEP_LOCAL_COPIES=0
#
# Example crontab entry (runs daily at 01:30 AM server time):
#   30 1 * * * /bin/bash /home/USER/storra/backend/scripts/host-cron-backup-all.sh /home/USER/stores >> /home/USER/storra-backup-cron.log 2>&1

set -euo pipefail

STORES_ROOT="${1:-/home/$(whoami)/stores}"
MAX_CONCURRENT="${MAX_CONCURRENT_STORES:-1}"
LOCK_FILE="${TMPDIR:-/tmp}/storra-host-backup-cron.lock"
NODE_BIN="${NODE_BIN:-$(command -v node || true)}"

if [ -z "$NODE_BIN" ]; then
  echo "[host-cron] ERROR: node binary not found in PATH" >&2
  exit 1
fi

if [ ! -d "$STORES_ROOT" ]; then
  echo "[host-cron] ERROR: STORES_ROOT does not exist: $STORES_ROOT" >&2
  exit 1
fi

# Prevent overlapping cron runs at the host OS level when flock is available
if command -v flock >/dev/null 2>&1; then
  exec 9>"$LOCK_FILE"
  if ! flock -n 9; then
    echo "[host-cron] Previous multi-store backup sweep still running; exiting cleanly."
    exit 0
  fi
fi

run_store_backup() {
  local backend_dir="$1"
  local tsx_bin="$backend_dir/node_modules/.bin/tsx"

  if [ ! -f "$backend_dir/.env" ]; then
    echo "[host-cron] Skipping $backend_dir (missing .env)"
    return 0
  fi

  echo "[host-cron] ▶ Starting backup in $backend_dir ($(date -Iseconds))"
  if (
    cd "$backend_dir"
    if [ -x "$tsx_bin" ]; then
      "$tsx_bin" scripts/backupAndUpload.ts --require-r2 --skip-if-completed
    else
      npx tsx scripts/backupAndUpload.ts --require-r2 --skip-if-completed
    fi
  ); then
    echo "[host-cron] ✅ Completed $backend_dir ($(date -Iseconds))"
  else
    echo "[host-cron] ❌ Failed $backend_dir ($(date -Iseconds))" >&2
    return 1
  fi
}

FAILURES=0
ACTIVE_PIDS=()

for store_dir in "$STORES_ROOT"/*; do
  [ -d "$store_dir" ] || continue

  # Supports both "<store>/backend" and direct "<store>" backend roots
  if [ -f "$store_dir/backend/scripts/backupAndUpload.ts" ]; then
    target_backend="$store_dir/backend"
  elif [ -f "$store_dir/scripts/backupAndUpload.ts" ]; then
    target_backend="$store_dir"
  else
    continue
  fi

  if [ "$MAX_CONCURRENT" -le 1 ]; then
    if ! run_store_backup "$target_backend"; then
      FAILURES=$((FAILURES + 1))
    fi
  else
    run_store_backup "$target_backend" &
    ACTIVE_PIDS+=($!)
    while [ "${#ACTIVE_PIDS[@]}" -ge "$MAX_CONCURRENT" ]; do
      if ! wait "${ACTIVE_PIDS[0]}"; then
        FAILURES=$((FAILURES + 1))
      fi
      ACTIVE_PIDS=("${ACTIVE_PIDS[@]:1}")
    done
  fi
done

for pid in "${ACTIVE_PIDS[@]:-}"; do
  [ -n "$pid" ] || continue
  if ! wait "$pid"; then
    FAILURES=$((FAILURES + 1))
  fi
done

if [ "$FAILURES" -gt 0 ]; then
  echo "[host-cron] Finished with $FAILURES store failure(s)." >&2
  exit 1
fi

echo "[host-cron] All store backups completed successfully."
