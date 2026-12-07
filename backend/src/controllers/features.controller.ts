// backend/src/controllers/features.controller.ts
// Handles feature state queries and Super Admin toggle operations.

import { Request, Response } from "express";
import {
  FEATURE_REGISTRY,
  getAllFeatureStates,
  setFeatureState,
  FeatureKey,
} from "../config/features";
import { createAuditLog } from "../utils/auditLog";
import logger from "../utils/logger";
import { updateExtensionSettings } from "./settings.controller";

const extensionByFeature: Record<string, string> = {
  FEATURE_WHATSAPP_CHAT: "whatsapp-business",
  FEATURE_WHATSAPP_NOTIFICATIONS: "whatsapp-business",
  FEATURE_POSTBUS_SHIPPING: "postbus-india-post",
  FEATURE_B2B_TAX_INVOICE: "b2b-tax-invoice",
  FEATURE_ANNOUNCEMENT_BAR: "announcement-bar",
  FEATURE_PINCODE_COD_GUARD: "pincode-cod-guard",
  FEATURE_GIFT_ORDER_NOTES: "gift-order-notes",
};
const adjustableFeatures = new Set([
  "FEATURE_COUPONS", "FEATURE_COD", "FEATURE_PAYMENT_QR", "FEATURE_PURCHASE_SURVEY",
  "FEATURE_REVIEWS", "FEATURE_FESTIVE_THEME",
]);

/**
 * GET /api/settings/features
 * Public client endpoint: returns a boolean map of all features
 * so the frontend UI can conditionally show/hide components.
 */
export const getPublicFeatures = async (_req: Request, res: Response) => {
  try {
    const states = await getAllFeatureStates();
    res.json(states);
  } catch (err: any) {
    logger.error("getPublicFeatures error", err);
    res.status(500).json({ message: "Failed to load features" });
  }
};

/**
 * GET /api/super-admin/features
 * Super Admin endpoint: returns detailed feature definitions alongside their current states.
 */
export const getSuperAdminFeatures = async (_req: Request, res: Response) => {
  try {
    const states = await getAllFeatureStates();
    const manifest = Object.entries(FEATURE_REGISTRY).map(([key, def]) => ({
      key,
      name: def.name,
      category: def.category,
      description: def.description,
      default: def.default,
      isAddon: "isAddon" in def ? def.isAddon : false,
      extensionId: extensionByFeature[key] ?? null,
      adjustable: adjustableFeatures.has(key) || Boolean(extensionByFeature[key]),
      isEnabled: states[key] ?? def.default,
    }));

    res.json(manifest);
  } catch (err: any) {
    logger.error("getSuperAdminFeatures error", err);
    res.status(500).json({ message: "Failed to load super admin feature manifest" });
  }
};

/**
 * PATCH /api/super-admin/features/:key
 * Super Admin endpoint: toggles a feature on or off.
 */
export const toggleSuperAdminFeature = async (req: Request, res: Response) => {
  try {
    const rawKey = req.params.key;
    const key = Array.isArray(rawKey) ? rawKey[0] : String(rawKey || "");
    const { isEnabled } = req.body as { isEnabled?: boolean };

    if (!Object.prototype.hasOwnProperty.call(FEATURE_REGISTRY, key)) {
      return res.status(400).json({ message: `Unknown feature key: ${key}` });
    }

    if (typeof isEnabled !== "boolean") {
      return res.status(400).json({ message: "isEnabled must be a boolean" });
    }

    if (key === "FEATURE_WHATSAPP_CHAT" || key === "FEATURE_WHATSAPP_NOTIFICATIONS") {
      req.body = key === "FEATURE_WHATSAPP_CHAT"
        ? { featureWhatsappChat: isEnabled }
        : { featureWhatsappNotifications: isEnabled };
      return updateExtensionSettings(req, res);
    }
    if (extensionByFeature[key]) {
      req.body = { extensionId: extensionByFeature[key], active: isEnabled };
      return updateExtensionSettings(req, res);
    }

    const updatedState = await setFeatureState(key, isEnabled);

    await createAuditLog({
      req,
      action: "TOGGLE_FEATURE",
      entity: "FeatureFlag",
      entityId: key,
      details: { key, isEnabled: updatedState },
    });

    res.json({
      message: `Feature '${FEATURE_REGISTRY[key as FeatureKey].name}' ${updatedState ? "enabled" : "disabled"}.`,
      key,
      isEnabled: updatedState,
    });
  } catch (err: any) {
    logger.error("toggleSuperAdminFeature error", err);
    res.status(500).json({ message: "Failed to update feature state" });
  }
};
