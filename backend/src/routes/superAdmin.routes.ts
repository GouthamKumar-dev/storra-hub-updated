// src/routes/superAdmin.routes.ts
// Routes exclusive to SUPER_ADMIN.

import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { superAdminMiddleware } from "../middleware/superAdmin.middleware";
import { getSuperAdminSummary, getAdminUser } from "../controllers/superAdmin.controller";
import { getHealthCheck, getSystemLogs } from "../controllers/systemHealth.controller";
import { getSuperAdminFeatures, toggleSuperAdminFeature } from "../controllers/features.controller";
import {
  getBackups,
  getBackupDetails,
  getBackupDownloadUrl,
  triggerManualBackup,
} from "../controllers/backup.controller";

const router = Router();

// ── Super Admin Dashboard
router.get("/summary", authMiddleware, superAdminMiddleware, getSuperAdminSummary);

// ── Admin User Info
router.get("/admin-user", authMiddleware, superAdminMiddleware, getAdminUser);

// ── Monitoring: health, centralized logs (Super Admin only) ────────────────
router.get("/health", authMiddleware, superAdminMiddleware, getHealthCheck);
router.get("/logs", authMiddleware, superAdminMiddleware, getSystemLogs);

// ── Database Backup & Disaster Recovery (Super Admin only) ──────────────────
router.get("/backups", authMiddleware, superAdminMiddleware, getBackups);
router.get("/backups/:backupId", authMiddleware, superAdminMiddleware, getBackupDetails);
router.get("/backups/:backupId/download", authMiddleware, superAdminMiddleware, getBackupDownloadUrl);
router.post("/backups/trigger", authMiddleware, superAdminMiddleware, triggerManualBackup);

// ── Feature Matrix Management (Super Admin only) ──────────────────────────
router.get("/features", authMiddleware, superAdminMiddleware, getSuperAdminFeatures);
router.patch("/features/:key", authMiddleware, superAdminMiddleware, toggleSuperAdminFeature);

export default router;
