import { env } from "../config/env";
import { AppSetting } from "../models/mongoose";

export const paymentProviders = ["razorpay", "cashfree", "phonepe", "mock"] as const;
export type PaymentProvider = (typeof paymentProviders)[number];

export interface CodSettings {
  enabled: boolean;
  extraFee: number;
  minOrder: number;
  maxOrder: number | null;
}

export interface PaymentGatewaySettings {
  provider: PaymentProvider;
  razorpay: { keyId: string; keySecret: string; webhookSecret: string };
  cashfree: { appId: string; secretKey: string; env: "sandbox" | "production" };
  phonepe: { clientId: string; clientSecret: string; clientVersion: number; env: "UAT" | "production" };
  cod: CodSettings;
}

export const paymentSettingsKey = "PAYMENT_GATEWAY_CONFIG";
export type StoredPaymentSettings = {
  [K in keyof PaymentGatewaySettings]?: K extends "provider" ? PaymentProvider : Partial<PaymentGatewaySettings[K]>;
} & { revision?: string };

function readProvider(value: unknown): PaymentProvider | undefined {
  const normalized = typeof value === "string" ? value.toLowerCase() : undefined;
  return paymentProviders.find((provider) => provider === normalized);
}

function amount(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

export function resolvePaymentSettings(
  stored: StoredPaymentSettings = {},
  legacyProvider?: unknown,
): PaymentGatewaySettings {
  return {
    provider: readProvider(stored.provider) ?? readProvider(legacyProvider) ?? readProvider(env.PAYMENT_GATEWAY_PROVIDER) ?? "razorpay",
    razorpay: {
      keyId: stored.razorpay?.keyId || env.RAZORPAY_KEY_ID,
      keySecret: stored.razorpay?.keySecret || env.RAZORPAY_KEY_SECRET,
      webhookSecret: stored.razorpay?.webhookSecret || env.RAZORPAY_WEBHOOK_SECRET,
    },
    cashfree: {
      appId: stored.cashfree?.appId || env.CASHFREE_APP_ID,
      secretKey: stored.cashfree?.secretKey || env.CASHFREE_SECRET_KEY,
      env: (stored.cashfree?.env || env.CASHFREE_ENV).toLowerCase() === "production" ? "production" : "sandbox",
    },
    phonepe: {
      clientId: stored.phonepe?.clientId || env.PHONEPE_CLIENT_ID,
      clientSecret: stored.phonepe?.clientSecret || env.PHONEPE_CLIENT_SECRET,
      clientVersion: stored.phonepe?.clientVersion ?? env.PHONEPE_CLIENT_VERSION,
      env: (stored.phonepe?.env || env.PHONEPE_ENV).toLowerCase() === "production" ? "production" : "UAT",
    },
    cod: {
      enabled: stored.cod?.enabled !== false,
      extraFee: amount(stored.cod?.extraFee) ?? 0,
      minOrder: amount(stored.cod?.minOrder) ?? 0,
      maxOrder: amount(stored.cod?.maxOrder) ?? null,
    },
  };
}

export async function readPaymentSettings() {
  const record = await AppSetting.findOne({ key: paymentSettingsKey }).lean();
  const stored: StoredPaymentSettings = record?.value && typeof record.value === "object" ? record.value : {};
  const legacyProvider = readProvider(stored.provider)
    ? undefined
    : (await AppSetting.findOne({ key: "PAYMENT_GATEWAY_PROVIDER" }).select("value").lean())?.value;
  return { record, stored, legacyProvider, settings: resolvePaymentSettings(stored, legacyProvider) };
}

export function isPaymentGatewayConfigured({ provider, razorpay, cashfree, phonepe }: PaymentGatewaySettings): boolean {
  switch (provider) {
    case "razorpay": return Boolean(razorpay.keyId && razorpay.keySecret);
    case "cashfree": return Boolean(cashfree.appId && cashfree.secretKey);
    case "phonepe": return Boolean(phonepe.clientId && phonepe.clientSecret && phonepe.clientVersion > 0);
    case "mock": return env.NODE_ENV !== "production";
  }
}

export function publicAdminPaymentSettings(settings: PaymentGatewaySettings, revision: string | null) {
  const { provider, razorpay, cashfree, phonepe, cod } = settings;
  return {
    provider, revision, cod,
    mockAllowed: env.NODE_ENV !== "production",
    configured: Object.fromEntries(paymentProviders.map((id) => [id, isPaymentGatewayConfigured({ ...settings, provider: id })])),
    razorpay: { keyId: razorpay.keyId, hasSecret: Boolean(razorpay.keySecret), hasWebhookSecret: Boolean(razorpay.webhookSecret) },
    cashfree: { appId: cashfree.appId, hasSecret: Boolean(cashfree.secretKey), env: cashfree.env },
    phonepe: { clientId: phonepe.clientId, clientVersion: phonepe.clientVersion, hasSecret: Boolean(phonepe.clientSecret), env: phonepe.env },
  };
}
