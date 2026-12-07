// frontend/src/types/homepageStudio.ts
// Schema, typography registry, design presets & defaults for the Canva-Style Storefront Studio.

export type StudioSectionType =
  | "hero"
  | "coupons"
  | "categories"
  | "promo-banners"
  | "curated-looks"
  | "discounts"
  | "featured"
  | "grocery-essentials"
  | "b2b-catalog"
  | "custom-banner"
  | "trust-strip"
  | "freeform-section"
  | "footer";

export type StudioTextAlign = "left" | "center" | "right";
export type StudioHeadingScale = "sm" | "md" | "lg" | "xl";
export type StudioContainerWidth = "full" | "contained" | "narrow";
export type StudioPaddingSize = "none" | "sm" | "md" | "lg" | "xl";
export type StudioRadius = "0px" | "8px" | "16px" | "24px";
export type StudioShadow = "none" | "sm" | "md" | "lg";
export type StudioCardStyle = "default" | "bordered" | "elevated" | "glass";
export type StudioButtonStyle = "solid" | "outline" | "pill";

export interface SectionStyleTokens {
  backgroundColor?: string;
  backgroundGradient?: string;
  textColor?: string;
  mutedTextColor?: string;
  accentColor?: string;
  accentTextColor?: string;
  fontHeading?: string;
  fontBody?: string;
  headingScale?: StudioHeadingScale;
  headingFontSizePx?: number;
  bodyFontSizePx?: number;
  letterSpacingEm?: number;
  textAlign?: StudioTextAlign;
  containerWidth?: StudioContainerWidth;
  paddingY?: StudioPaddingSize;
  borderRadius?: StudioRadius;
  shadow?: StudioShadow;
  gridColumns?: 2 | 3 | 4 | 5;
  cardStyle?: StudioCardStyle;
  buttonStyle?: StudioButtonStyle;
}

export interface CustomBannerContent {
  badge?: string;
  heading: string;
  subheading?: string;
  ctaLabel?: string;
  ctaHref?: string;
  imageUrl?: string;
  overlayOpacity?: number;
}

export interface TrustStripItem {
  title: string;
  subtitle: string;
  icon: "shield" | "truck" | "sparkles" | "headphones" | "zap";
}

export interface TrustStripContent {
  items: TrustStripItem[];
}

export type StudioElementType =
  | "heading"
  | "text"
  | "badge"
  | "image"
  | "button"
  | "timer"
  | "divider"
  | "spacer";

export interface StudioElementStyle {
  color?: string;
  backgroundColor?: string;
  fontFamily?: string;
  fontSizePx?: number;
  textAlign?: StudioTextAlign;
  borderRadius?: string;
}

export interface StudioElement {
  id: string;
  type: StudioElementType;
  text?: string;
  level?: "h1" | "h2" | "h3";
  url?: string;
  alt?: string;
  aspectRatio?: "auto" | "16/9" | "4/3" | "1/1" | "3/4";
  objectFit?: "cover" | "contain";
  href?: string;
  variant?: StudioButtonStyle;
  endDateIso?: string;
  heightPx?: number;
  style?: StudioElementStyle;
}

export type StudioColumnSplit =
  | "1-col"
  | "2-col-equal"
  | "2-col-40-60"
  | "2-col-60-40"
  | "3-col"
  | "4-col";

export interface StudioColumnLayout {
  id: string;
  elements: StudioElement[];
}

export interface FreeformSectionContent {
  columnLayout: StudioColumnSplit;
  gapPx?: number;
  verticalAlign?: "start" | "center" | "end";
  columns: StudioColumnLayout[];
}

export interface StudioSectionBlock {
  id: string;
  type: StudioSectionType;
  label: string;
  visible: boolean;
  style: SectionStyleTokens;
  headerTitle?: string;
  headerSubtitle?: string;
  customBanner?: CustomBannerContent;
  trustStrip?: TrustStripContent;
  freeform?: FreeformSectionContent;
}

// --- Built-In UI/UX Guardrails (Contrast & Responsive Clamp) ---

