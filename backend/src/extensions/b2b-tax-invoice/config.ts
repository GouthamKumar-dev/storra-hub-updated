// backend/src/extensions/b2b-tax-invoice/config.ts
// Runtime configuration loader for B2B GST Tax Invoice persisted in MongoDB AppSetting.

import mongoose from "mongoose";
import { AppSetting } from "../../models/mongoose";
import { B2bTaxInvoiceConfig } from "./types";

export const B2B_EXTENSION_ID = "b2b-tax-invoice";
export const B2B_CONFIG_KEY = "B2B_TAX_INVOICE_CONFIG";

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const isValidIndianGstin = (gstin?: string): boolean => {
  const clean = String(gstin || "").trim().toUpperCase();
  if (!clean) return false;
  return GSTIN_REGEX.test(clean);
};

export const DEFAULT_B2B_CONFIG: B2bTaxInvoiceConfig = {
  legalName: "",
  gstin: "",
  stateCode: "",
  defaultHsnCode: "",
  gstRatePercent: 18,
  invoicePrefix: "TAX-",
  includeTaxBreakdown: true,
};

export const getB2bTaxInvoiceConfig = async (): Promise<B2bTaxInvoiceConfig> => {
  if (mongoose.connection.readyState !== 1) {
    return { ...DEFAULT_B2B_CONFIG };
  }

  const row = await AppSetting.findOne({ key: B2B_CONFIG_KEY }).lean();
  const saved = (row?.value && typeof row.value === "object" ? row.value : {}) as Record<string, any>;

  const gstin = String(saved.gstin ?? process.env.B2B_SELLER_GSTIN ?? "").trim().toUpperCase();
  const derivedStateCode = gstin.length >= 2 && /^\d{2}$/.test(gstin.slice(0, 2)) ? gstin.slice(0, 2) : "";

  return {
    legalName: String(saved.legalName ?? process.env.B2B_SELLER_LEGAL_NAME ?? "").trim(),
    gstin,
    stateCode: String(saved.stateCode ?? derivedStateCode ?? "").trim(),
    defaultHsnCode: String(saved.defaultHsnCode ?? "").trim(),
    gstRatePercent: Math.min(28, Math.max(0, Number(saved.gstRatePercent ?? 18) || 0)),
    invoicePrefix: String(saved.invoicePrefix ?? "TAX-").trim() || "TAX-",
    includeTaxBreakdown: saved.includeTaxBreakdown !== false,
  };
};
