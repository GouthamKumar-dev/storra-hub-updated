// backend/src/extensions/announcement-bar/config.ts
import mongoose from "mongoose";
import { AppSetting } from "../../models/mongoose";
import { AnnouncementBarConfig } from "./types";

export const ANNOUNCEMENT_EXTENSION_ID = "announcement-bar";
export const ANNOUNCEMENT_CONFIG_KEY = "ANNOUNCEMENT_BAR_CONFIG";

export const DEFAULT_ANNOUNCEMENT_CONFIG: AnnouncementBarConfig = {
  message: "Free shipping on orders above ₹999 — Limited time offer!",
  badgeText: "OFFER",
  ctaLabel: "Shop Now",
  ctaHref: "/products",
  couponCode: "",
  backgroundColor: "#0f172a",
  textColor: "#ffffff",
  endsAt: "",
  dismissible: true,
};

export const getAnnouncementBarConfig = async (): Promise<AnnouncementBarConfig> => {
  if (mongoose.connection.readyState !== 1) {
    return { ...DEFAULT_ANNOUNCEMENT_CONFIG };
  }

  const row = await AppSetting.findOne({ key: ANNOUNCEMENT_CONFIG_KEY }).lean();
  const saved = (row?.value && typeof row.value === "object" ? row.value : {}) as Record<string, any>;

  return {
    message: String(saved.message ?? DEFAULT_ANNOUNCEMENT_CONFIG.message).trim(),
    badgeText: String(saved.badgeText ?? DEFAULT_ANNOUNCEMENT_CONFIG.badgeText).trim(),
    ctaLabel: String(saved.ctaLabel ?? DEFAULT_ANNOUNCEMENT_CONFIG.ctaLabel).trim(),
    ctaHref: String(saved.ctaHref ?? DEFAULT_ANNOUNCEMENT_CONFIG.ctaHref).trim() || "/products",
    couponCode: String(saved.couponCode ?? "").trim().toUpperCase(),
    backgroundColor: String(saved.backgroundColor ?? DEFAULT_ANNOUNCEMENT_CONFIG.backgroundColor).trim() || "#0f172a",
    textColor: String(saved.textColor ?? DEFAULT_ANNOUNCEMENT_CONFIG.textColor).trim() || "#ffffff",
    endsAt: String(saved.endsAt ?? "").trim(),
    dismissible: saved.dismissible !== false,
  };
};
