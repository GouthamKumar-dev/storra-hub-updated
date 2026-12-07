// src/routes/superAdmin.routes.ts
// Routes exclusive to SUPER_ADMIN.

import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { superAdminMiddleware } from "../middleware/superAdmin.middleware";
import { getSuperAdminSummary, getAdminUser } from "../controllers/superAdmin.controller";
import { getHealthCheck, getSystemLogs } from "../controllers/systemHealth.controller";
import { getSuperAdminFeatures, toggleSuperAdminFeature } from "../controllers/features.controller";
import { downloadManualBackup, getManualBackup, startManualBackup } from "../controllers/manualBackup.controller";

const router = Router();

// ── Super Admin Dashboard
router.get("/summary", authMiddleware, superAdminMiddleware, getSuperAdminSummary);

// ── Admin User Info
router.get("/admin-user", authMiddleware, superAdminMiddleware, getAdminUser);

// ── Monitoring: health, centralized logs (Super Admin only) ────────────────
router.get("/health", authMiddleware, superAdminMiddleware, getHealthCheck);
router.get("/logs", authMiddleware, superAdminMiddleware, getSystemLogs);
router.get("/backup", authMiddleware, superAdminMiddleware, getManualBackup);
router.post("/backup", authMiddleware, superAdminMiddleware, startManualBackup);
router.get("/backup/download", authMiddleware, superAdminMiddleware, downloadManualBackup);

// ── Feature Matrix Management (Super Admin only) ──────────────────────────
router.get("/features", authMiddleware, superAdminMiddleware, getSuperAdminFeatures);
router.patch("/features/:key", authMiddleware, superAdminMiddleware, toggleSuperAdminFeature);

export default router;