function parseHexRgb(hex?: string): [number, number, number] | null {
  if (!hex || !hex.startsWith("#")) return null;
  const clean = hex.slice(1).trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  if (full.length !== 6) return null;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return null;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function getContrastRatio(hexA?: string, hexB?: string): number | null {
  const rgbA = parseHexRgb(hexA);
  const rgbB = parseHexRgb(hexB);
  if (!rgbA || !rgbB) return null;
  const lumA = relativeLuminance(rgbA);
  const lumB = relativeLuminance(rgbB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function hasLowContrast(fg?: string, bg?: string): boolean {
  const ratio = getContrastRatio(fg, bg);
  return ratio !== null && ratio < 4.5;
}

export function getSafeInkForBg(bgHex?: string): string {
  const rgb = parseHexRgb(bgHex);
  if (!rgb) return "#0F172A";
  return relativeLuminance(rgb) < 0.35 ? "#FFFFFF" : "#0F172A";
}

export function clampResponsiveFontPx(px: number, minScale = 0.62, floorPx = 15): string {
  const minPx = Math.max(floorPx, Math.round(px * minScale));
  return `clamp(${minPx}px, 4vw, ${px}px)`;
}

export function createStudioElement(type: StudioElementType): StudioElement {
  const uid = `el-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  switch (type) {
    case "heading":
      return { id: uid, type, level: "h2", text: "Crafted for Modern Living", style: { fontSizePx: 32 } };
    case "text":
      return {
        id: uid,
        type,
        text: "Double-click any text to edit inline, or adjust font, color, and column layout in the inspector.",
        style: { fontSizePx: 15 },
      };
    case "badge":
      return { id: uid, type, text: "NEW COLLECTION", style: { borderRadius: "9999px" } };
    case "image":
      return {
        id: uid,
        type,
        url: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=80",
        alt: "Editorial visual",
        aspectRatio: "16/9",
        objectFit: "cover",
        style: { borderRadius: "16px" },
      };
    case "button":
      return { id: uid, type, text: "Shop Now", href: "/products", variant: "solid" };
    case "timer": {
      const target = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
      return { id: uid, type, text: "Offer Ends In", endDateIso: target };
    }
    case "divider":
      return { id: uid, type, heightPx: 1 };
    case "spacer":
      return { id: uid, type, heightPx: 28 };
  }
}

export interface HomepageStudioDocument {
  version: 1;
  blocks: StudioSectionBlock[];
}

export interface HomepageStudioState {
  draft: HomepageStudioDocument | null;
  published: HomepageStudioDocument | null;
  updatedAt?: string;
}

export interface StudioFontOption {
  label: string;
  cssFamily: string;
  googleFamily?: string;
}

export const STUDIO_FONT_OPTIONS: StudioFontOption[] = [
  { label: "Inherit Store Theme", cssFamily: "" },
  { label: "Inter (Clean Sans)", cssFamily: "'Inter', sans-serif", googleFamily: "Inter:wght@400;500;600;700;800" },
  { label: "Playfair Display (Editorial Serif)", cssFamily: "'Playfair Display', serif", googleFamily: "Playfair+Display:wght@500;600;700;800" },
  { label: "Cormorant Garamond (Luxury Serif)", cssFamily: "'Cormorant Garamond', serif", googleFamily: "Cormorant+Garamond:wght@500;600;700" },
  { label: "Space Grotesk (Modern Tech)", cssFamily: "'Space Grotesk', sans-serif", googleFamily: "Space+Grotesk:wght@500;600;700" },
  { label: "Plus Jakarta Sans (Modern SaaS)", cssFamily: "'Plus Jakarta Sans', sans-serif", googleFamily: "Plus+Jakarta+Sans:wght@400;500;600;700;800" },
  { label: "DM Serif Display (Bold Display)", cssFamily: "'DM Serif Display', serif", googleFamily: "DM+Serif+Display" },
  { label: "Poppins (Friendly Geometric)", cssFamily: "'Poppins', sans-serif", googleFamily: "Poppins:wght@400;500;600;700" },
  { label: "Lora (Artisan Serif)", cssFamily: "'Lora', serif", googleFamily: "Lora:wght@500;600;700" },
  { label: "Archivo Black (Streetwear)", cssFamily: "'Archivo Black', sans-serif", googleFamily: "Archivo+Black" },
  { label: "Baloo 2 (Playful Festive)", cssFamily: "'Baloo 2', sans-serif", googleFamily: "Baloo+2:wght@600;700" },
];

export const STUDIO_COLOR_SWATCHES = [
  "#FFFFFF",
  "#F8FAFC",
  "#F5F3EF",
  "#FFF7ED",
  "#ECFDF5",
  "#EFF6FF",
  "#0F172A",
  "#14110F",
  "#0B5D45",
  "#2547F4",
  "#D62828",
  "#A6425B",
  "#C9A227",
];

export const STUDIO_GRADIENT_PRESETS: Array<{ label: string; value: string }> = [
  { label: "None (Solid)", value: "" },
  { label: "Emerald Mist", value: "linear-gradient(135deg, #064e3b 0%, #0b5d45 50%, #10b981 100%)" },
  { label: "Cobalt Dusk", value: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #2547f4 100%)" },
  { label: "Warm Sand", value: "linear-gradient(135deg, #fbf6ee 0%, #f3e8d2 100%)" },
  { label: "Rose Velvet", value: "linear-gradient(135deg, #4c0519 0%, #9f1239 100%)" },
  { label: "Charcoal Gold", value: "linear-gradient(135deg, #0b0b0c 0%, #262118 100%)" },
];

/** Dynamically injects Google Fonts needed by per-section studio overrides (once per family). */
export function ensureStudioFontsLoaded(fonts: Array<string | undefined>): void {
  if (typeof document === "undefined") return;
  const familiesToLoad = new Set<string>();
  for (const cssFamily of fonts) {
    if (!cssFamily) continue;
    const match = STUDIO_FONT_OPTIONS.find((f) => f.cssFamily === cssFamily);
    if (match?.googleFamily) familiesToLoad.add(match.googleFamily);
  }
  if (familiesToLoad.size === 0) return;

  const id = "storra-studio-dynamic-fonts";
  const existing = document.getElementById(id) as HTMLLinkElement | null;
  const currentFamilies = existing?.dataset.families
    ? existing.dataset.families.split("|").filter(Boolean)
    : [];
  const merged = Array.from(new Set([...currentFamilies, ...familiesToLoad]));
  if (existing && merged.length === currentFamilies.length) return;

  const href = `https://fonts.googleapis.com/css2?${merged
    .map((f) => `family=${f}`)
    .join("&")}&display=swap`;
  if (existing) {
    existing.href = href;
    existing.dataset.families = merged.join("|");
  } else {
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.families = merged.join("|");
    document.head.appendChild(link);
  }
}

export function createStudioBlock(
  type: StudioSectionType,
  overrides: Partial<StudioSectionBlock> = {}
): StudioSectionBlock {
  const uid = `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const defaults: Record<StudioSectionType, Omit<StudioSectionBlock, "id">> = {
    hero: { type: "hero", label: "Hero Banner", visible: true, style: { paddingY: "none", containerWidth: "full" } },
    coupons: { type: "coupons", label: "Coupons & Offers", visible: true, style: { paddingY: "sm", containerWidth: "full", textAlign: "center" } },
    categories: { type: "categories", label: "Categories Showcase", visible: true, style: { paddingY: "md", containerWidth: "full", textAlign: "left" } },
    "promo-banners": { type: "promo-banners", label: "Promo Banner Carousel", visible: true, style: { paddingY: "sm", containerWidth: "contained" } },
    "curated-looks": { type: "curated-looks", label: "Curated Looks Gallery", visible: true, style: { paddingY: "md", containerWidth: "full" } },
    discounts: { type: "discounts", label: "Discount Deals", visible: true, style: { paddingY: "md", containerWidth: "full" } },
    featured: { type: "featured", label: "Featured Collections", visible: true, style: { paddingY: "md", containerWidth: "full" }, headerTitle: "Featured Collections" },
    "grocery-essentials": { type: "grocery-essentials", label: "Daily Essentials Grid", visible: true, style: { paddingY: "md", containerWidth: "contained" }, headerTitle: "Daily Essentials & Quick Picks" },
    "b2b-catalog": { type: "b2b-catalog", label: "Wholesale Catalog Grid", visible: true, style: { paddingY: "md", containerWidth: "contained" }, headerTitle: "Wholesale Product Catalog" },
    "custom-banner": {
      type: "custom-banner",
      label: "Custom Promo Section",
      visible: true,
      style: {
        backgroundColor: "#0f172a",
        textColor: "#ffffff",
        mutedTextColor: "#cbd5e1",
        accentColor: "#ffffff",
        accentTextColor: "#0f172a",
        textAlign: "center",
        paddingY: "lg",
        containerWidth: "contained",
        borderRadius: "16px",
        headingScale: "lg",
        shadow: "md",
      },
      customBanner: {
        badge: "FEATURED CAMPAIGN",
        heading: "Crafted for Your Everyday Routine",
        subheading: "Customize every background color, font, alignment, and call-to-action directly in Canva Studio.",
        ctaLabel: "Shop Collection",
        ctaHref: "/products",
        imageUrl: "",
        overlayOpacity: 45,
      },
    },
    "trust-strip": {
      type: "trust-strip",
      label: "Trust & Value Strip",
      visible: true,
      style: {
        backgroundColor: "#ffffff",
        textColor: "#0f172a",
        mutedTextColor: "#64748b",
        textAlign: "left",
        paddingY: "md",
        containerWidth: "contained",
        borderRadius: "16px",
        shadow: "sm",
      },
        trustStrip: {
        items: [
          { icon: "shield", title: "GST Input Credit", subtitle: "Official tax invoices provided" },
          { icon: "truck", title: "Express Dispatch", subtitle: "Fast pan-India delivery" },
          { icon: "sparkles", title: "Verified Quality", subtitle: "Curated directly from source" },
          { icon: "headphones", title: "Dedicated Support", subtitle: "Priority chat & phone help" },
        ],
      },
    },
    "freeform-section": {
      type: "freeform-section",
      label: "Modular Row Section",
      visible: true,
      style: {
        backgroundColor: "#FFFFFF",
        textColor: "#0F172A",
        mutedTextColor: "#475569",
        accentColor: "#2547F4",
        accentTextColor: "#FFFFFF",
        paddingY: "lg",
        containerWidth: "contained",
        textAlign: "left",
      },
      freeform: {
        columnLayout: "2-col-equal",
        gapPx: 28,
        verticalAlign: "center",
        columns: [
          {
            id: "col-1",
            elements: [
              { id: "el-badge-1", type: "badge", text: "CUSTOM SECTION" },
              { id: "el-head-1", type: "heading", level: "h2", text: "Design Any Section Like Canva", style: { fontSizePx: 34 } },
              { id: "el-txt-1", type: "text", text: "Add headings, images, countdown timers, buttons, and multi-column grids with responsive mobile guardrails built in.", style: { fontSizePx: 15 } },
              { id: "el-btn-1", type: "button", text: "Explore Catalog", href: "/products", variant: "solid" },
            ],
          },
          {
            id: "col-2",
            elements: [
              {
                id: "el-img-1",
                type: "image",
                url: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=80",
                alt: "Custom showcase",
                aspectRatio: "4/3",
                objectFit: "cover",
                style: { borderRadius: "16px" },
              },
            ],
          },
        ],
      },
    },
    footer: { type: "footer", label: "Storefront Footer", visible: true, style: { paddingY: "none", containerWidth: "full" } },
  };

  return {
    id: overrides.id || uid,
    ...defaults[type],
    ...overrides,
    style: { ...defaults[type].style, ...(overrides.style || {}) },
  };
}

export function getDefaultStudioBlocks(layoutId?: string | null): StudioSectionBlock[] {
  switch (String(layoutId || "classic").toLowerCase()) {
    case "quick-grocery":
      return [
        createStudioBlock("promo-banners", { id: "promo-banners-1" }),
        createStudioBlock("categories", { id: "categories-1", label: "Shop by Category" }),
        createStudioBlock("grocery-essentials", { id: "grocery-essentials-1" }),
        createStudioBlock("footer", { id: "footer-1" }),
      ];
    case "b2b-wholesale":
      return [
        createStudioBlock("trust-strip", { id: "trust-strip-1", label: "Wholesale Value Props" }),
        createStudioBlock("b2b-catalog", { id: "b2b-catalog-1" }),
        createStudioBlock("footer", { id: "footer-1" }),
      ];
    case "luxury-atelier":
      return [
        createStudioBlock("hero", { id: "hero-1" }),
        createStudioBlock("curated-looks", { id: "curated-looks-1" }),
        createStudioBlock("categories", { id: "categories-1", style: { textAlign: "center" } }),
        createStudioBlock("custom-banner", {
          id: "custom-banner-atelier",
          label: "Atelier Campaign",
          style: {
            backgroundColor: "#14110f",
            textColor: "#f5f1e6",
            mutedTextColor: "#c2bbae",
            accentColor: "#c9a227",
            accentTextColor: "#14110f",
            fontHeading: "'Playfair Display', serif",
            textAlign: "center",
          },
          customBanner: {
            badge: "SEASONAL ATELIER",
            heading: "Quiet Luxury, Handcrafted",
            subheading: "Explore limited-run silhouettes tailored from heirloom textiles.",
            ctaLabel: "Explore The Edit",
            ctaHref: "/products",
          },
        }),
        createStudioBlock("featured", {
          id: "featured-1",
          headerTitle: "Atelier Signatures",
          style: { fontHeading: "'Playfair Display', serif" },
        }),
        createStudioBlock("footer", { id: "footer-1" }),
      ];
    case "electronics-hub":
      return [
        createStudioBlock("custom-banner", {
          id: "custom-banner-tech",
          label: "Tech Spotlight Banner",
          style: {
            backgroundGradient: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #2547f4 100%)",
            textColor: "#ffffff",
            mutedTextColor: "#cbd5e1",
            accentColor: "#ffffff",
            accentTextColor: "#0f172a",
            fontHeading: "'Space Grotesk', sans-serif",
            textAlign: "left",
          },
          customBanner: {
            badge: "NEW RELEASE",
            heading: "Next-Gen Hardware & Accessories",
            subheading: "Official brand warranty, GST input billing, and same-day metro dispatch.",
            ctaLabel: "Shop Flagship Gear",
            ctaHref: "/products",
          },
        }),
        createStudioBlock("trust-strip", { id: "trust-strip-1", label: "Warranty & Dispatch Promises" }),
        createStudioBlock("categories", { id: "categories-1" }),
        createStudioBlock("discounts", { id: "discounts-1" }),
        createStudioBlock("featured", { id: "featured-1", headerTitle: "Flagship Gear & Top Deals" }),
        createStudioBlock("footer", { id: "footer-1" }),
      ];
    case "marketplace-mega":
      return [
        createStudioBlock("promo-banners", { id: "promo-banners-1" }),
        createStudioBlock("coupons", { id: "coupons-1" }),
        createStudioBlock("categories", { id: "categories-1" }),
        createStudioBlock("discounts", { id: "discounts-1" }),
        createStudioBlock("featured", { id: "featured-1", headerTitle: "Top Value Picks Across Departments" }),
        createStudioBlock("trust-strip", { id: "trust-strip-1" }),
        createStudioBlock("footer", { id: "footer-1" }),
      ];
    case "artisan-craft":
      return [
        createStudioBlock("hero", { id: "hero-1" }),
        createStudioBlock("trust-strip", {
          id: "trust-strip-artisan",
          label: "Maker Promises",
          style: { backgroundColor: "#fbf8f3", textColor: "#292524" },
          trustStrip: {
            items: [
              { icon: "sparkles", title: "Small-Batch Craft", subtitle: "Hand-finished by studio makers" },
              { icon: "shield", title: "Ethically Sourced", subtitle: "Natural materials & fair wages" },
              { icon: "truck", title: "Plastic-Free Wrap", subtitle: "Recyclable studio packaging" },
              { icon: "headphones", title: "Concierge Help", subtitle: "Personal gifting assistance" },
            ],
          },
        }),
        createStudioBlock("categories", { id: "categories-1" }),
        createStudioBlock("custom-banner", {
          id: "custom-banner-artisan",
          label: "Artisan Story Strip",
          style: {
            backgroundColor: "#f3ede2",
            textColor: "#292524",
            mutedTextColor: "#57534e",
            accentColor: "#6b4226",
            accentTextColor: "#ffffff",
            fontHeading: "'Lora', serif",
            textAlign: "center",
          },
          customBanner: {
            badge: "OUR CRAFT",
            heading: "Made Slowly for Everyday Rituals",
            subheading: "Discover heirloom homewares and organic goods crafted in small editions.",
            ctaLabel: "Meet the Collection",
            ctaHref: "/products",
          },
        }),
        createStudioBlock("featured", {
          id: "featured-1",
          headerTitle: "Small-Batch Favorites",
          style: { fontHeading: "'Lora', serif" },
        }),
        createStudioBlock("promo-banners", { id: "promo-banners-1" }),
        createStudioBlock("footer", { id: "footer-1" }),
      ];
    default:
      return [
        createStudioBlock("hero", { id: "hero-1" }),
        createStudioBlock("coupons", { id: "coupons-1" }),
        createStudioBlock("categories", { id: "categories-1" }),
        createStudioBlock("promo-banners", { id: "promo-banners-1" }),
        createStudioBlock("curated-looks", { id: "curated-looks-1" }),
        createStudioBlock("discounts", { id: "discounts-1" }),
        createStudioBlock("featured", { id: "featured-1" }),
        createStudioBlock("footer", { id: "footer-1" }),
      ];
  }
}

export interface StudioDesignPreset {
  id: string;
  name: string;
  description: string;
  swatchColors: [string, string, string];
  applyToStyle: (blockType: StudioSectionType, index: number) => Partial<SectionStyleTokens>;
}

export const STUDIO_DESIGN_PRESETS: StudioDesignPreset[] = [
  {
    id: "editorial-ivory",
    name: "Editorial Ivory",
    description: "Warm cream alternating bands with serif headings and centered rhythm",
    swatchColors: ["#FFFFFF", "#F5F3EF", "#14110F"],
    applyToStyle: (type, idx) =>
      type === "hero" || type === "footer"
        ? {}
        : {
            backgroundColor: idx % 2 === 1 ? "#F5F3EF" : "#FFFFFF",
            backgroundGradient: "",
            textColor: "#14110F",
            mutedTextColor: "#5C5751",
            accentColor: "#14110F",
            accentTextColor: "#FFFFFF",
            fontHeading: "'Playfair Display', serif",
            fontBody: "'Inter', sans-serif",
            textAlign: type === "custom-banner" ? "center" : "left",
          },
  },
  {
    id: "emerald-organic",
    name: "Fresh Organic",
    description: "Mint-tinted cards paired with crisp forest greens and modern sans",
    swatchColors: ["#F6FAF8", "#0B5D45", "#C99A3B"],
    applyToStyle: (type, idx) =>
      type === "hero" || type === "footer"
        ? {}
        : {
            backgroundColor: type === "custom-banner" ? "#0B5D45" : idx % 2 === 1 ? "#F6FAF8" : "#FFFFFF",
            backgroundGradient: "",
            textColor: type === "custom-banner" ? "#FFFFFF" : "#0F2620",
            mutedTextColor: type === "custom-banner" ? "#D1FAE5" : "#4C5E58",
            accentColor: type === "custom-banner" ? "#FFFFFF" : "#0B5D45",
            accentTextColor: type === "custom-banner" ? "#0B5D45" : "#FFFFFF",
            fontHeading: "'Plus Jakarta Sans', sans-serif",
            fontBody: "'Inter', sans-serif",
          },
  },
  {
    id: "cobalt-tech",
    name: "Cobalt Tech Pro",
    description: "Sharp geometric headings with cobalt accents for B2B & electronics",
    swatchColors: ["#FFFFFF", "#2547F4", "#0B0F19"],
    applyToStyle: (type, idx) =>
      type === "hero" || type === "footer"
        ? {}
        : {
            backgroundColor: type === "custom-banner" ? "#0B0F19" : idx % 2 === 1 ? "#F1F3FB" : "#FFFFFF",
            backgroundGradient: type === "custom-banner" ? "linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #2547f4 100%)" : "",
            textColor: type === "custom-banner" ? "#FFFFFF" : "#0B0F19",
            mutedTextColor: type === "custom-banner" ? "#CBD5E1" : "#4B5165",
            accentColor: "#2547F4",
            accentTextColor: "#FFFFFF",
            fontHeading: "'Space Grotesk', sans-serif",
            fontBody: "'Inter', sans-serif",
            borderRadius: "8px",
          },
  },
  {
    id: "midnight-gold",
    name: "Midnight Atelier",
    description: "High-contrast dark luxury sections with champagne gold CTAs",
    swatchColors: ["#0B0B0C", "#C9A227", "#F5F1E6"],
    applyToStyle: (type, idx) =>
      type === "hero" || type === "footer"
        ? {}
        : {
            backgroundColor: idx % 2 === 1 ? "#17171A" : "#0B0B0C",
            backgroundGradient: "",
            textColor: "#F5F1E6",
            mutedTextColor: "#B8B3A8",
            accentColor: "#C9A227",
            accentTextColor: "#0B0B0C",
            fontHeading: "'Cormorant Garamond', serif",
            fontBody: "'Inter', sans-serif",
            textAlign: "center",
          },
  },
];
