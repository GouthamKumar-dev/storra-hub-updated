import { createHash, randomUUID } from "node:crypto";
import { mkdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Request, Response, NextFunction } from "express";
import type { Db } from "mongodb";
import mongoose from "mongoose";
import { env } from "../config/env";
import { User } from "../models/mongoose";
import { runBackup } from "../services/storeBackup.cjs";
import { createAuditLog } from "../utils/auditLog";
import logger from "../utils/logger";
import { backupR2Configuration } from "../services/backupConfig";

const collectionName = "manualbackupjobs";
const recordId = "manual-backup";
const backupTimeout = 30 * 60 * 1000;

interface BackupJob {
  id: string;
  status: "running" | "completed" | "failed";
  expiresAt: Date;
}

interface CompletedBackup {
  id: string;
  filename: string;
  completedAt: Date;
  r2Uploaded?: boolean;
}

interface BackupRecord {
  _id: typeof recordId;
  job: BackupJob;
  latest?: CompletedBackup;
}

function backupDirectory(db: Db, id: string) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)) {
    throw new Error("Invalid backup job ID");
  }
  const { srvHost, hosts } = db.client.options;
  const cluster = srvHost || hosts.map(String).sort().join(",");
  const store = createHash("sha256").update(cluster).update("\0").update(db.databaseName).digest("hex").slice(0, 16);
  return path.join(tmpdir(), `storra-backup-${store}-${id}`);
}

async function availableArchive(db: Db, backup?: CompletedBackup) {
  if (!backup || !/^backup_[a-z0-9_-]+\.ndjson\.gz$/i.test(backup.filename)) return null;
  const archive = path.join(backupDirectory(db, backup.id), backup.filename);
  const file = await stat(archive).catch(() => null);
  return file?.isFile() ? archive : null;
}

async function removeArchive(db: Db, id: string) {
  try {
    await rm(backupDirectory(db, id), { recursive: true, force: true });
  } catch (error) {
    logger.warn("Could not remove obsolete manual backup", { error });
  }
}

async function performBackup(db: Db, job: BackupJob, previous: BackupRecord | null, r2Config: ReturnType<typeof backupR2Configuration>) {
  const jobs = db.collection<BackupRecord>(collectionName);
  const filter = { _id: recordId, "job.id": job.id } as const;
  try {
    const directory = backupDirectory(db, job.id);
    await mkdir(directory, { mode: 0o700 });
    const result = await runBackup({
      db,
      out: directory,
      ...(r2Config || { store: env.STORE_NAME.trim() || db.databaseName }),
      uploadR2: Boolean(r2Config),
      signal: AbortSignal.timeout(backupTimeout),
      skipCollections: [collectionName, "scheduledbackuplocks"],
    });
    const latest = { id: job.id, filename: result.archiveFilename, completedAt: new Date(), r2Uploaded: result.r2Uploaded };
    const saved = await jobs.updateOne(filter, {
      $set: { "job.status": "completed", latest },
    });
    if (!saved.matchedCount) {
      await removeArchive(db, job.id);
      return;
    }
    if (previous?.latest) await removeArchive(db, previous.latest.id);
    if (previous?.job.status === "running") await removeArchive(db, previous.job.id);
  } catch (error) {
    logger.error("Manual database backup failed", { error });
    await removeArchive(db, job.id);
    await jobs.updateOne(filter, { $set: { "job.status": "failed" } }).catch((statusError) => {
      logger.error("Could not record manual backup failure", { error: statusError });
    });
  }
}

async function getStoreDatabase(req: Request, res: Response) {
  res.set("Cache-Control", "no-store");
  const db = mongoose.connection.db;
  if (!db || mongoose.connection.readyState !== 1) {
    res.status(503).json({ message: "The store database is unavailable." });
    return;
  }
  const userId = req.user?.id;
  if (!mongoose.isObjectIdOrHexString(userId) || !(await User.exists({ _id: userId, role: "SUPER_ADMIN" }))) {
    res.status(403).json({ message: "Super Admin privileges for this store are required." });
    return;
  }
  return db;
}

export async function getManualBackup(req: Request, res: Response) {
  const db = await getStoreDatabase(req, res);
  if (!db) return;
  const record = await db.collection<BackupRecord>(collectionName).findOne({ _id: recordId });
  const job = record?.job;
  const interrupted = job?.status === "running" && job.expiresAt.getTime() <= Date.now();
  let r2Configuration: "ready" | "not_configured" | "invalid";
  try { r2Configuration = backupR2Configuration() ? "ready" : "not_configured"; }
  catch { r2Configuration = "invalid"; }
  const scheduled = await db.collection("scheduledbackuplocks").findOne({ _id: "daily-status" as any });
  const scheduledInterrupted = scheduled?.status === "running" && scheduled.startedAt && new Date(scheduled.startedAt).getTime() + 60 * 60 * 1000 <= Date.now();
  res.json({
    status: interrupted ? "failed" : job?.status ?? "idle",
    completedAt: record?.latest?.completedAt ?? null,
    downloadAvailable: Boolean(await availableArchive(db, record?.latest)),
    r2Uploaded: record?.latest?.r2Uploaded ?? false,
    r2Configuration,
    schedule: { enabled: env.BACKUP_SCHEDULE_ENABLED === "true", timezone: env.BACKUP_TIMEZONE,
      status: scheduledInterrupted ? "failed" : scheduled?.status ?? "idle", completedAt: scheduled?.completedAt ?? null },
  });
}

export async function startManualBackup(req: Request, res: Response) {
  const db = await getStoreDatabase(req, res);
  if (!db) return;
  let r2Config: ReturnType<typeof backupR2Configuration>;
  try { r2Config = backupR2Configuration(); }
  catch { res.status(503).json({ message: "R2 backup configuration is incomplete or invalid. Check server settings." }); return; }
  const now = new Date();
  const job: BackupJob = {
    id: randomUUID(),
    status: "running",
    expiresAt: new Date(now.getTime() + backupTimeout + 60_000),
  };
  const jobs = db.collection<BackupRecord>(collectionName);
  try {
    // A competing upsert on the same ID fails while a job holds the lease.
    const previous = await jobs.findOneAndUpdate(
      {
        _id: recordId,
        $or: [{ "job.status": { $ne: "running" } }, { "job.expiresAt": { $lte: now } }],
      },
      { $set: { job } },
      { upsert: true, returnDocument: "before" },
    );
    void performBackup(db, job, previous, r2Config);
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === 11000) {
      res.status(409).json({ message: "A manual backup is already running." });
      return;
    }
    throw error;
  }

  void createAuditLog({ req, action: "START_MANUAL_BACKUP", entity: "DatabaseBackup", entityId: job.id });
  res.sendStatus(202);
}

export async function downloadManualBackup(req: Request, res: Response, next: NextFunction) {
  const db = await getStoreDatabase(req, res);
  if (!db) return;
  const record = await db.collection<BackupRecord>(collectionName).findOne({ _id: recordId });
  const archive = await availableArchive(db, record?.latest);
  if (!archive) {
    res.status(404).json({ message: "The archive is no longer available. Run a new manual backup." });
    return;
  }
  res.download(archive, path.basename(archive), { cacheControl: false }, (error) => {
    if (error) next(error);
  });
}
