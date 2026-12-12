// src/controllers/backup.controller.ts
//
// Controller endpoints for Super Admin database backup management:
// - List backups with storage tier, prefix isolation, encryption, and run history
// - Inspect collection metadata manifest
// - Request secure presigned download link
// - Trigger asynchronous on-demand backup with distributed lock protection (202 Accepted)

import { Request, Response } from "express";
import { BackupService } from "../services/backup.service";
import {
  isBackupStorageConfigured,
  getStoreBackupPrefix,
} from "../config/backupStorage";
import { env } from "../config/env";
import logger from "../utils/logger";

export async function getBackups(_req: Request, res: Response): Promise<void> {
  try {
    const [backups, recentRuns, isRunning] = await Promise.all([
      BackupService.listBackups(),
      BackupService.getRecentRuns(5),
      BackupService.isRunningAsync(),
    ]);

    res.json({
      success: true,
      count: backups.length,
      backups,
      recentRuns,
      r2Configured: isBackupStorageConfigured(),
      encryptedEnabled: Boolean((env.BACKUP_ENCRYPTION_KEY || "").trim()),
      storePrefix: getStoreBackupPrefix(),
      retentionMaxCopies: Math.max(1, parseInt(env.BACKUP_MAX_COPIES || env.BACKUP_RETENTION_COUNT || "7", 10) || 7),
      isRunning,
    });
  } catch (error) {
    logger.error("Failed to list backups:", error);
    res.status(500).json({
      success: false,
      message: (error as Error).message || "Failed to retrieve database backups.",
    });
  }
}

export async function getBackupDetails(req: Request, res: Response): Promise<void> {
  try {
    const rawId = req.params.backupId;
    const backupId = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!backupId) {
      res.status(400).json({ success: false, message: "Backup ID is required." });
      return;
    }

    const details = await BackupService.getBackupDetails(backupId);
    res.json({
      success: true,
      details,
    });
  } catch (error) {
    logger.error(`Failed to get backup details (${req.params.backupId}):`, error);
    res.status(404).json({
      success: false,
      message: (error as Error).message || "Backup details manifest not found.",
    });
  }
}

export async function getBackupDownloadUrl(req: Request, res: Response): Promise<void> {
  try {
    const rawId = req.params.backupId;
    const backupId = Array.isArray(rawId) ? rawId[0] : rawId;
    const userId = (req as any).user?.id || (req as any).user?._id || "super_admin";
    const ip = req.ip || req.socket.remoteAddress || "unknown";

    if (!backupId) {
      res.status(400).json({ success: false, message: "Backup ID is required." });
      return;
    }

    const downloadInfo = await BackupService.getDownloadUrl(backupId, userId, ip);
    res.json({
      success: true,
      ...downloadInfo,
    });
  } catch (error) {
    logger.error(`Failed to generate download URL (${req.params.backupId}):`, error);
    res.status(500).json({
      success: false,
      message: (error as Error).message || "Failed to generate presigned download URL.",
    });
  }
}

export async function triggerManualBackup(req: Request, res: Response): Promise<void> {
  try {
    const userId = (req as any).user?.id || (req as any).user?._id || "super_admin";
    const ip = req.ip || req.socket.remoteAddress || "unknown";

    if (await BackupService.isRunningAsync()) {
      res.status(409).json({
        success: false,
        message: "A database backup is already running. Please wait for it to complete.",
      });
      return;
    }

    const job = await BackupService.startBackupAsync(userId, ip, "manual_ui");
    res.status(202).json({
      success: true,
      message: "Database backup started in background. Live progress will update automatically.",
      runId: job.runId,
      executionWindowId: job.executionWindowId,
      status: "RUNNING",
    });
  } catch (error) {
    logger.error("Failed to start on-demand backup:", error);
    const statusCode = (error as Error).message.includes("already in progress") ? 409 : 500;
    res.status(statusCode).json({
      success: false,
      message: (error as Error).message || "Database backup trigger failed.",
    });
  }
}

export default {
  getBackups,
  getBackupDetails,
  getBackupDownloadUrl,
  triggerManualBackup,
};
