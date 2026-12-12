// src/services/backup.service.ts
//
// Backend service managing production database backups:
// - Enumerates backups strictly under the store's isolated Cloudflare R2 prefix and local disk.
// - Enforces distributed MongoDB atomic lease locking (safe across Phusion Passenger workers & CLI cron).
// - Tracks persistent BackupRun history + Super Admin alerts on failure.
// - Generates 15-minute presigned URLs and AuditLog entries.

import fs from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import mongoose from "mongoose";
import { ListObjectsV2Command, GetObjectCommand } from "@aws-sdk/client-s3";
import {
  getBackupR2Client,
  getBackupBucketName,
  getStoreBackupPrefix,
  isBackupStorageConfigured,
  generatePresignedDownloadUrl,
} from "../config/backupStorage";
import { env } from "../config/env";
import {
  runBackupDetailed,
  uploadBackupToR2,
  getBackupDirectory,
  isBackupArchiveFilename,
  stripBackupArchiveExtension,
  BackupResult,
} from "./databaseBackup.service";
import { AuditLog, BackupLock, BackupRun, BackupRunTrigger, User } from "../models/mongoose";
import { sendNotification } from "./notification.service";
import { sendEmail } from "./email.service";
import { healthAlertEmailPayload } from "../config/mailer";
import { getSuperAdminRecipients } from "../utils/notificationRecipients";
import logger from "../utils/logger";

export interface BackupItem {
  backupId: string;
  filename: string;
  sizeBytes: number;
  sha256?: string;
  encrypted?: boolean;
  createdAt: string;
  storageLocation: "r2" | "local";
  r2Key?: string;
  totalDocuments?: number;
  collectionsCount?: number;
}

export interface BackupRunSummary {
  backupId: string;
  triggerSource: BackupRunTrigger;
  status: "RUNNING" | "COMPLETED" | "FAILED";
  encrypted: boolean;
  r2Uploaded: boolean;
  sizeBytes?: number;
  durationMs?: number;
  errorMessage?: string;
  startedAt: string;
  finishedAt?: string;
}

const BACKUP_LOCK_KEY = "database_backup";
const LOCK_RENEWAL_INTERVAL_MS = 60_000;
let isBackupRunningLocal = false;

const getLockTtlMs = (): number =>
  Math.max(60_000, parseInt(env.BACKUP_LOCK_TTL_MS || "1800000", 10) || 1_800_000);

