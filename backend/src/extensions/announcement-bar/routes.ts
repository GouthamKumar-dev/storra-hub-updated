// backend/src/extensions/announcement-bar/routes.ts
import { NextFunction, Request, Response, Router } from "express";
import { AppSetting } from "../../models/mongoose";
import { hooks } from "../../core/hooks";
import { isFeatureEnabled } from "../../config/features";
import { recordExtensionEvent } from "../../core/extensionEvents";
import { authMiddleware } from "../../middleware/auth.middleware";
import { adminOrStaff } from "../../middleware/staffPermission.middleware";
import { createAuditLog } from "../../utils/auditLog";
import logger from "../../utils/logger";
import {
  ANNOUNCEMENT_CONFIG_KEY,
  ANNOUNCEMENT_EXTENSION_ID,
  getAnnouncementBarConfig,
} from "./config";

const router = Router();

async function requireAnnouncementActive(_req: Request, res: Response, next: NextFunction): Promise<void> {
  if (hooks.isExtensionActive(ANNOUNCEMENT_EXTENSION_ID) || (await isFeatureEnabled("FEATURE_ANNOUNCEMENT_BAR"))) {
    next();
    return;
  }
  res.status(404).json({ message: "Announcement Bar extension is not enabled for this store." });
}

router.use(requireAnnouncementActive);

router.get("/config", authMiddleware, adminOrStaff(["EXTENSIONS_VIEW", "EXTENSIONS_MANAGE"]), async (_req: Request, res: Response) => {
  const config = await getAnnouncementBarConfig();
  return res.status(200).json({ extensionId: ANNOUNCEMENT_EXTENSION_ID, ...config });
});

router.put("/config", authMiddleware, adminOrStaff("EXTENSIONS_MANAGE"), async (req: Request, res: Response) => {
  try {
    const existing = await getAnnouncementBarConfig();
    const body = req.body || {};

    const message = body.message !== undefined ? String(body.message).trim() : existing.message;
    if (!message) {
      return res.status(400).json({ message: "Announcement message cannot be empty." });
    }

    const ctaHrefRaw = body.ctaHref !== undefined ? String(body.ctaHref).trim() : existing.ctaHref;
    const safeCtaHref = ctaHrefRaw && (ctaHrefRaw.startsWith("/") || /^https?:\/\//i.test(ctaHrefRaw)) ? ctaHrefRaw : "/products";

    const nextConfig = {
      message,
      badgeText: body.badgeText !== undefined ? String(body.badgeText).trim() : existing.badgeText,
      ctaLabel: body.ctaLabel !== undefined ? String(body.ctaLabel).trim() : existing.ctaLabel,
      ctaHref: safeCtaHref,
      couponCode: body.couponCode !== undefined ? String(body.couponCode).trim().toUpperCase() : existing.couponCode,
      backgroundColor: body.backgroundColor !== undefined ? String(body.backgroundColor).trim() || "#0f172a" : existing.backgroundColor,
      textColor: body.textColor !== undefined ? String(body.textColor).trim() || "#ffffff" : existing.textColor,
      endsAt: body.endsAt !== undefined ? String(body.endsAt).trim() : existing.endsAt,
      dismissible: body.dismissible !== undefined ? Boolean(body.dismissible) : existing.dismissible,
    };

    await AppSetting.findOneAndUpdate(
      { key: ANNOUNCEMENT_CONFIG_KEY },
      { key: ANNOUNCEMENT_CONFIG_KEY, value: nextConfig, updatedAt: new Date() },
      { upsert: true, new: true }
    );

    await recordExtensionEvent({
      extensionId: ANNOUNCEMENT_EXTENSION_ID,
      eventType: "CONFIG_UPDATED",
      status: "INFO",
      summary: `Updated announcement banner (${nextConfig.couponCode ? `coupon ${nextConfig.couponCode}` : "no coupon"})`,
    });

    await createAuditLog({
      req,
      action: "UPDATE_ANNOUNCEMENT_BAR_CONFIG",
      entity: "AppSetting",
      details: { badgeText: nextConfig.badgeText, couponCode: nextConfig.couponCode },
    });

    return res.status(200).json({ ...nextConfig, statusMessage: "Announcement Bar settings saved." });
  } catch (err: any) {
    logger.error("[Announcement Bar] Failed to save config:", err?.message || err);
    return res.status(500).json({ message: "Failed to save Announcement Bar settings." });
  }
});

export default router;
