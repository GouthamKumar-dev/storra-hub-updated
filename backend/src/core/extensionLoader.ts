// backend/src/core/extensionLoader.ts
// Dynamic extension bootloader driven by ENABLED_EXTENSIONS configuration.
// Initializes active modules and sets the active whitelist in SafeHookRegistry.

import mongoose from "mongoose";
import { Express } from "express";
import { StorraExtension } from "./types";
import { hooks } from "./hooks";
import logger from "../utils/logger";
import { isFeatureEnabled } from "../config/features";
import { AppSetting } from "../models/mongoose";
import { SampleAlertsExtension } from "../extensions/sample-custom-alerts";
import { B2bTaxInvoiceExtension } from "../extensions/b2b-tax-invoice";
import { WhatsappBusinessExtension } from "../extensions/whatsapp-business";
import { PostBusExtension } from "../extensions/postbus-india-post";
import { AnnouncementBarExtension } from "../extensions/announcement-bar";
import { PincodeCodGuardExtension } from "../extensions/pincode-cod-guard";
import { GiftOrderNotesExtension } from "../extensions/gift-order-notes";

/**
 * Registry of all available extensions in the single codebase.
 * New bespoke modules (extensions/<feature-name>) register here.
 */
const AVAILABLE_EXTENSIONS: Record<string, StorraExtension> = {
  "whatsapp-business": WhatsappBusinessExtension,
  "b2b-tax-invoice": B2bTaxInvoiceExtension,
  "sample-custom-alerts": SampleAlertsExtension,
  "postbus-india-post": PostBusExtension,
  "announcement-bar": AnnouncementBarExtension,
  "pincode-cod-guard": PincodeCodGuardExtension,
  "gift-order-notes": GiftOrderNotesExtension,
};

const initializedExtensions = new Set<string>();

export interface ExtensionSummary {
  id: string;
  name: string;
  version: string;
  description: string;
  mountPath: string | null;
  active: boolean;
}

export const registerExtension = (ext: StorraExtension): void => {
  AVAILABLE_EXTENSIONS[ext.id] = ext;
};

export const listRegisteredExtensions = (): ExtensionSummary[] => {
  return Object.values(AVAILABLE_EXTENSIONS).map((ext) => ({
    id: ext.id,
    name: ext.name,
    version: ext.version,
    description: ext.description || "",
    mountPath: ext.mountPath || null,
    active: hooks.isExtensionActive(ext.id),
  }));
};

export async function ensureExtensionInitialized(id: string): Promise<boolean> {
  const normalized = id.trim().toLowerCase();
  const ext = AVAILABLE_EXTENSIONS[normalized];
  if (!ext) {
    logger.warn(`⚠️ Configured extension [${normalized}] is not registered in AVAILABLE_EXTENSIONS.`);
    return false;
  }
  if (initializedExtensions.has(normalized)) {
    return true;
  }
  try {
    await ext.init({});
    initializedExtensions.add(normalized);
    logger.info(`✅ Extension initialized: [${ext.id}] v${ext.version}`);
    return true;
  } catch (err) {
    logger.error(`❌ Failed to initialize extension [${normalized}]:`, err);
    return false;
  }
}

export const activateExtensionRuntime = async (id: string, active: boolean): Promise<boolean> => {
  const normalized = id.trim().toLowerCase();
  if (!AVAILABLE_EXTENSIONS[normalized]) {
    return false;
  }
  if (active) {
    const ok = await ensureExtensionInitialized(normalized);
    if (!ok) return false;
  }
  hooks.setExtensionActive(normalized, active);
  return true;
};

/**
 * Mounts optional extension routers onto Express before the SPA catch-all fallback.
 * Individual extension routers enforce their own active-extension guard at runtime.
 */
export const mountExtensionRoutes = (app: Express): void => {
  for (const ext of Object.values(AVAILABLE_EXTENSIONS)) {
    if (ext.router) {
      const mountPath = ext.mountPath || `/api/extensions/${ext.id}`;
      app.use(mountPath, ext.router);
    }
  }
};

/**
 * Bootstraps all active extensions for this specific store deployment.
 * Reads comma-separated list from ENABLED_EXTENSIONS env variable and dynamic AppSetting toggles.
 */
export const initExtensions = async (): Promise<void> => {
  let configured: string[] = (process.env.ENABLED_EXTENSIONS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (mongoose.connection.readyState === 1) {
    try {
      const dbSetting = await AppSetting.findOne({ key: "ENABLED_EXTENSIONS" }).lean();
      if (dbSetting && dbSetting.value !== undefined) {
        configured = Array.isArray(dbSetting.value)
          ? dbSetting.value.map((s: any) => String(s).trim().toLowerCase()).filter(Boolean)
          : String(dbSetting.value)
              .split(",")
              .map((s) => s.trim().toLowerCase())
              .filter(Boolean);
      }
    } catch (err) {
      logger.warn("⚠️ Could not read ENABLED_EXTENSIONS from AppSetting:", err);
    }
  }

  const featureToExt: Array<[string, string]> = [
    ["FEATURE_POSTBUS_SHIPPING", "postbus-india-post"],
    ["FEATURE_WHATSAPP_CHAT", "whatsapp-business"],
    ["FEATURE_WHATSAPP_NOTIFICATIONS", "whatsapp-business"],
    ["FEATURE_B2B_TAX_INVOICE", "b2b-tax-invoice"],
    ["FEATURE_ANNOUNCEMENT_BAR", "announcement-bar"],
    ["FEATURE_PINCODE_COD_GUARD", "pincode-cod-guard"],
    ["FEATURE_GIFT_ORDER_NOTES", "gift-order-notes"],
  ];
  for (const [featureKey, extId] of featureToExt) {
    if (await isFeatureEnabled(featureKey)) {
      configured.push(extId);
    }
  }

  const activeIds = Array.from(new Set(configured));

  if (activeIds.length === 0) {
    hooks.setActiveExtensions([]);
    logger.info("🔌 Extensions: Running 100% Core Engine (no custom extensions active)");
    return;
  }

  logger.info(`🔌 Extensions configured: [${activeIds.join(", ")}]`);

  const activeSuccessful: string[] = [];
  for (const id of activeIds) {
    if (await ensureExtensionInitialized(id)) {
      activeSuccessful.push(id);
    }
  }

  // Set whitelist only for successfully initialized extensions
  hooks.setActiveExtensions(activeSuccessful);
};
