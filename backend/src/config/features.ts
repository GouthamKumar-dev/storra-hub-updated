// backend/src/config/features.ts
// Central feature registry defining all modular capabilities in Storra.
// Stored in MongoDB AppSetting under key `FEATURE_<NAME>` so any feature can be
// toggled on/off dynamically per client without touching source code.

import mongoose from "mongoose";
import { AppSetting } from "../models/mongoose";
import logger from "../utils/logger";

export type FeatureCategory = "Catalog" | "Checkout" | "Marketing" | "Operations";

export interface FeatureDefinition {
  key: string;
  name: string;
  category: FeatureCategory;
  description: string;
  default: boolean;
  isAddon?: boolean;
}

export const FEATURE_REGISTRY = {
  // Catalog & Inventory
  FEATURE_VARIANTS: {
    key: "FEATURE_VARIANTS",
    name: "Product Variants (Multi-Axis)",
    category: "Catalog",
    description: "Multi-axis variant options (Size, Color, Weight, Storage) with independent inventory & pricing overrides.",
    default: true,
  },
  FEATURE_SPECIFICATIONS: {
    key: "FEATURE_SPECIFICATIONS",
    name: "Product Specifications Editor",
    category: "Catalog",
    description: "Custom technical specifications and custom section editor for rich product pages.",
    default: true,
  },

  // Checkout & Ordering
  FEATURE_COUPONS: {
    key: "FEATURE_COUPONS",
    name: "Coupon & Promo Engine",
    category: "Checkout",
    description: "Percentage and flat discounts with min order, usage limits, and promotional banners.",
    default: true,
  },
  FEATURE_COD: {
    key: "FEATURE_COD",
    name: "Cash on Delivery (COD / POD)",
    category: "Checkout",
    description: "Allows customers to place Pay-on-Delivery orders without online payment.",
    default: true,
  },
  FEATURE_PAYMENT_QR: {
    key: "FEATURE_PAYMENT_QR",
    name: "Manual UPI Payment QR",
    category: "Checkout",
    description: "Displays custom store UPI QR code with manual payment receipt screenshot verification.",
    default: true,
  },
  FEATURE_PAYMENT_GATEWAY_CUSTOM: {
    key: "FEATURE_PAYMENT_GATEWAY_CUSTOM",
    name: "Multi-Provider Payment Gateway",
    category: "Checkout",
    description: "Enables switching payment gateway providers (Razorpay, Cashfree, PhonePe, Mock) dynamically.",
    default: true,
  },
  FEATURE_PURCHASE_SURVEY: {
    key: "FEATURE_PURCHASE_SURVEY",
    name: "Exit-Intent Cancellation Survey",
    category: "Checkout",
    description: "Prompts shoppers with a customizable feedback survey when abandoning the checkout flow.",
    default: true,
  },

  // Marketing & Branding
  FEATURE_REVIEWS: {
    key: "FEATURE_REVIEWS",
    name: "Customer Reviews & Ratings",
    category: "Marketing",
    description: "Enables customer product reviews, star ratings, and review management.",
    default: true,
  },
  FEATURE_FESTIVE_THEME: {
    key: "FEATURE_FESTIVE_THEME",
    name: "Festive Ambient Themes & Animations",
    category: "Marketing",
    description: "Seasonal festive decorations, falling motifs, and fireworks (Diwali, Christmas, Eid, Onam).",
    default: true,
  },
  FEATURE_WHATSAPP_CHAT: {
    key: "FEATURE_WHATSAPP_CHAT",
    name: "WhatsApp Storefront Chat & 1-Click Ordering",
    category: "Marketing",
    description: "Displays a floating WhatsApp customer support button and 'Order via WhatsApp' button on product pages.",
    default: false,
    isAddon: true,
  },
  FEATURE_WHATSAPP_NOTIFICATIONS: {
    key: "FEATURE_WHATSAPP_NOTIFICATIONS",
    name: "WhatsApp Automated Order Notifications",
    category: "Operations",
    description: "Sends automated order confirmation and shipping updates to customers via Meta WhatsApp Business API or MSG91.",
    default: false,
    isAddon: true,
  },

  // Operations & Logistics
  FEATURE_WAREHOUSE_SHIPPING: {
    key: "FEATURE_WAREHOUSE_SHIPPING",
    name: "Warehouse Distance Shipping",
    category: "Operations",
    description: "Calculates delivery shipping fees based on customer pincode/coordinates relative to warehouse.",
    default: true,
  },
  FEATURE_STAFF_MANAGEMENT: {
    key: "FEATURE_STAFF_MANAGEMENT",
    name: "Staff Accounts & Sub-Permissions",
    category: "Operations",
    description: "Create employee sub-accounts with granular permissions (orders, catalog, settings).",
    default: true,
  },
  FEATURE_MULTI_DELIVERY_PARTNERS: {
    key: "FEATURE_MULTI_DELIVERY_PARTNERS",
    name: "Delivery Partner Tracking",
    category: "Operations",
    description: "Assign third-party courier tracking links (Delhivery, DTDC, Blue Dart, Speed Post) on fulfillment.",
    default: true,
  },
  FEATURE_AUDIT_LOGS: {
    key: "FEATURE_AUDIT_LOGS",
    name: "Administrative Audit Trail",
    category: "Operations",
    description: "Detailed logging of all administrative actions (refunds, stock changes, user modifications).",
    default: true,
  },
  FEATURE_POSTBUS_SHIPPING: {
    key: "FEATURE_POSTBUS_SHIPPING",
    name: "PostBus India Post Shipping Integration",
    category: "Operations",
    description: "Syncs confirmed orders to PostBus Merchant API v1, books India Post shipments, downloads PDF labels, and handles HMAC-signed tracking webhooks.",
    default: false,
    isAddon: true,
  },
  FEATURE_B2B_TAX_INVOICE: {
    key: "FEATURE_B2B_TAX_INVOICE",
    name: "B2B GST Tax Invoice & Buyer GSTIN",
    category: "Operations",
    description: "Captures buyer GSTIN, company name, and PO number at checkout and renders seller GSTIN/HSN tax breakdowns on invoices.",
    default: false,
    isAddon: true,
  },
  FEATURE_ANNOUNCEMENT_BAR: {
    key: "FEATURE_ANNOUNCEMENT_BAR",
    name: "Storefront Announcement & Promo Bar",
    category: "Marketing",
    description: "Top storefront promo strip with countdown timer, copyable coupon code, and CTA link.",
    default: false,
    isAddon: true,
  },
  FEATURE_PINCODE_COD_GUARD: {
    key: "FEATURE_PINCODE_COD_GUARD",
    name: "Pincode SLA & COD Guard",
    category: "Operations",
    description: "Displays delivery ETA estimator on product pages and controls blocked pincodes & COD limits.",
    default: false,
    isAddon: true,
  },
  FEATURE_GIFT_ORDER_NOTES: {
    key: "FEATURE_GIFT_ORDER_NOTES",
    name: "Gift Wrap & Delivery Instructions",
    category: "Checkout",
    description: "Captures gift wrap preferences, recipient notes, and delivery instructions into order packing & invoices.",
    default: false,
    isAddon: true,
  },
} as const satisfies Record<string, FeatureDefinition>;

