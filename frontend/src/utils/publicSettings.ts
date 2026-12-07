// frontend/src/utils/publicSettings.ts
// Shared, deduplicated fetcher for GET /api/settings/public so ThemeLayoutContext
// and SlotProvider share a single network request per session load.

import api from "./api";

export interface B2bSellerPublicConfig {
  legalName: string;
  gstin: string;
  stateCode: string;
  defaultHsnCode: string;
  gstRatePercent: number;
  invoicePrefix: string;
  includeTaxBreakdown: boolean;
}

export interface AnnouncementBarPublicConfig {
  message: string;
  badgeText: string;
  ctaLabel: string;
  ctaHref: string;
  couponCode: string;
  backgroundColor: string;
  textColor: string;
  endsAt: string;
  dismissible: boolean;
}

export interface PincodeGuardPublicConfig {
  standardEtaDays: string;
  expressEtaDays: string;
  codMinOrderAmount: number;
  codMaxOrderAmount: number;
}

export interface GiftOrderNotesPublicConfig {
  allowGiftMessage: boolean;
  maxMessageLength: number;
  allowGiftWrapOption: boolean;
  giftWrapLabel: string;
  allowDeliveryInstructions: boolean;
  defaultHidePricesOnGift: boolean;
}

export interface PublicStoreSettings {
  themeLayoutId?: string;
  storeName?: string;
  tagline?: string;
  logo?: string;
  enabledExtensions?: string[];
  whatsappPhone?: string;
  b2bSeller?: B2bSellerPublicConfig | null;
  announcementBar?: AnnouncementBarPublicConfig | null;
  pincodeGuard?: PincodeGuardPublicConfig | null;
  giftOrderNotes?: GiftOrderNotesPublicConfig | null;
  settings?: {
    THEME_LAYOUT_ID?: string;
    FEATURE_WHATSAPP_CHAT?: boolean;
    ENABLED_EXTENSIONS?: string[];
    WHATSAPP_PHONE?: string;
  };
}

let cachedData: PublicStoreSettings | null = null;
let cachedAt = 0;
let inFlightPromise: Promise<PublicStoreSettings> | null = null;
let cacheGeneration = 0;
const CACHE_TTL_MS = 60 * 1000;

export const invalidatePublicStoreSettingsCache = (): void => {
  cachedData = null;
  cachedAt = 0;
  inFlightPromise = null;
  cacheGeneration++;
};

export const triggerExtensionRuntimeRefresh = (): void => {
  invalidatePublicStoreSettingsCache();
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("storra:extensions-updated"));
    try {
      localStorage.setItem("storra:extensions-revision", String(Date.now()) + Math.random());
    } catch {}
  }
};

export const fetchPublicStoreSettings = async (): Promise<PublicStoreSettings> => {
  const now = Date.now();
  if (cachedData && now - cachedAt < CACHE_TTL_MS) {
    return cachedData;
  }
  if (inFlightPromise) {
    return inFlightPromise;
  }

  const generation = cacheGeneration;
  const request = api
    .get<PublicStoreSettings>("/settings/public")
    .then(async (res) => {
      if (generation !== cacheGeneration) return fetchPublicStoreSettings();
      if (generation === cacheGeneration) {
        cachedData = res.data || {};
        cachedAt = Date.now();
      }
      return res.data || {};
    })
    .finally(() => {
      if (inFlightPromise === request) inFlightPromise = null;
    });

  inFlightPromise = request;
  return request;
};