const getExecutionWindowId = (): string => {
  const tz = (env.BACKUP_TIMEZONE || "UTC").trim();
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

async function notifyBackupFailure(triggerSource: BackupRunTrigger, reason: string): Promise<void> {
  const msg = `Database backup failed (${triggerSource}): ${reason}`;
  try {
    if (mongoose.connection.readyState === 1) {
      const recipients = await getSuperAdminRecipients();
      for (const recipientId of recipients) {
        await sendNotification({ message: msg, type: "GENERAL", recipientId });
      }
    }
    const alertRecipient = env.EMAIL_USER.trim();
    if (alertRecipient) {
      await sendEmail({
        to: alertRecipient,
        ...healthAlertEmailPayload("[System Alert] Database Backup Failed", msg),
      });
    }
  } catch (alertErr) {
    logger.error("Failed to dispatch backup failure alert:", alertErr);
  }
}

export class BackupService {
  /**
   * Fast in-process lock indicator.
   */
  static isRunning(): boolean {
    return isBackupRunningLocal;
  }

  /**
   * Distributed lock state check across processes (MongoDB lease + local flag).
   */
  static async isRunningAsync(): Promise<boolean> {
    if (isBackupRunningLocal) return true;
    if (mongoose.connection.readyState !== 1) return false;
    try {
      const activeLock = await BackupLock.findOne({
        key: BACKUP_LOCK_KEY,
        lockedUntil: { $gt: new Date() },
      })
        .select("_id")
        .lean();
      return Boolean(activeLock);
    } catch {
      return isBackupRunningLocal;
    }
  }

  /**
   * Acquires the store-wide MongoDB atomic lease lock so Passenger workers,
   * host OS cron, and manual UI triggers never execute concurrently.
   */
  private static async acquireDistributedLock(
    ownerId: string,
    triggerSource: BackupRunTrigger,
    executionWindowId: string,
  ): Promise<boolean> {
    if (mongoose.connection.readyState !== 1) return true;
    const now = new Date();
    const lockedUntil = new Date(now.getTime() + getLockTtlMs());

    try {
      const lock = await BackupLock.findOneAndUpdate(
        {
          key: BACKUP_LOCK_KEY,
          $or: [{ lockedUntil: { $lte: now } }, { ownerId }],
        },
        {
          $set: {
            ownerId,
            executionWindowId,
            triggerSource,
            lockedUntil,
            heartbeatAt: now,
          },
          $setOnInsert: { key: BACKUP_LOCK_KEY },
        },
        { upsert: true, new: true },
      ).lean();

      return lock?.ownerId === ownerId;
    } catch (err: any) {
      // E11000 duplicate key means another process beat us to initial lock insert
      if (err?.code === 11000) return false;
      throw err;
    }
  }

  private static async renewDistributedLock(ownerId: string): Promise<void> {
    if (mongoose.connection.readyState !== 1) return;
    const now = new Date();
    try {
      await BackupLock.updateOne(
        { key: BACKUP_LOCK_KEY, ownerId },
        {
          $set: {
            lockedUntil: new Date(now.getTime() + getLockTtlMs()),
            heartbeatAt: now,
          },
        },
      );
    } catch (err) {
      logger.warn(`[backup-lock] Heartbeat renewal failed: ${(err as Error).message}`);
    }
  }

  private static async releaseDistributedLock(ownerId: string): Promise<void> {
    if (mongoose.connection.readyState !== 1) return;
    try {
      await BackupLock.deleteOne({ key: BACKUP_LOCK_KEY, ownerId });
    } catch (err) {
      logger.warn(`[backup-lock] Lock release error: ${(err as Error).message}`);
    }
  }

  /**
   * Checks whether an automated scheduled backup has already succeeded for today's window.
   */
  static async hasCompletedForWindow(executionWindowId: string = getExecutionWindowId()): Promise<boolean> {
    if (mongoose.connection.readyState !== 1) return false;
    const existing = await BackupRun.findOne({
      executionWindowId,
      status: "COMPLETED",
    })
      .select("_id")
      .lean();
    return Boolean(existing);
  }

  static async getRecentRuns(limit: number = 10): Promise<BackupRunSummary[]> {
    if (mongoose.connection.readyState !== 1) return [];
    const runs = await BackupRun.find()
      .sort({ startedAt: -1 })
      .limit(limit)
      .lean();

    return runs.map((r) => ({
      backupId: r.backupId,
      triggerSource: r.triggerSource,
      status: r.status,
      encrypted: Boolean(r.encrypted),
      r2Uploaded: Boolean(r.r2Uploaded),
      sizeBytes: r.sizeBytes,
      durationMs: r.durationMs,
      errorMessage: r.errorMessage,
      startedAt: r.startedAt.toISOString(),
      finishedAt: r.finishedAt ? r.finishedAt.toISOString() : undefined,
    }));
  }

  /**
   * Lists available database backups strictly scoped to this store's isolated R2 prefix and local disk.
   */
  static async listBackups(): Promise<BackupItem[]> {
    const backupMap = new Map<string, BackupItem>();
    const storePrefix = getStoreBackupPrefix();

    // 1. Fetch remote backups from Cloudflare R2 strictly within store prefix
    if (isBackupStorageConfigured()) {
      try {
        const s3 = getBackupR2Client();
        const bucket = getBackupBucketName();

        const response = await s3.send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: storePrefix,
          }),
        );

        const objects = response.Contents || [];
        const archiveObjects = objects.filter((o) => o.Key && isBackupArchiveFilename(o.Key));

        for (const obj of archiveObjects) {
          if (!obj.Key) continue;
          const filename = obj.Key.slice(storePrefix.length);
          const backupId = stripBackupArchiveExtension(filename);
          const createdAt = obj.LastModified ? obj.LastModified.toISOString() : new Date().toISOString();

          backupMap.set(backupId, {
            backupId,
            filename,
            sizeBytes: obj.Size || 0,
            encrypted: filename.endsWith(".enc"),
            createdAt,
            storageLocation: "r2",
            r2Key: obj.Key,
          });
        }

        const metaObjects = objects.filter((o) => o.Key && o.Key.endsWith(".meta.json"));
        for (const meta of metaObjects) {
          if (!meta.Key) continue;
          const archiveRelName = meta.Key.slice(storePrefix.length).replace(/\.meta\.json$/, "");
          const baseName = stripBackupArchiveExtension(archiveRelName);
          const existing = backupMap.get(baseName);
          if (existing) {
            try {
              const metaResp = await s3.send(
                new GetObjectCommand({
                  Bucket: bucket,
                  Key: meta.Key,
                }),
              );
              const metaStr = await metaResp.Body?.transformToString();
              if (metaStr) {
                const parsed = JSON.parse(metaStr);
                existing.sha256 = parsed.sha256;
                existing.encrypted = Boolean(parsed.encrypted ?? existing.encrypted);
                existing.totalDocuments = parsed.totalDocuments;
                existing.collectionsCount = parsed.collectionsCount;
                if (parsed.createdAt) existing.createdAt = parsed.createdAt;
              }
            } catch {
              // Non-blocking manifest enrichment
            }
          }
        }
      } catch (r2Err) {
        logger.error(`Failed to list backups from Cloudflare R2: ${(r2Err as Error).message}`);
      }
    }

    // 2. Fetch local disk backups
    const localDir = getBackupDirectory();
    if (fs.existsSync(localDir)) {
      try {
        const files = fs.readdirSync(localDir).filter((f) => isBackupArchiveFilename(f));
        for (const f of files) {
          const backupId = stripBackupArchiveExtension(f);
          const existing = backupMap.get(backupId);

          if (!existing) {
            const filePath = path.join(localDir, f);
            const stats = fs.statSync(filePath);
            const item: BackupItem = {
              backupId,
              filename: f,
              sizeBytes: stats.size,
              encrypted: f.endsWith(".enc"),
              createdAt: stats.mtime.toISOString(),
              storageLocation: "local",
            };

            const metaPath = filePath + ".meta.json";
            if (fs.existsSync(metaPath)) {
              try {
                const parsed = JSON.parse(fs.readFileSync(metaPath, "utf8"));
                item.sha256 = parsed.sha256;
                item.encrypted = Boolean(parsed.encrypted ?? item.encrypted);
                item.totalDocuments = parsed.totalDocuments;
                item.collectionsCount = parsed.collectionsCount;
                if (parsed.createdAt) item.createdAt = parsed.createdAt;
              } catch {
                // Non-blocking
              }
            }
            backupMap.set(backupId, item);
          }
        }
      } catch (localErr) {
        logger.error(`Failed to list local backups: ${(localErr as Error).message}`);
      }
    }

    return Array.from(backupMap.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  private static async resolveArchiveFilename(backupId: string): Promise<{ filename: string; r2Key: string }> {
    const storePrefix = getStoreBackupPrefix();
    const candidates = isBackupArchiveFilename(backupId)
      ? [backupId]
      : [`${backupId}.ndjson.gz.enc`, `${backupId}.ndjson.gz`];

    const localDir = getBackupDirectory();
    for (const candidate of candidates) {
      if (fs.existsSync(path.join(localDir, candidate)) || fs.existsSync(path.join(localDir, `${candidate}.meta.json`))) {
        return { filename: candidate, r2Key: `${storePrefix}${candidate}` };
      }
    }

    if (isBackupStorageConfigured()) {
      const backups = await this.listBackups();
      const cleanId = stripBackupArchiveExtension(backupId);
      const match = backups.find((b) => b.backupId === cleanId || b.filename === backupId);
      if (match && match.r2Key) {
        return { filename: match.filename, r2Key: match.r2Key };
      }
    }

    const defaultFilename = candidates[candidates.length - 1];
    return { filename: defaultFilename, r2Key: `${storePrefix}${defaultFilename}` };
  }

  /**
   * Retrieves detailed metadata manifest for a specific backup.
   */
  static async getBackupDetails(backupId: string): Promise<any> {
    const { filename, r2Key } = await this.resolveArchiveFilename(backupId);
    const localDir = getBackupDirectory();

    const localManifest = path.join(localDir, `${filename}.meta.json`);
    if (fs.existsSync(localManifest)) {
      try {
        return JSON.parse(fs.readFileSync(localManifest, "utf8"));
      } catch {
        // Fall back to R2
      }
    }

    if (isBackupStorageConfigured()) {
      try {
        const s3 = getBackupR2Client();
        const bucket = getBackupBucketName();
        const metaKey = `${r2Key}.meta.json`;

        const resp = await s3.send(
          new GetObjectCommand({
            Bucket: bucket,
            Key: metaKey,
          }),
        );
        const metaStr = await resp.Body?.transformToString();
        if (metaStr) return JSON.parse(metaStr);
      } catch (r2Err) {
        logger.warn(`Could not fetch R2 manifest for ${backupId}: ${(r2Err as Error).message}`);
      }
    }

    throw new Error(`Backup details manifest not found for backup: ${backupId}`);
  }

  /**
   * Generates a 15-minute presigned download URL for Super Admin downloading.
   */
  static async getDownloadUrl(
    backupId: string,
    userId: string,
    ip: string,
  ): Promise<{ downloadUrl: string; filename: string; sha256?: string; encrypted?: boolean; expiresInSeconds: number }> {
    if (!isBackupStorageConfigured()) {
      throw new Error(
        "Direct presigned download requires dedicated Cloudflare R2 backup storage (BACKUP_R2_*). " +
          "Backup storage is currently running in local-only disk mode.",
      );
    }

    const { filename, r2Key } = await this.resolveArchiveFilename(backupId);
    const cleanId = stripBackupArchiveExtension(filename);

    let sha256: string | undefined;
    let encrypted = filename.endsWith(".enc");
    try {
      const details = await this.getBackupDetails(cleanId);
      sha256 = details.sha256;
      encrypted = Boolean(details.encrypted ?? encrypted);
    } catch {
      // Non-blocking
    }

    const downloadUrl = await generatePresignedDownloadUrl(r2Key, 900);

    try {
      const resolvedUserId = mongoose.Types.ObjectId.isValid(userId)
        ? userId
        : (await User.findOne({ role: "SUPER_ADMIN" }).select("_id").lean())?._id;
      if (resolvedUserId) {
        await AuditLog.create({
          userId: resolvedUserId,
          actorRole: "SUPER_ADMIN",
          action: "SUPER_ADMIN_BACKUP_DOWNLOAD",
          entity: "DATABASE_BACKUP",
          entityId: cleanId,
          details: {
            backupId: cleanId,
            filename,
            r2Key,
            sha256,
            encrypted,
            expiresInSeconds: 900,
          },
          ipAddress: ip,
        });
      }
    } catch (auditErr) {
      logger.error(`Failed to record AuditLog for backup download: ${(auditErr as Error).message}`);
    }

    return {
      downloadUrl,
      filename,
      sha256,
      encrypted,
      expiresInSeconds: 900,
    };
  }

  /**
   * Synchronously acquires lock and kicks off backup execution in the background for HTTP 202 manual triggers.
   */
  static async startBackupAsync(
    userId: string,
    ip: string,
    triggerSource: BackupRunTrigger = "manual_ui",
  ): Promise<{ runId: string; executionWindowId: string }> {
    if (await this.isRunningAsync()) {
      throw new Error("A database backup operation is already in progress. Please wait for it to complete.");
    }

    const ownerId = `${os.hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
    const executionWindowId = getExecutionWindowId();
    const acquired = await this.acquireDistributedLock(ownerId, triggerSource, executionWindowId);
    if (!acquired) {
      throw new Error("A database backup operation is already in progress on another worker.");
    }

    const runId = `pending_${Date.now()}_${randomUUID().slice(0, 6)}`;
    isBackupRunningLocal = true;

    void this.executeLockedBackup(ownerId, runId, userId, ip, triggerSource, executionWindowId).catch((err) => {
      logger.error(`Async backup execution failed (${triggerSource}): ${(err as Error).message}`);
    });

    return { runId, executionWindowId };
  }

  /**
   * Executes a full database backup under distributed MongoDB lock protection and awaits completion.
   */
  static async triggerBackup(
    userId: string,
    ip: string,
    triggerSource: BackupRunTrigger = "manual_ui",
  ): Promise<BackupResult> {
    if (await this.isRunningAsync()) {
      throw new Error("A database backup operation is already in progress. Please wait for it to complete.");
    }

    const ownerId = `${os.hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
    const executionWindowId = getExecutionWindowId();
    const acquired = await this.acquireDistributedLock(ownerId, triggerSource, executionWindowId);
    if (!acquired) {
      throw new Error("A database backup operation is already in progress on another worker.");
    }

    const runId = `run_${Date.now()}_${randomUUID().slice(0, 6)}`;
    isBackupRunningLocal = true;

    return await this.executeLockedBackup(ownerId, runId, userId, ip, triggerSource, executionWindowId);
  }

  private static async executeLockedBackup(
    ownerId: string,
    runPlaceholderId: string,
    userId: string,
    ip: string,
    triggerSource: BackupRunTrigger,
    executionWindowId: string,
  ): Promise<BackupResult> {
    logger.info(`Database backup started (source: ${triggerSource}, user: ${userId}, ip: ${ip})`);

    let runRecordId: mongoose.Types.ObjectId | null = null;
    if (mongoose.connection.readyState === 1) {
      try {
        const createdRun = await BackupRun.create({
          backupId: runPlaceholderId,
          triggerSource,
          triggeredBy: userId,
          status: "RUNNING",
          executionWindowId,
          storePrefix: getStoreBackupPrefix(),
          encrypted: Boolean((env.BACKUP_ENCRYPTION_KEY || "").trim()),
          r2Uploaded: false,
          startedAt: new Date(),
        });
        runRecordId = createdRun._id as mongoose.Types.ObjectId;
      } catch (runErr) {
        logger.warn(`Could not create BackupRun record: ${(runErr as Error).message}`);
      }
    }

    const renewalTimer = setInterval(() => {
      void this.renewDistributedLock(ownerId);
    }, LOCK_RENEWAL_INTERVAL_MS);
    renewalTimer.unref?.();

    try {
      const result = await runBackupDetailed();

      let uploadInfo: { archiveKey?: string } = {};
      if (isBackupStorageConfigured()) {
        uploadInfo = await uploadBackupToR2(result.archivePath);
      }

      if (runRecordId && mongoose.connection.readyState === 1) {
        await BackupRun.updateOne(
          { _id: runRecordId },
          {
            $set: {
              backupId: result.backupId,
              status: "COMPLETED",
              storePrefix: result.storePrefix,
              sourceDb: result.sourceDb,
              filename: result.filename,
              sizeBytes: result.fileSizeBytes,
              sha256: result.sha256,
              plaintextSha256: result.plaintextSha256,
              encrypted: result.encrypted,
              r2Uploaded: isBackupStorageConfigured(),
              r2Key: uploadInfo.archiveKey,
              totalDocuments: result.totalDocuments,
              collectionsCount: result.collectionsCount,
              durationMs: result.durationMs,
              finishedAt: new Date(),
            },
          },
        );
      }

      if (mongoose.connection.readyState === 1) {
        try {
          const resolvedUserId = mongoose.Types.ObjectId.isValid(userId)
            ? userId
            : (await User.findOne({ role: "SUPER_ADMIN" }).select("_id").lean())?._id;
          if (resolvedUserId) {
            await AuditLog.create({
              userId: resolvedUserId,
              actorRole: "SUPER_ADMIN",
              action: "SUPER_ADMIN_BACKUP_TRIGGER",
              entity: "DATABASE_BACKUP",
              entityId: result.backupId,
              details: {
                backupId: result.backupId,
                filename: result.filename,
                triggerSource,
                sha256: result.sha256,
                encrypted: result.encrypted,
                fileSizeBytes: result.fileSizeBytes,
                totalDocuments: result.totalDocuments,
                collectionsCount: result.collectionsCount,
                r2Uploaded: isBackupStorageConfigured(),
                r2Key: uploadInfo.archiveKey,
              },
              ipAddress: ip,
            });
          }
        } catch (auditErr) {
          logger.error(`Failed to record AuditLog for backup trigger: ${(auditErr as Error).message}`);
        }
      }

      return result;
    } catch (err) {
      const errMsg = (err as Error).message || "Unknown backup error";
      if (runRecordId && mongoose.connection.readyState === 1) {
        await BackupRun.updateOne(
          { _id: runRecordId },
          {
            $set: {
              status: "FAILED",
              errorMessage: errMsg,
              finishedAt: new Date(),
            },
          },
        ).catch(() => undefined);
      }
      await notifyBackupFailure(triggerSource, errMsg);
      throw err;
    } finally {
      clearInterval(renewalTimer);
      isBackupRunningLocal = false;
      await this.releaseDistributedLock(ownerId);
    }
  }
}

export default BackupService;
