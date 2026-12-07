// backend/src/extensions/pincode-cod-guard/config.ts
import mongoose from "mongoose";
import { AppSetting } from "../../models/mongoose";
import { PincodeCheckResult, PincodeCodGuardConfig } from "./types";

export const PINCODE_GUARD_EXTENSION_ID = "pincode-cod-guard";
export const PINCODE_GUARD_CONFIG_KEY = "PINCODE_COD_GUARD_CONFIG";

export const parseCodeList = (raw: unknown): string[] => {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(raw.map((s) => String(s).replace(/\D/g, "")).filter((s) => s.length >= 2 && s.length <= 6))
    );
  }
  return Array.from(
    new Set(
      String(raw || "")
        .split(/[\s,;]+/)
        .map((s) => s.replace(/\D/g, ""))
        .filter((s) => s.length >= 2 && s.length <= 6)
    )
  );
};

export const DEFAULT_PINCODE_GUARD_CONFIG: PincodeCodGuardConfig = {
  blockedPincodes: [],
  codDisabledPincodes: [],
  expressPrefixes: ["560", "400", "110", "600", "682", "500"],
  standardEtaDays: "3-5 business days",
  expressEtaDays: "1-2 business days",
  codMinOrderAmount: 0,
  codMaxOrderAmount: 25000,
};

export const getPincodeCodGuardConfig = async (): Promise<PincodeCodGuardConfig> => {
  if (mongoose.connection.readyState !== 1) {
    return { ...DEFAULT_PINCODE_GUARD_CONFIG };
  }

  const row = await AppSetting.findOne({ key: PINCODE_GUARD_CONFIG_KEY }).lean();
  const saved = (row?.value && typeof row.value === "object" ? row.value : {}) as Record<string, any>;

  return {
    blockedPincodes:
      saved.blockedPincodes !== undefined
        ? parseCodeList(saved.blockedPincodes)
        : [...DEFAULT_PINCODE_GUARD_CONFIG.blockedPincodes],
    codDisabledPincodes:
      saved.codDisabledPincodes !== undefined
        ? parseCodeList(saved.codDisabledPincodes)
        : [...DEFAULT_PINCODE_GUARD_CONFIG.codDisabledPincodes],
    expressPrefixes:
      saved.expressPrefixes !== undefined
        ? parseCodeList(saved.expressPrefixes)
        : [...DEFAULT_PINCODE_GUARD_CONFIG.expressPrefixes],
    standardEtaDays: String(saved.standardEtaDays ?? DEFAULT_PINCODE_GUARD_CONFIG.standardEtaDays).trim() || "3-5 business days",
    expressEtaDays: String(saved.expressEtaDays ?? DEFAULT_PINCODE_GUARD_CONFIG.expressEtaDays).trim() || "1-2 business days",
    codMinOrderAmount: Math.max(0, Number(saved.codMinOrderAmount ?? DEFAULT_PINCODE_GUARD_CONFIG.codMinOrderAmount) || 0),
    codMaxOrderAmount: Math.max(0, Number(saved.codMaxOrderAmount ?? DEFAULT_PINCODE_GUARD_CONFIG.codMaxOrderAmount) || 25000),
  };
};

const matchesRuleList = (pincode: string, rules: string[]): boolean => {
  return rules.some((rule) => (rule.length === 6 ? pincode === rule : pincode.startsWith(rule)));
};

export const evaluatePincodeServiceability = (
  rawPincode: string,
  config: PincodeCodGuardConfig,
  orderAmount?: number
): PincodeCheckResult => {
  const pincode = String(rawPincode || "").replace(/\D/g, "");
  if (!/^\d{6}$/.test(pincode)) {
    return {
      pincode,
      serviceable: false,
      codAvailable: false,
      tier: "UNSERVICEABLE",
      etaText: "",
      reason: "Enter a valid 6-digit Indian pincode.",
    };
  }

  if (matchesRuleList(pincode, config.blockedPincodes)) {
    return {
      pincode,
      serviceable: false,
      codAvailable: false,
      tier: "UNSERVICEABLE",
      etaText: "",
      reason: `Delivery is currently unavailable for pincode ${pincode}.`,
    };
  }

  const isExpress = matchesRuleList(pincode, config.expressPrefixes);
  const etaText = isExpress ? config.expressEtaDays : config.standardEtaDays;

  let codAvailable = !matchesRuleList(pincode, config.codDisabledPincodes);
  let reason: string | undefined;

  if (!codAvailable) {
    reason = `Cash on Delivery is disabled for pincode ${pincode}; Prepaid/QR is available.`;
  } else if (orderAmount !== undefined && Number.isFinite(orderAmount)) {
    if (config.codMinOrderAmount > 0 && orderAmount < config.codMinOrderAmount) {
      codAvailable = false;
      reason = `Cash on Delivery requires minimum order ₹${config.codMinOrderAmount}.`;
    } else if (config.codMaxOrderAmount > 0 && orderAmount > config.codMaxOrderAmount) {
      codAvailable = false;
      reason = `Cash on Delivery is capped at ₹${config.codMaxOrderAmount}; please pay online/UPI.`;
    }
  }

  return {
    pincode,
    serviceable: true,
    codAvailable,
    tier: isExpress ? "EXPRESS" : "STANDARD",
    etaText,
    ...(reason ? { reason } : {}),
  };
};