export type FeatureKey = keyof typeof FEATURE_REGISTRY;

// In-memory cache for ultra-fast checks (1-minute TTL)
let cacheExpiry = 0;
let cachedFeatureStates: Record<string, boolean> = {};

export const invalidateFeatureCache = () => {
  cacheExpiry = 0;
  cachedFeatureStates = {};
};

/**
 * Returns the effective boolean state for a single feature.
 */
export const isFeatureEnabled = async (featureKey: FeatureKey | string): Promise<boolean> => {
  const meta = FEATURE_REGISTRY[featureKey as FeatureKey];
  const defaultValue = meta ? meta.default : true;

  const now = Date.now();
  if (now >= cacheExpiry) cachedFeatureStates = {};
  if (now < cacheExpiry && featureKey in cachedFeatureStates) {
    return cachedFeatureStates[featureKey];
  }

  if (mongoose.connection.readyState !== 1) {
    return defaultValue;
  }

  try {
    const setting = await AppSetting.findOne({ key: featureKey });
    const isEnabled = setting ? setting.value === true || setting.value === "true" : defaultValue;
    cachedFeatureStates[featureKey] = isEnabled;
    if (cacheExpiry <= now) {
      cacheExpiry = now + 60 * 1000;
    }
    return isEnabled;
  } catch (err) {
    logger.error(`Error checking feature flag ${featureKey}`, err);
    return defaultValue;
  }
};

/**
 * Returns the full feature state map for all registered features.
 */
export const getAllFeatureStates = async (): Promise<Record<string, boolean>> => {
  const now = Date.now();
  if (now < cacheExpiry && Object.keys(FEATURE_REGISTRY).every((key) => key in cachedFeatureStates)) {
    return cachedFeatureStates;
  }

  if (mongoose.connection.readyState !== 1) {
    const fallback: Record<string, boolean> = {};
    for (const [key, meta] of Object.entries(FEATURE_REGISTRY)) {
      fallback[key] = meta.default;
    }
    return fallback;
  }

  try {
    const keys = Object.keys(FEATURE_REGISTRY);
    const settings = await AppSetting.find({ key: { $in: keys } }).lean();
    const settingsMap = new Map(settings.map((s) => [s.key, s.value]));

    const result: Record<string, boolean> = {};
    for (const [key, meta] of Object.entries(FEATURE_REGISTRY)) {
      const val = settingsMap.get(key);
      result[key] = val !== undefined ? val === true || val === "true" : meta.default;
    }

    cachedFeatureStates = result;
    cacheExpiry = Date.now() + 60 * 1000; // 60s cache
    return result;
  } catch (err) {
    logger.error("Error fetching all feature states", err);
    const fallback: Record<string, boolean> = {};
    for (const [key, meta] of Object.entries(FEATURE_REGISTRY)) {
      fallback[key] = meta.default;
    }
    return fallback;
  }
};

/**
 * Toggles a feature state in AppSetting (Super Admin action).
 */
export const setFeatureState = async (featureKey: string, isEnabled: boolean): Promise<boolean> => {
  await AppSetting.findOneAndUpdate(
    { key: featureKey },
    { $set: { value: isEnabled, updatedAt: new Date() } },
    { upsert: true, new: true }
  );
  invalidateFeatureCache();
  logger.info(`🚩 Feature flag updated: ${featureKey} = ${isEnabled}`);
  return isEnabled;
};
