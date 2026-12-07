// backend/src/extensions/b2b-tax-invoice/routes.ts
// Self-contained configuration router for B2B GST Tax Invoice extension.
// Auto-mounted under /api/extensions/b2b-tax-invoice by extensionLoader; returns 404 when disabled.

import { NextFunction, Request, Response, Router } from "express";
import { AppSetting } from "../../models/mongoose";
import { hooks } from "../../core/hooks";
import { isFeatureEnabled } from "../../config/features";
import { authMiddleware } from "../../middleware/auth.middleware";
import { adminOrStaff } from "../../middleware/staffPermission.middleware";
import { createAuditLog } from "../../utils/auditLog";
import logger from "../../utils/logger";
import {
  B2B_CONFIG_KEY,
  B2B_EXTENSION_ID,
  getB2bTaxInvoiceConfig,
  isValidIndianGstin,
} from "./config";

const router = Router();

async function requireB2bActive(_req: Request, res: Response, next: NextFunction): Promise<void> {
  if (hooks.isExtensionActive(B2B_EXTENSION_ID) || (await isFeatureEnabled("FEATURE_B2B_TAX_INVOICE"))) {
    next();
    return;
  }
  res.status(404).json({ message: "B2B Tax Invoice extension is not enabled for this store." });
}

router.use(requireB2bActive);

router.get("/config", authMiddleware, adminOrStaff(["EXTENSIONS_VIEW", "EXTENSIONS_MANAGE"]), async (_req: Request, res: Response) => {
  const config = await getB2bTaxInvoiceConfig();
  return res.status(200).json({
    extensionId: B2B_EXTENSION_ID,
    configured: Boolean(config.gstin || config.legalName),
    ...config,
  });
});

router.put("/config", authMiddleware, adminOrStaff("EXTENSIONS_MANAGE"), async (req: Request, res: Response) => {
  try {
    const existing = await getB2bTaxInvoiceConfig();
    const body = req.body || {};

    const nextGstin =
      body.gstin !== undefined ? String(body.gstin).trim().toUpperCase() : existing.gstin;
    if (nextGstin && !isValidIndianGstin(nextGstin)) {
      return res.status(400).json({
        message: "Invalid seller GSTIN format. Expected 15-character alphanumeric GSTIN (e.g. 29ABCDE1234F1Z5).",
      });
    }

    const derivedStateCode = nextGstin.length >= 2 ? nextGstin.slice(0, 2) : existing.stateCode;
    const nextStateCode =
      body.stateCode !== undefined
        ? String(body.stateCode).trim() || derivedStateCode
        : existing.stateCode || derivedStateCode;

    const nextRateRaw = body.gstRatePercent !== undefined ? Number(body.gstRatePercent) : existing.gstRatePercent;
    if (Number.isNaN(nextRateRaw) || nextRateRaw < 0 || nextRateRaw > 28) {
      return res.status(400).json({ message: "GST rate percentage must be between 0 and 28." });
    }

    const nextConfig = {
      legalName: body.legalName !== undefined ? String(body.legalName).trim() : existing.legalName,
      gstin: nextGstin,
      stateCode: nextStateCode,
      defaultHsnCode:
        body.defaultHsnCode !== undefined ? String(body.defaultHsnCode).trim() : existing.defaultHsnCode,
      gstRatePercent: nextRateRaw,
      invoicePrefix:
        body.invoicePrefix !== undefined
          ? String(body.invoicePrefix).trim() || "TAX-"
          : existing.invoicePrefix,
      includeTaxBreakdown:
        body.includeTaxBreakdown !== undefined
          ? Boolean(body.includeTaxBreakdown)
          : existing.includeTaxBreakdown,
    };

    await AppSetting.findOneAndUpdate(
      { key: B2B_CONFIG_KEY },
      { key: B2B_CONFIG_KEY, value: nextConfig, updatedAt: new Date() },
      { upsert: true, new: true }
    );

    await createAuditLog({
      req,
      action: "UPDATE_B2B_TAX_INVOICE_CONFIG",
      entity: "AppSetting",
      details: { hasGstin: Boolean(nextConfig.gstin), gstRatePercent: nextConfig.gstRatePercent },
    });

    return res.status(200).json({
      message: "B2B GST Tax Invoice configuration saved.",
      ...nextConfig,
    });
  } catch (err: any) {
    logger.error("[B2B Tax Invoice] Failed to save config:", err?.message || err);
    return res.status(500).json({ message: "Failed to save B2B GST configuration." });
  }
});

export default router;
