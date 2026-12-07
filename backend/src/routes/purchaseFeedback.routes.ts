import { Router } from "express";
import {
  getSurveyConfig,
  submitFeedback,
  getAdminFeedbackList,
  updateSurveyConfig,
  deleteFeedbackEntry,
} from "../controllers/purchaseFeedback.controller";
import { authMiddleware, optionalAuthMiddleware } from "../middleware/auth.middleware";
import { adminOrStaff } from "../middleware/staffPermission.middleware";
import { requireFeature } from "../middleware/featureGate.middleware";

const router = Router();

// Public / Storefront routes (gated by FEATURE_PURCHASE_SURVEY)
router.get("/config", requireFeature("FEATURE_PURCHASE_SURVEY"), getSurveyConfig);
router.post("/", requireFeature("FEATURE_PURCHASE_SURVEY"), optionalAuthMiddleware, submitFeedback);

// Admin & Staff routes
router.get(
  "/admin",
  authMiddleware,
  adminOrStaff(["ANALYTICS_VIEW", "SETTINGS_VIEW", "ORDER_VIEW"]),
  getAdminFeedbackList
);
router.put(
  "/config",
  authMiddleware,
  adminOrStaff(["SETTINGS_EDIT", "ANALYTICS_VIEW"]),
  updateSurveyConfig
);
router.delete(
  "/:id",
  authMiddleware,
  adminOrStaff(["SETTINGS_EDIT", "ANALYTICS_VIEW"]),
  deleteFeedbackEntry
);

export default router;
