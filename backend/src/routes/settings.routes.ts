import { Router } from "express";
import {
  getWarehouseSettings,
  updateWarehouseSettings,
  getShippingConfig,
  updateShippingConfig,
  getTrackingPartnerSettings,
  updateTrackingPartnerSettings,
  deleteTrackingPartner,
  getPaymentGatewaySettings,
  updatePaymentGatewaySettings,
  getPublicStoreSettings,
  getExtensionSettings,
  updateExtensionSettings,
  getExtensionEvents,
} from "../controllers/settings.controller";
import { getPublicFeatures } from "../controllers/features.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { adminOrStaff } from "../middleware/staffPermission.middleware";
import { adminMiddleware } from "../middleware/admin.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  updateWarehouseSettingsSchema,
  updateShippingConfigSchema,
  updateTrackingPartnerSettingsSchema,
  updatePaymentGatewaySettingsSchema,
} from "../schemas/settings.schema";

const router = Router();

// Payment Gateway Configuration (Admin & Super Admin only)
router.get("/payment-gateway", authMiddleware, adminMiddleware, getPaymentGatewaySettings);
router.put("/payment-gateway", authMiddleware, adminMiddleware, validate(updatePaymentGatewaySettingsSchema), updatePaymentGatewaySettings);

// Dedicated Extension Management (Admin, Super Admin, or authorized Staff)
router.get("/extensions", authMiddleware, adminOrStaff(["EXTENSIONS_VIEW", "EXTENSIONS_MANAGE"]), getExtensionSettings);
router.put("/extensions", authMiddleware, adminOrStaff("EXTENSIONS_MANAGE"), updateExtensionSettings);
router.get("/extensions/events", authMiddleware, adminOrStaff(["EXTENSIONS_VIEW", "EXTENSIONS_MANAGE"]), getExtensionEvents);

// Warehouse location
router.get("/warehouse", authMiddleware, adminOrStaff("SETTINGS_VIEW"), getWarehouseSettings);
router.put("/warehouse", authMiddleware, adminOrStaff("SETTINGS_EDIT"), validate(updateWarehouseSettingsSchema), updateWarehouseSettings);

// Shipping rate configuration
router.get("/shipping-config", authMiddleware, adminOrStaff("SETTINGS_VIEW"), getShippingConfig);
router.put("/shipping-config", authMiddleware, adminOrStaff("SETTINGS_EDIT"), validate(updateShippingConfigSchema), updateShippingConfig);

// Customer tracking delivery partner settings
router.get("/tracking-partners", getTrackingPartnerSettings); // Public for navbar & tracking modal
router.put("/tracking-partners", authMiddleware, adminOrStaff("SETTINGS_EDIT"), validate(updateTrackingPartnerSettingsSchema), updateTrackingPartnerSettings);
router.delete("/tracking-partners/:partnerName", authMiddleware, adminOrStaff("SETTINGS_EDIT"), deleteTrackingPartner);

// Public store feature flags & theme/branding settings
router.get("/features", getPublicFeatures);
router.get("/public", getPublicStoreSettings);

export default router;
