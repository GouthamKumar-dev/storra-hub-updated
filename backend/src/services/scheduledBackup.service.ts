import cron from "node-cron";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { env } from "../config/env";
import { runBackup } from "./storeBackup.cjs";
import logger from "../utils/logger";
import { backupR2Configuration } from "./backupConfig";

const lockCollection = "scheduledbackuplocks";
const lockId = "daily-r2-backup";
const leaseMs = 60 * 60 * 1000;

export async function runScheduledBackup(): Promise<void> {
  const db = mongoose.connection.db;
  if (!db || mongoose.connection.readyState !== 1) throw new Error("Database is unavailable for scheduled backup");
  const locks = db.collection(lockCollection);
  const token = randomUUID();
  try {
    await locks.updateOne(
      { _id: lockId as any, $or: [{ expiresAt: { $lte: new Date() } }, { expiresAt: { $exists: false } }] },
      { $set: { token, expiresAt: new Date(Date.now() + leaseMs) } },
      { upsert: true },
    );
  } catch (error: any) {
    if (error?.code === 11000) { logger.warn("Scheduled backup already running on another instance"); return; }
    throw error;
  }
  try {
    await locks.updateOne({ _id: "daily-status" as any }, { $set: { status: "running", startedAt: new Date() } }, { upsert: true });
    const config = backupR2Configuration();
    if (!config) throw new Error("R2 backup configuration is missing");
    const result = await runBackup({
      db, ...config, out: env.BACKUP_DIR,
      retention: env.BACKUP_RETENTION_COUNT, uploadR2: true,
      skipCollections: [lockCollection, "manualbackupjobs"], signal: AbortSignal.timeout(30 * 60 * 1000),
    });
    if (!result.r2Uploaded) throw new Error("Backup archive was created locally but R2 upload failed");
    await locks.updateOne({ _id: "daily-status" as any }, { $set: { status: "completed", completedAt: new Date() } });
    logger.info("Scheduled database backup uploaded to R2", { key: result.r2Key });
  } catch (error) {
    await locks.updateOne({ _id: "daily-status" as any }, { $set: { status: "failed", failedAt: new Date() } }, { upsert: true }).catch((statusError) => logger.error("Failed to record scheduled backup status", { error: statusError }));
    throw error;
  } finally {
    await locks.deleteOne({ _id: lockId as any, token }).catch((error) => logger.error("Failed to release backup lease", { error }));
  }
}

export function initBackupSchedule(): void {
  if (env.BACKUP_SCHEDULE_ENABLED !== "true") return;
  if (!backupR2Configuration()) throw new Error("Scheduled R2 backups are enabled but not configured");
  new Intl.DateTimeFormat("en", { timeZone: env.BACKUP_TIMEZONE });
  cron.schedule("0 2 * * *", () => {
    runScheduledBackup().catch((error) => logger.error("Scheduled R2 backup failed", { error }));
  }, { timezone: env.BACKUP_TIMEZONE });
  logger.info(`Daily R2 backup scheduled for 02:00 ${env.BACKUP_TIMEZONE}`);
}
