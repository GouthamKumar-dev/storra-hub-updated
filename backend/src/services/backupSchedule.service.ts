// src/services/backupSchedule.service.ts
//
// In-process scheduled database backup service using node-cron.
// Supports both explicit 5-field cron schedules and deterministic "auto" off-peak
// staggering (00:00–05:59) with explicit BACKUP_TIMEZONE, distributed lock checks,
// and single transient retry. When running host-level cron on multi-store shared hosting,
// set ENABLE_BACKUP_CRON=false so Express workers disable in-process scheduling.

import crypto from "crypto";
import cron from "node-cron";
import { env } from "../config/env";
import { dbNameFromUri } from "../utils/dbTools";
import { BackupService } from "./backup.service";
import logger from "../utils/logger";

let scheduledTask: any = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Resolves "auto" into a deterministic daily cron minute/hour inside 00:00–05:59
 * based on the store's unique prefix / DB name so co-hosted stores avoid 02:00 stampedes.
 */
export function resolveBackupCronExpression(configuredSchedule?: string, storeSeed?: string): string {
  const raw = (configuredSchedule ?? env.BACKUP_CRON_SCHEDULE ?? "auto").trim();
  if (raw && raw.toLowerCase() !== "auto") {
    return raw;
  }

  const seed =
    (storeSeed ?? (env.BACKUP_STORE_PREFIX || env.BACKUP_STORE_ID)).trim() ||
    dbNameFromUri(process.env.MONGO_URL ?? env.MONGO_URL ?? "storra");

  const hash = crypto.createHash("sha256").update(seed).digest();
  const offsetMinutes = hash.readUInt16BE(0) % 360; // 360 minutes across 00:00..05:59
  const hour = Math.floor(offsetMinutes / 60);
  const minute = offsetMinutes % 60;

  return `${minute} ${hour} * * *`;
}

async function runScheduledBackupAttempt(attempt: number = 1): Promise<void> {
  if (await BackupService.isRunningAsync()) {
    logger.warn("[backup-cron] Another backup operation holds the lock, skipping scheduled trigger.");
    return;
  }

  try {
    const result = await BackupService.triggerBackup("server_cron", "127.0.0.1", "server_cron");
    logger.info(
      `[backup-cron] ✅ Scheduled backup complete: ${result.filename} ` +
        `(${result.totalDocuments} docs, ${(result.fileSizeBytes / 1024 / 1024).toFixed(2)} MB, SHA-256: ${result.sha256.substring(0, 16)}...)`,
    );
  } catch (err) {
    logger.error(`[backup-cron] ❌ Scheduled backup attempt #${attempt} failed:`, err);
    if (attempt === 1) {
      logger.info("[backup-cron] Scheduling single automatic retry in 60 seconds...");
      retryTimer = setTimeout(() => {
        void runScheduledBackupAttempt(2);
      }, 60_000);
      retryTimer.unref?.();
    }
  }
}

export const initBackupSchedule = (): void => {
  const isEnabled = env.ENABLE_BACKUP_CRON !== "false";
  if (!isEnabled) {
    logger.info("[backup-cron] In-process backup cron is disabled (ENABLE_BACKUP_CRON=false — expecting host-level cron)");
    return;
  }

  const scheduleExpression = resolveBackupCronExpression();
  const timezone = (env.BACKUP_TIMEZONE || "Asia/Kolkata").trim();

  if (!cron.validate(scheduleExpression)) {
    logger.error(`[backup-cron] Invalid cron expression: "${scheduleExpression}". Backup cron not started.`);
    return;
  }

  if (scheduledTask) {
    scheduledTask.stop();
  }

  scheduledTask = cron.schedule(
    scheduleExpression,
    () => {
      logger.info("[backup-cron] Triggering scheduled database backup snapshot...");
      void runScheduledBackupAttempt(1);
    },
    { timezone },
  );

  logger.info(
    `✅ Server-side backup cron initialized (Schedule: "${scheduleExpression}", Timezone: "${timezone}")`,
  );
};

export const stopBackupSchedule = (): void => {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (scheduledTask) {
    scheduledTask.stop();
    scheduledTask = null;
    logger.info("[backup-cron] Server-side backup cron stopped");
  }
};

export default {
  initBackupSchedule,
  stopBackupSchedule,
  resolveBackupCronExpression,
};
