// backend/src/extensions/pincode-cod-guard/routes.ts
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
  evaluatePincodeServiceability,
  getPincodeCodGuardConfig,
  parseCodeList,
  PINCODE_GUARD_CONFIG_KEY,
  PINCODE_GUARD_EXTENSION_ID,
} from "./config";

const router = Router();

async function requirePincodeGuardActive(_req: Request, res: Response, next: NextFunction): Promise<void> {
  if (hooks.isExtensionActive(PINCODE_GUARD_EXTENSION_ID) || (await isFeatureEnabled("FEATURE_PINCODE_COD_GUARD"))) {
    next();
    return;
  }
  res.status(404).json({ message: "Pincode Delivery & COD Guard extension is not enabled." });
}

router.use(requirePincodeGuardActive);

// Public storefront pincode check (for Product Detail Page & Checkout preview)
router.get("/check/:pincode", async (req: Request, res: Response) => {
  try {
    const config = await getPincodeCodGuardConfig();
    const amount = req.query.amount !== undefined ? Number(req.query.amount) : undefined;
    const result = evaluatePincodeServiceability(String(req.params.pincode || ""), config, amount);
    return res.status(200).json(result);
  } catch (err: any) {
    logger.error("[Pincode Guard] check error:", err?.message || err);
    return res.status(500).json({ message: "Failed to check pincode serviceability." });
  }
});

router.get("/config", authMiddleware, adminOrStaff(["EXTENSIONS_VIEW", "EXTENSIONS_MANAGE"]), async (_req: Request, res: Response) => {
  const config = await getPincodeCodGuardConfig();
  return res.status(200).json({ extensionId: PINCODE_GUARD_EXTENSION_ID, ...config });
});

router.put("/config", authMiddleware, adminOrStaff("EXTENSIONS_MANAGE"), async (req: Request, res: Response) => {
  try {
    const existing = await getPincodeCodGuardConfig();
    const body = req.body || {};

    const nextConfig = {
      blockedPincodes:
        body.blockedPincodes !== undefined ? parseCodeList(body.blockedPincodes) : existing.blockedPincodes,
      codDisabledPincodes:
        body.codDisabledPincodes !== undefined ? parseCodeList(body.codDisabledPincodes) : existing.codDisabledPincodes,
      expressPrefixes:
        body.expressPrefixes !== undefined ? parseCodeList(body.expressPrefixes) : existing.expressPrefixes,
      standardEtaDays:
        body.standardEtaDays !== undefined ? String(body.standardEtaDays).trim() || "3-5 business days" : existing.standardEtaDays,
      expressEtaDays:
        body.expressEtaDays !== undefined ? String(body.expressEtaDays).trim() || "1-2 business days" : existing.expressEtaDays,
      codMinOrderAmount:
        body.codMinOrderAmount !== undefined ? Math.max(0, Number(body.codMinOrderAmount) || 0) : existing.codMinOrderAmount,
      codMaxOrderAmount:
        body.codMaxOrderAmount !== undefined ? Math.max(0, Number(body.codMaxOrderAmount) || 0) : existing.codMaxOrderAmount,
    };

    await AppSetting.findOneAndUpdate(
      { key: PINCODE_GUARD_CONFIG_KEY },
      { key: PINCODE_GUARD_CONFIG_KEY, value: nextConfig, updatedAt: new Date() },
      { upsert: true, new: true }
    );

    await recordExtensionEvent({
      extensionId: PINCODE_GUARD_EXTENSION_ID,
      eventType: "CONFIG_UPDATED",
      status: "INFO",
      summary: `Updated pincode SLA rules (${nextConfig.blockedPincodes.length} blocked, ${nextConfig.codDisabledPincodes.length} prepaid-only)`,
    });

    await createAuditLog({
      req,
      action: "UPDATE_PINCODE_GUARD_CONFIG",
      entity: "AppSetting",
      details: {
        blockedCount: nextConfig.blockedPincodes.length,
        codDisabledCount: nextConfig.codDisabledPincodes.length,
      },
    });

    return res.status(200).json({ message: "Pincode Delivery & COD Guard settings saved.", ...nextConfig });
  } catch (err: any) {
    logger.error("[Pincode Guard] save config error:", err?.message || err);
    return res.status(500).json({ message: "Failed to save Pincode Delivery & COD Guard settings." });
  }
});

export default router;
