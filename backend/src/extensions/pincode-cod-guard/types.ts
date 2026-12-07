// backend/src/extensions/pincode-cod-guard/types.ts
export interface PincodeCodGuardConfig {
  blockedPincodes: string[];
  codDisabledPincodes: string[];
  expressPrefixes: string[];
  standardEtaDays: string;
  expressEtaDays: string;
  codMinOrderAmount: number;
  codMaxOrderAmount: number;
}

export interface PincodeCheckResult {
  pincode: string;
  serviceable: boolean;
  codAvailable: boolean;
  tier: "EXPRESS" | "STANDARD" | "UNSERVICEABLE";
  etaText: string;
  reason?: string;
}
