// backend/src/extensions/gift-order-notes/routes.ts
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
  getGiftOrderNotesConfig,
  GIFT_NOTES_CONFIG_KEY,
  GIFT_NOTES_EXTENSION_ID,
} from "./config";

const router = Router();

async function requireGiftNotesActive(_req: Request, res: Response, next: NextFunction): Promise<void> {
  if (hooks.isExtensionActive(GIFT_NOTES_EXTENSION_ID) || (await isFeatureEnabled("FEATURE_GIFT_ORDER_NOTES"))) {
    next();
    return;
  }
  res.status(404).json({ message: "Gift Wrap & Order Notes extension is not enabled." });
}

router.use(requireGiftNotesActive);

router.get("/config", authMiddleware, adminOrStaff(["EXTENSIONS_VIEW", "EXTENSIONS_MANAGE"]), async (_req: Request, res: Response) => {
  const config = await getGiftOrderNotesConfig();
  return res.status(200).json({ extensionId: GIFT_NOTES_EXTENSION_ID, ...config });
});

router.put("/config", authMiddleware, adminOrStaff("EXTENSIONS_MANAGE"), async (req: Request, res: Response) => {
  try {
    const existing = await getGiftOrderNotesConfig();
    const body = req.body || {};

    const nextConfig = {
      allowGiftMessage: body.allowGiftMessage !== undefined ? Boolean(body.allowGiftMessage) : existing.allowGiftMessage,
      maxMessageLength:
        body.maxMessageLength !== undefined
          ? Math.min(500, Math.max(40, Number(body.maxMessageLength) || 200))
          : existing.maxMessageLength,
      allowGiftWrapOption:
        body.allowGiftWrapOption !== undefined ? Boolean(body.allowGiftWrapOption) : existing.allowGiftWrapOption,
      giftWrapLabel:
        body.giftWrapLabel !== undefined
          ? String(body.giftWrapLabel).trim() || existing.giftWrapLabel
          : existing.giftWrapLabel,
      allowDeliveryInstructions:
        body.allowDeliveryInstructions !== undefined
          ? Boolean(body.allowDeliveryInstructions)
          : existing.allowDeliveryInstructions,
      defaultHidePricesOnGift:
        body.defaultHidePricesOnGift !== undefined
          ? Boolean(body.defaultHidePricesOnGift)
          : existing.defaultHidePricesOnGift,
    };

    await AppSetting.findOneAndUpdate(
      { key: GIFT_NOTES_CONFIG_KEY },
      { key: GIFT_NOTES_CONFIG_KEY, value: nextConfig, updatedAt: new Date() },
      { upsert: true, new: true }
    );

    await recordExtensionEvent({
      extensionId: GIFT_NOTES_EXTENSION_ID,
      eventType: "CONFIG_UPDATED",
      status: "INFO",
      summary: `Updated gift wrap & delivery instructions settings (maxLength=${nextConfig.maxMessageLength})`,
    });

    await createAuditLog({
      req,
      action: "UPDATE_GIFT_ORDER_NOTES_CONFIG",
      entity: "AppSetting",
      details: { allowGiftWrapOption: nextConfig.allowGiftWrapOption, allowDeliveryInstructions: nextConfig.allowDeliveryInstructions },
    });

    return res.status(200).json({ message: "Gift Wrap & Order Notes settings saved.", ...nextConfig });
  } catch (err: any) {
    logger.error("[Gift Order Notes] save config error:", err?.message || err);
    return res.status(500).json({ message: "Failed to save Gift Wrap & Order Notes settings." });
  }
});

export default router;
