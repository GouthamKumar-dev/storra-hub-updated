import { Request, Response } from "express";
import {
  getBackups,
  getBackupDetails,
  getBackupDownloadUrl,
  triggerManualBackup,
} from "./backup.controller";
import { BackupService } from "../services/backup.service";
import * as backupStorage from "../config/backupStorage";

jest.mock("../services/backup.service");
jest.mock("../config/backupStorage");

const mockRequest = (overrides: Partial<Request> = {}): Request =>
  ({
    params: {},
    query: {},
    body: {},
    headers: {},
    ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" },
    user: { id: "user_super_admin_1", role: "SUPER_ADMIN" },
    ...overrides,
  } as unknown as Request);

const mockResponse = () => {
  const res: Partial<Response> = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
};

describe("Backup Controller - Super Admin Endpoints", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (backupStorage.getStoreBackupPrefix as jest.Mock).mockReturnValue("backups/storra/");
  });

  describe("GET /api/super-admin/backups (getBackups)", () => {
    it("returns list of backups and run telemetry with 200 OK", async () => {
      const mockList = [
        {
          backupId: "backup_2026-11-30T06-00-00",
          filename: "backup_2026-11-30T06-00-00.ndjson.gz.enc",
          sizeBytes: 1048576,
          sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
          encrypted: true,
          createdAt: "2026-11-30T06:00:00.000Z",
          storageLocation: "r2",
          totalDocuments: 1500,
          collectionsCount: 25,
        },
      ];

      (BackupService.listBackups as jest.Mock).mockResolvedValue(mockList);
      (BackupService.getRecentRuns as jest.Mock).mockResolvedValue([]);
      (BackupService.isRunningAsync as jest.Mock).mockResolvedValue(false);
      (backupStorage.isBackupStorageConfigured as jest.Mock).mockReturnValue(true);

      const req = mockRequest();
      const res = mockResponse();

      await getBackups(req, res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          count: 1,
          backups: mockList,
          recentRuns: [],
          r2Configured: true,
          storePrefix: "backups/storra/",
          retentionMaxCopies: 7,
          isRunning: false,
        }),
      );
    });

    it("handles service errors gracefully with 500 status", async () => {
      (BackupService.listBackups as jest.Mock).mockRejectedValue(new Error("R2 connection timeout"));
      (BackupService.getRecentRuns as jest.Mock).mockResolvedValue([]);
      (BackupService.isRunningAsync as jest.Mock).mockResolvedValue(false);

      const req = mockRequest();
      const res = mockResponse();

      await getBackups(req, res);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: "R2 connection timeout",
        }),
      );
    });
  });

  describe("GET /api/super-admin/backups/:backupId (getBackupDetails)", () => {
    it("returns backup metadata manifest with 200 OK", async () => {
      const mockManifest = {
        backupId: "backup_2026-11-30T06-00-00",
        sourceDb: "storra",
        sha256: "abc123sha",
        encrypted: true,
        collections: [{ name: "users", documentCount: 50, indexCount: 3 }],
      };

      (BackupService.getBackupDetails as jest.Mock).mockResolvedValue(mockManifest);

      const req = mockRequest({ params: { backupId: "backup_2026-11-30T06-00-00" } });
      const res = mockResponse();

      await getBackupDetails(req, res);

      expect(res.json).toHaveBeenCalledWith({
        success: true,
        details: mockManifest,
      });
    });

    it("returns 404 when manifest is not found", async () => {
      (BackupService.getBackupDetails as jest.Mock).mockRejectedValue(new Error("Manifest not found"));

      const req = mockRequest({ params: { backupId: "non_existent_backup" } });
      const res = mockResponse();

      await getBackupDetails(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
        }),
      );
    });
  });

  describe("GET /api/super-admin/backups/:backupId/download (getBackupDownloadUrl)", () => {
    it("returns 15-minute presigned download URL for Super Admin", async () => {
      const downloadPayload = {
        downloadUrl: "https://storra-backup.r2.cloudflarestorage.com/backups/storra/backup_123.ndjson.gz?X-Amz-Signature=xyz",
        filename: "backup_123.ndjson.gz",
        sha256: "abc123sha",
        encrypted: false,
        expiresInSeconds: 900,
      };

      (BackupService.getDownloadUrl as jest.Mock).mockResolvedValue(downloadPayload);

      const req = mockRequest({ params: { backupId: "backup_123" } });
      const res = mockResponse();

      await getBackupDownloadUrl(req, res);

      expect(BackupService.getDownloadUrl).toHaveBeenCalledWith(
        "backup_123",
        "user_super_admin_1",
        "127.0.0.1",
      );
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        ...downloadPayload,
      });
    });
  });

  describe("POST /api/super-admin/backups/trigger (triggerManualBackup)", () => {
    it("enforces distributed lock: returns 409 Conflict if backup is already running", async () => {
      (BackupService.isRunningAsync as jest.Mock).mockResolvedValue(true);

      const req = mockRequest();
      const res = mockResponse();

      await triggerManualBackup(req, res);

      expect(res.status).toHaveBeenCalledWith(409);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          message: expect.stringContaining("already running"),
        }),
      );
    });

    it("starts background backup under distributed lock and returns 202 Accepted", async () => {
      (BackupService.isRunningAsync as jest.Mock).mockResolvedValue(false);
      (BackupService.startBackupAsync as jest.Mock).mockResolvedValue({
        runId: "pending_1796810000_abc123",
        executionWindowId: "2026-12-09",
      });

      const req = mockRequest();
      const res = mockResponse();

      await triggerManualBackup(req, res);

      expect(BackupService.startBackupAsync).toHaveBeenCalledWith(
        "user_super_admin_1",
        "127.0.0.1",
        "manual_ui",
      );
      expect(res.status).toHaveBeenCalledWith(202);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          runId: "pending_1796810000_abc123",
          executionWindowId: "2026-12-09",
          status: "RUNNING",
        }),
      );
    });
  });
});
