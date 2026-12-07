// backend/src/extensions/postbus-india-post/config.ts
// Runtime resolver for PostBus credentials & shipping automation preferences.
// Reads MongoDB AppSetting.POSTBUS_CONFIG first, falling back to environment variables.

import mongoose from "mongoose";
import { AppSetting } from "../../models/mongoose";
import { PostBusExtensionConfig } from "./types";

export const POSTBUS_EXTENSION_ID = "postbus-india-post";
export const POSTBUS_CONFIG_KEY = "POSTBUS_CONFIG";
export const DEFAULT_POSTBUS_API_URL = "https://www.postbus.in/api/merchant/v1";

export async function getPostBusConfig(): Promise<PostBusExtensionConfig> {
  let dbCfg: Partial<PostBusExtensionConfig> = {};
  try {
    if (mongoose.connection.readyState === 1) {
      const row = await AppSetting.findOne({ key: POSTBUS_CONFIG_KEY }).lean();
      if (row?.value && typeof row.value === "object") {
        dbCfg = row.value as Partial<PostBusExtensionConfig>;
      }
    }
  } catch {
    // DB unavailable during unit tests or early boot — fall back to env vars cleanly
  }

  return {
    apiKey: String(dbCfg.apiKey || process.env.POSTBUS_API_KEY || "").trim(),
    apiUrl: String(dbCfg.apiUrl || process.env.POSTBUS_API_URL || DEFAULT_POSTBUS_API_URL)
      .trim()
      .replace(/\/+$/, ""),
    webhookSecret: String(dbCfg.webhookSecret || process.env.POSTBUS_WEBHOOK_SECRET || "").trim(),
    autoSyncOnConfirm:
      dbCfg.autoSyncOnConfirm !== undefined
        ? Boolean(dbCfg.autoSyncOnConfirm)
        : String(process.env.POSTBUS_AUTO_SYNC || "true").toLowerCase() !== "false",
    autoBookOnConfirm:
      dbCfg.autoBookOnConfirm !== undefined
        ? Boolean(dbCfg.autoBookOnConfirm)
        : String(process.env.POSTBUS_AUTO_BOOK || "false").toLowerCase() === "true",
    defaultWeightGrams: Math.max(1, Number(dbCfg.defaultWeightGrams || process.env.POSTBUS_DEFAULT_WEIGHT_GRAMS || 500)),
    defaultServiceCode: String(dbCfg.defaultServiceCode || process.env.POSTBUS_SERVICE_CODE || "").trim() || undefined,
  };
}

export function maskSecret(secret?: string): string {
  if (!secret) return "";
  if (secret.length <= 6) return "••••";
  return `••••${secret.slice(-4)}`;
}
