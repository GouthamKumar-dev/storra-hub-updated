// frontend/src/types/uiUxStudio.ts
// Schema, page registry, and defaults for the Beta Multi-Page UI/UX Manager.

import type { CustomBannerContent, StudioButtonStyle, StudioCardStyle, StudioSectionBlock } from "./homepageStudio";

export type UiUxPageId = "home" | "catalog" | "pdp" | "checkout" | "orders" | "about";

export interface UiUxPageMeta {
  id: UiUxPageId;
  label: string;
  route: string;
  category: "Editorial" | "Commerce" | "Account";
  description: string;
  variants: Array<{ id: string; label: string }>;
  lockedCoreWidgets: string[];
}

export const UI_UX_PAGES: UiUxPageMeta[] = [
  {
    id: "home",
    label: "Home",
    route: "/",
    category: "Editorial",
    description: "Storefront landing page & hero journey",
    variants: [
      { id: "standard", label: "Standard Editorial" },
      { id: "compact", label: "Compact Quick-Shop" },
    ],
    lockedCoreWidgets: [],
  },
  {
    id: "catalog",
    label: "Shop Catalog",
    route: "/products",
    category: "Commerce",
    description: "All products listing, search results & filters",
    variants: [
      { id: "sidebar-grid", label: "Filter Sidebar + Grid" },
      { id: "top-bar-grid", label: "Top Filter Bar + Wide Grid" },
      { id: "dense-catalog", label: "Dense 5-Column Deals" },
    ],
    lockedCoreWidgets: ["Product Search & Sort", "Live Category Filter", "Stock Availability"],
  },
  {
    id: "pdp",
    label: "Product Detail",
    route: "/products",
    category: "Commerce",
    description: "Product gallery, variants, pricing & buy box",
    variants: [
      { id: "split-gallery", label: "Gallery Left + Buy Box Right" },
      { id: "editorial-wide", label: "Large Showcase + Sticky Info" },
    ],
    lockedCoreWidgets: ["Add to Cart / Buy Now", "Variant & Qty Selector", "Pincode SLA Guard Slot"],
  },
  {
    id: "checkout",
    label: "Checkout",
    route: "/checkout",
    category: "Commerce",
    description: "Shipping address, order summary & payment flow",
    variants: [
      { id: "two-column", label: "2-Column Summary + Form" },
      { id: "focused-step", label: "Focused Single Column" },
    ],
    lockedCoreWidgets: [
      "Shipping Address Form",
      "Razorpay / Payment Gateway",
      "GSTIN & PO Capture Slot",
      "Gift Notes & Pincode Check",
    ],
  },
  {
    id: "orders",
    label: "My Orders",
    route: "/myorders",
    category: "Account",
    description: "Customer order history, tracking & invoices",
    variants: [
      { id: "cards", label: "Order Status Cards" },
      { id: "timeline", label: "Detailed Tracking List" },
    ],
    lockedCoreWidgets: ["Order Tracking Status", "Invoice Download", "Cancel / Return Controls"],
  },
  {
    id: "about",
    label: "Static / About",
    route: "/about",
    category: "Editorial",
    description: "Brand story & informational pages",
    variants: [
      { id: "story", label: "Editorial Story" },
      { id: "minimal", label: "Clean Minimal" },
    ],
    lockedCoreWidgets: [],
  },
];

export interface UiUxGlobalTokens {
  primaryColor: string;
  primaryInk: string;
  accentColor: string;
  surfaceColor: string;
  surfaceAltColor: string;
  inkColor: string;
  mutedInkColor: string;
  headingFont: string;
  bodyFont: string;
  borderRadiusPx: number;
  cardStyle: StudioCardStyle;
  buttonStyle: StudioButtonStyle;
}

export interface UiUxPageConfig {
  layoutVariant: string;
  promoBannerText?: string;
  promoBannerBg?: string;
  promoBannerInk?: string;
  customSections: StudioSectionBlock[];
}

export interface UiUxStudioDocument {
  version: 1;
  globalTokens: UiUxGlobalTokens;
  pages: Record<UiUxPageId, UiUxPageConfig>;
  homeBannerEdits?: Array<{ layoutId: string; blockId: string; content: Partial<CustomBannerContent> }>;
  homeSectionOrders?: Record<string, string[]>;
}

export function orderHomeSections<T extends { id: string }>(sections: T[], order: unknown): T[] {
  if (!Array.isArray(order) || order.length < 2) return sections;
  const sectionsById = new Map(sections.map((section) => [section.id, section]));
  const ordered = Array.from(new Set(order)).flatMap((id) => {
    const section = typeof id === "string" ? sectionsById.get(id) : undefined;
    return section ? [section] : [];
  });
  const orderedIds = new Set(ordered.map((section) => section.id));
  let orderedIndex = 0;
  return sections.map((section) => orderedIds.has(section.id) ? ordered[orderedIndex++] : section);
}

export function getHomeBannerEdit(doc: UiUxStudioDocument | null, layoutId: string, blockId: string) {
  const edits = doc?.homeBannerEdits;
  return Array.isArray(edits) ? edits.find((edit) => edit?.layoutId === layoutId && edit.blockId === blockId)?.content : undefined;
}

export interface UiUxSnapshot {
  id: string;
  publishedAt: string;
  label: string;
  doc: UiUxStudioDocument;
}

export interface UiUxStudioState {
  betaEnabled: boolean;
  draft: UiUxStudioDocument | null;
  published: UiUxStudioDocument | null;
  history?: UiUxSnapshot[];
  updatedAt?: string;
}

export const DEFAULT_UI_UX_GLOBAL_TOKENS: UiUxGlobalTokens = {
  primaryColor: "#0f172a",
  primaryInk: "#ffffff",
  accentColor: "#2547f4",
  surfaceColor: "#ffffff",
  surfaceAltColor: "#f8fafc",
  inkColor: "#0f172a",
  mutedInkColor: "#475569",
  headingFont: "'Plus Jakarta Sans', sans-serif",
  bodyFont: "'Inter', sans-serif",
  borderRadiusPx: 12,
  cardStyle: "default",
  buttonStyle: "solid",
};

export function createDefaultUiUxDocument(): UiUxStudioDocument {
  const pages = {} as Record<UiUxPageId, UiUxPageConfig>;
  for (const p of UI_UX_PAGES) {
    pages[p.id] = {
      layoutVariant: p.variants[0].id,
      promoBannerText: "",
      promoBannerBg: "#0f172a",
      promoBannerInk: "#ffffff",
      customSections: [],
    };
  }
  return {
    version: 1,
    globalTokens: { ...DEFAULT_UI_UX_GLOBAL_TOKENS },
    pages,
  };
}
