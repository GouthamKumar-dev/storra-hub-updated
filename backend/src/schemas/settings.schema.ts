// src/schemas/settings.schema.ts
import { z } from "zod";
import { paymentProviders } from "../services/paymentGatewaySettings.service";

const gatewayText = z.string().trim().max(512);
const gatewayAmount = z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER / 100).refine(
  (value) => Math.abs(value - Math.round(value * 100) / 100) < 1e-8,
  "Use at most two decimal places",
);

export const updatePaymentGatewaySettingsSchema = z.object({
  revision: z.string().uuid().nullable().optional(),
  provider: z.enum(paymentProviders).optional(),
  razorpay: z.object({
    keyId: gatewayText.min(1).optional(),
    keySecret: gatewayText.optional(),
    webhookSecret: gatewayText.optional(),
  }).optional(),
  cashfree: z.object({
    appId: gatewayText.min(1).optional(),
    secretKey: gatewayText.optional(),
    env: z.enum(["sandbox", "production"]).optional(),
  }).optional(),
  phonepe: z.object({
    clientId: gatewayText.min(1).optional(),
    clientSecret: gatewayText.optional(),
    clientVersion: z.number().int().positive().safe().optional(),
    env: z.enum(["UAT", "production", "PRODUCTION"]).transform((mode) => mode === "UAT" ? mode : "production").optional(),
  }).optional(),
  cod: z.object({
    enabled: z.boolean().optional(),
    extraFee: gatewayAmount.optional(),
    minOrder: gatewayAmount.optional(),
    maxOrder: gatewayAmount.nullable().optional(),
  }).optional(),
});

export const updateWarehouseSettingsSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  name: z.string().max(200).trim().optional(),
});

export const updateShippingConfigSchema = z.object({
  sameStatePerKmRate: z.coerce.number().min(0).optional(),
  sameStateFreeKmThreshold: z.coerce.number().min(0).optional(),
  noLocationFlatRate: z.coerce.number().min(0).optional(),
  stateRates: z.union([z.string(), z.record(z.string(), z.coerce.number())]).optional(),
  districtRates: z.union([z.string(), z.record(z.string(), z.record(z.string(), z.coerce.number()))]).optional(),
  calculateShippingForCOD: z.boolean().optional(),
  calculateShippingForOnline: z.boolean().optional(),
  calculateShippingForQR: z.boolean().optional(),
  shippingStrategy: z.string().trim().optional(),
  flatRateAmount: z.coerce.number().min(0).optional(),
  freeShippingThreshold: z.coerce.number().min(0).optional(),
  freeShippingFallbackRate: z.coerce.number().min(0).optional(),
});
export const updateTrackingPartnerSettingsSchema = z.object({
  enabled: z.boolean(),
  enabledPartners: z.array(z.string().trim()).default([]),
  partnerUrls: z.record(z.string(), z.string()).optional(),
  deletedPartners: z.array(z.string().trim()).optional(),
});
