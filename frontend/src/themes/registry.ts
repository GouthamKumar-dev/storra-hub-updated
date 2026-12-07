// frontend/src/themes/registry.ts
// Central Theme Layout Registry
// Manages all available storefront UI/UX templates across the universal codebase.

import { IStorefrontThemeLayout } from "./types";
import { ClassicThemeLayout } from "./classic";
import { GroceryThemeLayout } from "./grocery";
import { B2BThemeLayout } from "./b2b";
import { LuxuryThemeLayout } from "./luxury";
import { TechThemeLayout } from "./tech";
import { MarketplaceThemeLayout } from "./marketplace";
import { ArtisanThemeLayout } from "./artisan";

const themeLayoutRegistry: Map<string, IStorefrontThemeLayout> = new Map();

export const registerThemeLayout = (theme: IStorefrontThemeLayout) => {
  themeLayoutRegistry.set(theme.id.toLowerCase(), theme);
};

// Register all built-in Storefront UI Style packs
registerThemeLayout(ClassicThemeLayout);
registerThemeLayout(GroceryThemeLayout);
registerThemeLayout(B2BThemeLayout);
registerThemeLayout(LuxuryThemeLayout);
registerThemeLayout(TechThemeLayout);
registerThemeLayout(MarketplaceThemeLayout);
registerThemeLayout(ArtisanThemeLayout);

export const getThemeLayout = (id?: string | null): IStorefrontThemeLayout => {
  if (!id) return ClassicThemeLayout;
  const match = themeLayoutRegistry.get(id.toLowerCase());
  return match || ClassicThemeLayout;
};

export const listThemeLayouts = (): IStorefrontThemeLayout[] => {
  return Array.from(themeLayoutRegistry.values());
};

export const DEFAULT_THEME_LAYOUT_ID = "classic";

/** Shared Tailwind grid classes aligned with each storefront layout archetype. */
export const getStorefrontGridClass = (layoutId?: string | null): string => {
  switch (String(layoutId || "").toLowerCase()) {
    case "b2b-wholesale":
      return "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4";
    case "quick-grocery":
      return "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3";
    case "marketplace-mega":
      return "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3";
    case "luxury-atelier":
      return "grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-5 gap-y-10";
    case "electronics-hub":
      return "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4";
    case "artisan-craft":
      return "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6";
    default:
      return "grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-8 sm:gap-x-6 sm:gap-y-10 lg:gap-x-8";
  }
};
