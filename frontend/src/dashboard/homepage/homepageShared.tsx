import { useState, useEffect, useRef } from "react";
import { ChevronDownIcon, MagnifyingGlassIcon, CheckIcon } from "@heroicons/react/24/outline";

// -¢------¬-¢------¬-¢------¬ Custom UI Dropdown Select Component -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬
export interface CustomDropdownOption<T extends string | number> {
  value: T;
  label: string;
  badge?: string;
}

export interface CustomDropdownSelectProps<T extends string | number> {
  value: T;
  onChange: (value: T) => void;
  options: CustomDropdownOption<T>[];
  placeholder?: string;
  searchable?: boolean;
  className?: string;
}

export function CustomDropdownSelect<T extends string | number>({
  value,
  onChange,
  options,
  placeholder = "Select...",
  searchable = false,
  className = "",
}: CustomDropdownSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      if (searchable) {
        setTimeout(() => searchInputRef.current?.focus(), 50);
      }
    } else {
      setSearch("");
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, searchable]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const selectedOption = options.find((opt) => String(opt.value) === String(value));

  const filteredOptions = searchable && search.trim()
    ? options.filter((opt) => opt.label.toLowerCase().includes(search.toLowerCase()))
    : options;

  return (
    <div ref={containerRef} className={`relative w-full ${isOpen ? "z-40" : "z-10"} ${className}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between px-3.5 py-2.5 bg-slate-50 border rounded-xl text-xs sm:text-sm font-medium transition-all text-left cursor-pointer ${
          isOpen
            ? "bg-white border-indigo-500 ring-2 ring-indigo-500/20 shadow-sm"
            : "border-gray-200 hover:bg-white hover:border-gray-300 text-gray-900"
        }`}
      >
        <span
          className={`truncate ${
            selectedOption && selectedOption.value !== ""
              ? "text-gray-900 font-medium"
              : "text-gray-400 font-normal"
          }`}
        >
          {selectedOption && selectedOption.value !== "" ? selectedOption.label : placeholder}
        </span>
        <div className="flex items-center gap-1.5 ml-2 shrink-0">
          {selectedOption?.badge && (
            <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
              {selectedOption.badge}
            </span>
          )}
          <ChevronDownIcon
            className={`w-4 h-4 text-gray-400 transition-transform duration-200 ${
              isOpen ? "rotate-180 text-indigo-600" : ""
            }`}
          />
        </div>
      </button>

      {isOpen && (
        <div className="absolute z-50 left-0 right-0 mt-1.5 bg-white rounded-xl shadow-xl border border-gray-100 py-1.5 max-h-64 overflow-hidden flex flex-col animate-in fade-in-0 zoom-in-95 duration-100">
          {searchable && options.length > 5 && (
            <div className="p-2 border-b border-gray-100 bg-white shrink-0">
              <div className="relative">
                <MagnifyingGlassIcon className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search categories..."
                  className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-gray-200 rounded-lg text-xs font-medium text-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:bg-white"
                  onClick={(e) => e.stopPropagation()}
                />
              </div>
            </div>
          )}

          <div className="overflow-y-auto max-h-52 p-1 space-y-0.5 scrollbar-thin">
            {filteredOptions.length === 0 ? (
              <div className="py-3 px-3 text-center text-xs text-gray-400 font-light">
                No matching options found
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-xs sm:text-sm rounded-lg transition-colors text-left cursor-pointer ${
                      isSelected
                        ? "bg-indigo-50 text-indigo-700 font-semibold"
                        : "text-gray-700 hover:bg-slate-50 hover:text-gray-900 font-medium"
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="truncate">{opt.label}</span>
                      {opt.badge && (
                        <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.2 rounded-full bg-indigo-100 text-indigo-700 shrink-0">
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    {isSelected && <CheckIcon className="w-4 h-4 text-indigo-600 shrink-0 ml-2" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// -¢------¬-¢------¬-¢------¬ Types -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬

export type BannerType = "DISCOUNT_PANEL" | "CAROUSEL_ITEM" | "PROMO_BANNER";
export type Tab =
  | BannerType
  | "FEATURED"
  | "ANNOUNCEMENT"
  | "HERO"
  | "HEADER"
  | "FOOTER"
  | "THEME"
  | "PRE_FOOTER"
  | "OCCASIONS"
  | "CATEGORIES";

export interface NavbarTemplateData {
  bgColor?: string;
  textColor?: string;
}

export interface NavbarConfig {
  activeTemplate: 1 | 2 | 3 | 4 | 5 | 6;
  templates?: Record<string, NavbarTemplateData>;
}

export const DEFAULT_NAVBAR: NavbarConfig = {
  activeTemplate: 1,
  templates: {
    "1": {},
    "2": {},
    "3": {},
    "4": {},
    "5": {},
    "6": {},
  },
};

export const NAVBAR_DEFAULT_COLORS: Record<
  string,
  { bg: string; text: string; bgLabel: string; textLabel: string }
> = {
  "1": { bg: "#0a0a0a", text: "#ffffff", bgLabel: "Obsidian Noir (#0a0a0a)", textLabel: "White (#ffffff)" },
  "2": { bg: "#fcfbf9", text: "#1c1917", bgLabel: "Off-white Editorial (#fcfbf9)", textLabel: "Stone-900 (#1c1917)" },
  "3": { bg: "#0f172a", text: "#ffffff", bgLabel: "Indigo Aurora Gradient", textLabel: "White (#ffffff)" },
  "4": { bg: "#ffffff", text: "#111827", bgLabel: "Pure White (#ffffff)", textLabel: "Gray-900 (#111827)" },
  "5": { bg: "#ffffff", text: "#111827", bgLabel: "Pure White (#ffffff)", textLabel: "Gray-900 (#111827)" },
  "6": { bg: "#ffffff", text: "#111827", bgLabel: "Pure White (#ffffff)", textLabel: "Gray-900 (#111827)" },
};

export const NAVBAR_TEMPLATE_LABELS: Record<string, { name: string; desc: string; tag: string }> = {
  "1": {
    name: "Dark Professional",
    desc: "Obsidian noir background with crisp white typography, micro-lift pill links, and sleek circular icons.",
    tag: "Pairs with Footer 1",
  },
  "2": {
    name: "Light Editorial",
    desc: "Refined off-white magazine canvas with centered small baseline active indicators and curated classic buttons.",
    tag: "Pairs with Footer 2",
  },
  "3": {
    name: "Gradient with Aurora",
    desc: "Deep indigo & slate glowing backdrop with luminous tech pills and matching neon focus accents.",
    tag: "Pairs with Footer 3",
  },
  "4": {
    name: "Minimal Centered",
    desc: "Pure white balanced layout with centered brand mark, subtle micro-dot indicator, and airy spacing.",
    tag: "Pairs with Footer 4",
  },
  "5": {
    name: "Sleek Boutique Slim",
    desc: "Ultra-slim luxury boutique single-row header with uppercase typography and minimalist action icons.",
    tag: "Pairs with Footer 5",
  },
  "6": {
    name: "Split Statement",
    desc: "Bold modern asymmetric high-fashion design with sculpted squircle tabs and magnetic spring physics.",
    tag: "Pairs with Footer 6",
  },
};


export interface HomeBanner {
  id: string;
  type: BannerType;
  title: string;
  image: string;
  link?: string | null;
  discount: string | null;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
}

export interface SectionHeader {
  title: string;
  subtitle: string;
}

export interface FeaturedProduct {
  id: string;
  name: string;
  code: string;
  image?: string;
  price: number;
  isFeatured: boolean;
  featuredOrder: number | null;
  category?: { id: string; name: string };
}

export interface HeroTemplateData {
  title: string;
  subtitle: string;
  ctaText: string;
  ctaLink: string;
  bgImage?: string;
  accentText?: string;
  images?: string[];
  imageTitles?: string[];
  imageLinks?: string[];
  imageSubtitles?: string[];
  highlightText?: string;
  badgeText?: string;
}

export interface HeroConfig {
  activeTemplate: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  templates: Record<string, HeroTemplateData>;
}

export interface FooterLinkItem {
  label: string;
  url: string;
}

export interface FooterLinkColumn {
  heading: string;
  links: FooterLinkItem[];
}

export interface FooterTemplateData {
  tagline: string;
  showCompanyName?: boolean;
  blendLogoWithBg?: boolean;
  newsletterTitle?: string;
  instagramLink?: string;
  facebookLink?: string;
  twitterLink?: string;
  mailLink?: string;
  /** Templates 1/2/3/5/6's "Shop / Company / Support"-style link grid — always exactly
   * 3 columns to match those templates' fixed layouts. Template 4 has no link grid. */
  linkColumns?: FooterLinkColumn[];
  bgColor?: string;
  textColor?: string;
}

export interface FooterConfig {
  activeTemplate: 1 | 2 | 3 | 4 | 5 | 6;
  templates: Record<string, FooterTemplateData>;
}

export const DEFAULT_LINK_COLUMNS: FooterLinkColumn[] = [
  { heading: "Shop", links: [{ label: "New Arrivals", url: "/products" }, { label: "Best Sellers", url: "/products" }] },
  { heading: "Company", links: [{ label: "Our Story", url: "/about" }, { label: "Terms & Conditions", url: "/terms" }, { label: "Privacy Policy", url: "/privacy" }] },
  { heading: "Support", links: [{ label: "Help Center", url: "/help" }, { label: "Contact Us", url: "/contact" }] },
];

// ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ Defaults ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬

export const DEFAULT_HERO: HeroConfig = {
  activeTemplate: 1,
  templates: {
    "1": {
      title: "Summer styles are finally here",
      subtitle:
        "This year, our new summer collection will shelter you from the harsh elements of a world that doesn't care if you live or die.",
      ctaText: "Shop Collection",
      ctaLink: "/products",
    },
    "2": {
      title: "New Arrivals Just Dropped",
      subtitle: "Discover our latest curated pieces made for the modern era.",
      ctaText: "Explore Collection",
      ctaLink: "/products",
      accentText: "SS26 Collection",
      bgImage: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&q=85&w=2000",
    },
    "3": {
      title: "Elegance Redefined",
      subtitle: "Timeless. Modern. Yours.",
      ctaText: "Shop Now",
      ctaLink: "/products",
      accentText: "New Season",
    },
    "4": {
      title: "Lets Create your Own Style",
      subtitle:
        "It is a long established fact that a reader will be distracted by the readable content of a page.",
      ctaText: "Shop Now",
      ctaLink: "/products",
      accentText: "Trendy Collections",
      highlightText: "Create",
      badgeText: "25%\nDiscount on Everything",
      bgImage: "",
    },
    "5": {
      title: "Elevate Your Style With Bold Fashion",
      subtitle: "Discover our latest curated pieces for the season.",
      ctaText: "Explore Collections",
      ctaLink: "/products",
      accentText: "New Season / Avant-Garde Collection",
      images: [
        "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1501196354995-cbb51c65aaea?auto=format&fit=crop&q=80&w=800",
      ],
    },
    "6": {
      title: "The SS26 Campaign",
      subtitle: "Discover our latest curated edits and signature pieces.",
      ctaText: "Explore All",
      ctaLink: "/products",
      accentText: "New Campaign",
      images: [
        "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&q=80&w=1000",
        "https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&q=80&w=1000",
        "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=1000",
      ],
      imageTitles: [
        "Shop Chains",
        "Shop Rings",
        "SS26 Campaign: Out Now",
      ],
      imageLinks: [
        "/products",
        "/products",
        "/products",
      ],
      imageSubtitles: [
        "",
        "",
        "SOURCE MATERIAL",
      ],
    },
    "7": {
      title: "Simplicity Is The Ultimate Sophistication",
      subtitle: "Considered pieces, made to last. No noise — just great design.",
      ctaText: "Shop Now",
      ctaLink: "/products",
      accentText: "The Collection",
    },
    "8": {
      title: "Curious What Else We've Created?",
      subtitle:
        "Explore our latest collection of handcrafted fashion, signature jewelry, and artisanal creations made for the modern aesthetic.",
      ctaText: "Explore Projects",
      ctaLink: "/products",
      accentText: "Behind the Designs",
      images: [
        "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=800",
        "https://images.unsplash.com/photo-1501196354995-cbb51c65aaea?auto=format&fit=crop&q=80&w=800",
      ],
    },
    "9": {
      title: "",
      subtitle: "",
      ctaText: "",
      ctaLink: "",
      images: [
        "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&q=85&w=1920",
        "https://images.unsplash.com/photo-1469334031218-e382a71b716b?auto=format&fit=crop&q=85&w=1920",
        "https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&q=85&w=1920",
        "https://images.unsplash.com/photo-1441984904996-e0b6ba687e04?auto=format&fit=crop&q=85&w=1920",
        "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&q=85&w=1920",
      ],
    },
    "10": {
      title: "Festive",
      highlightText: "Sale",
      subtitle: "Flat 50% OFF +\nExtra Rs.1000/- OFF",
      ctaText: "Explore More",
      ctaLink: "/products",
      bgImage: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=85&w=2400",
    },
  },
};

export const DEFAULT_FOOTER: FooterConfig = {
  activeTemplate: 1,
  templates: {
    "1": {
      tagline:
        "We are a design house dedicated to the art of Indian textile. Our mission is to keep the loom alive while dressing the future.",
      instagramLink: "https://instagram.com",
      facebookLink: "https://facebook.com",
      twitterLink: "https://twitter.com",
      mailLink: "info@yourbrand.com",
      linkColumns: DEFAULT_LINK_COLUMNS,
      blendLogoWithBg: false,
    },
    "2": {
      tagline: "Crafting timeless Indian fashion for the modern world.",
      instagramLink: "https://instagram.com",
      facebookLink: "https://facebook.com",
      twitterLink: "https://twitter.com",
      mailLink: "info@yourbrand.com",
      linkColumns: DEFAULT_LINK_COLUMNS,
      blendLogoWithBg: true,
    },
    "3": {
      tagline: "From our looms to your wardrobe -- authentically Indian.",
      newsletterTitle: "Stay in the loop",
      instagramLink: "https://instagram.com",
      facebookLink: "https://facebook.com",
      twitterLink: "https://twitter.com",
      mailLink: "info@yourbrand.com",
      linkColumns: DEFAULT_LINK_COLUMNS,
      blendLogoWithBg: false,
    },
    "4": {
      tagline: "Thank you for being part of our story.",
      instagramLink: "https://instagram.com",
      facebookLink: "https://facebook.com",
      twitterLink: "https://twitter.com",
      mailLink: "info@yourbrand.com",
      blendLogoWithBg: true,
    },
    "5": {
      tagline: "Celebrate the season with us.",
      instagramLink: "https://instagram.com",
      facebookLink: "https://facebook.com",
      twitterLink: "https://twitter.com",
      mailLink: "info@yourbrand.com",
      linkColumns: DEFAULT_LINK_COLUMNS,
      blendLogoWithBg: false,
    },
    "6": {
      tagline: "Designed with care, worn with pride.",
      instagramLink: "https://instagram.com",
      facebookLink: "https://facebook.com",
      twitterLink: "https://twitter.com",
      mailLink: "info@yourbrand.com",
      linkColumns: DEFAULT_LINK_COLUMNS,
      blendLogoWithBg: true,
    },
  },
};

export const DEFAULT_ANNOUNCEMENT_TEXT =
  "Free shipping on orders above ₹999 | New arrivals every week | 100% authentic products | Secure payments";

export const emptyForm = {
  type: "DISCOUNT_PANEL" as BannerType,
  title: "",
  link: "",
  discount: "",
  description: "",
  sortOrder: "0",
  isActive: true,
};

export const HERO_TEMPLATE_LABELS: Record<string, { name: string; desc: string }> = {
  "1": {
    name: "Editorial Split",
    desc: "Text left, asymmetric image grid right — modern editorial look",
  },
  "2": {
    name: "Cinematic Full-width",
    desc: "Large background image with overlay text — dramatic & immersive",
  },
  "3": {
    name: "Dark Minimal Centered",
    desc: "Dark gradient bg, oversized bold typography — high fashion feel",
  },
  "4": {
    name: "Product Spotlight",
    desc: "White bg, text left + single product image right with decorative shapes & badge",
  },
  "5": {
    name: "Fashion Collage Gallery",
    desc: "Centered headline with an elegant 5-column editorial image collage layout below",
  },
  "6": {
    name: "Editorial Triptych",
    desc: "3-image high-fashion split banner with custom editable headline and link for each image",
  },
  "7": {
    name: "Minimal Statement",
    desc: "Oversized type-only hero, no photography needed — safest choice if you don't have hero imagery ready",
  },
  "8": {
    name: "3D Curved Gallery Arc",
    desc: "Panoramic 3D curved arc ribbon of 7 images with centered headline & subtitle",
  },
  "9": {
    name: "5-Banner Auto Carousel",
    desc: "Widescreen 5-banner auto carousel with referral aspect ratio (2.65:1 • 1920 × 720 px), curved edges, frosted arrows, counter pill & indicator dots",
  },
  "10": {
    name: "Festive Editorial Banner",
    desc: "Luxury banner with high-contrast serif headline, cursive script accent, discount offer text, and outline CTA button",
  },
};

export const FOOTER_TEMPLATE_LABELS: Record<string, { name: string; desc: string }> = {
  "1": {
    name: "Dark Professional",
    desc: "Dark background, multi-column grid -- classic & sophisticated",
  },
  "2": {
    name: "Light Editorial",
    desc: "Clean white background, brand-forward -- minimal & modern",
  },
  "3": {
    name: "Gradient with Newsletter",
    desc: "Indigo-to-slate gradient + email signup -- bold & engaging",
  },
  "4": {
    name: "Minimal Centered",
    desc: "Single centered column, no link grid -- pairs with a minimalist storefront",
  },
  "5": {
    name: "Festive Accent Band",
    desc: "Solid theme-primary band with centered branding -- carries the brand color to the page bottom",
  },
  "6": {
    name: "Split Statement",
    desc: "Large brand statement on the left, compact link columns on the right",
  },
};

export const FOOTER_DEFAULT_COLORS: Record<
  string,
  { bg: string; text: string; bgLabel: string; textLabel: string }
> = {
  "1": { bg: "#0a0a0a", text: "#ffffff", bgLabel: "Dark Charcoal (#0a0a0a)", textLabel: "White (#ffffff)" },
  "2": { bg: "#f9fafb", text: "#1f2937", bgLabel: "Off-white (#f9fafb)", textLabel: "Dark Slate (#1f2937)" },
  "3": { bg: "#0f172a", text: "#ffffff", bgLabel: "Indigo Navy Gradient", textLabel: "White (#ffffff)" },
  "4": { bg: "#ffffff", text: "#1f2937", bgLabel: "Pure White (#ffffff)", textLabel: "Dark Slate (#1f2937)" },
  "5": { bg: "#4f46e5", text: "#ffffff", bgLabel: "Theme Primary", textLabel: "Theme Contrast Ink" },
  "6": { bg: "#ffffff", text: "#1f2937", bgLabel: "Pure White (#ffffff)", textLabel: "Dark Slate (#1f2937)" },
};

// Announcement Bar / Banner Carousel / Discount Panels / Featured Collections have no
// per-template content (see saveSectionTemplate above) — only Template 1 exists so far,
// more land here the same way Hero/Footer's label maps grew.
export const ANNOUNCEMENT_TEMPLATE_LABELS: Record<string, { name: string; desc: string }> = {
  "1": { name: "Scrolling Marquee", desc: "Dark strip, items scroll continuously -- classic ticker" },
  "2": { name: "Static Fade Cycle", desc: "One message at a time, centered, cross-fades to the next -- calmer than the marquee" },
  "3": { name: "Dismissible Pill", desc: "A floating rounded pill the customer can close for the session -- shows only the first message" },
  "4": { name: "Icon Colored Band", desc: "Full-width band in your accent color with a megaphone icon, cross-fading between messages" },
};
export const CAROUSEL_TEMPLATE_LABELS: Record<string, { name: string; desc: string; ratio?: string; sizeHint?: string }> = {
  "1": {
    name: "Auto-scroll Row",
    desc: "Images glide horizontally, pauses on hover",
    ratio: "16:9",
    sizeHint: "1920 × 1080 px (or 1280 × 720 px)",
  },
  "2": {
    name: "Auto Multi-Carousel",
    desc: "Single-line auto carousel with side-by-side cards, peek effect & controls",
    ratio: "2:1",
    sizeHint: "1200 × 600 px (or 1600 × 800 px)",
  },
  "3": {
    name: "Full-bleed Slider",
    desc: "One large banner at a time, auto-advancing with dots and arrows",
    ratio: "2.1:1 / 21:9",
    sizeHint: "1920 × 914 px (or 2000 × 950 px)",
  },
  "4": {
    name: "Split Showcase",
    desc: "Single-line 2-split cards with left & right navigation arrows",
    ratio: "2.2:1 (or 16:9)",
    sizeHint: "1600 × 750 px (or 1200 × 550 px)",
  },
};
export const DISCOUNT_TEMPLATE_LABELS: Record<string, { name: string; desc: string; ratio?: string; sizeHint?: string }> = {
  "1": {
    name: "Split Grid",
    desc: "Side-by-side full banner images in one line with left & right navigation arrows",
    ratio: "2:1",
    sizeHint: "1600 × 800 px (or 1200 × 600 px)",
  },
  "2": {
    name: "Triple Showcase",
    desc: "3 elegant wide banners in one horizontal line with smooth sliding arrows",
    ratio: "16:9",
    sizeHint: "1200 × 675 px (or 960 × 540 px)",
  },
  "3": {
    name: "Cinematic Panorama",
    desc: "Single full-width wide editorial banner with slider navigation",
    ratio: "3.2:1",
    sizeHint: "1920 × 600 px (or 1600 × 500 px)",
  },
};
export const FEATURED_TEMPLATE_LABELS: Record<string, { name: string; desc: string }> = {
  "1": { name: "Horizontal Scroll", desc: "Card row with left/right scroll arrows" },
  "2": { name: "Static Grid", desc: "Every product visible at once in a responsive grid — no scrolling needed" },
  "3": { name: "Spotlight Carousel", desc: "Full portrait hero showcase with an interactive thumbnail strip" },
  "4": { name: "Editorial List", desc: "Magazine-style stacked rows with large images and more room for product info" },
};

// ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ Component ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬

// Compact picker for the 4 presentation-only sections — a smaller cousin of the Hero/
// Footer template grid above (no per-template "Edit content" step, since there's no
// per-template content: just "which layout renders this section's existing data").
export const SectionTemplatePicker = ({
  labels,
  activeTemplate,
  onSelect,
  disabled,
}: {
  labels: Record<string, { name: string; desc: string; ratio?: string; sizeHint?: string }>;
  activeTemplate: number;
  onSelect: (n: number) => void;
  disabled?: boolean;
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 mb-6">
    {Object.entries(labels).map(([key, label]) => {
      const isActive = String(activeTemplate) === key;
      return (
        <button
          key={key}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(Number(key))}
          className={`text-left border-2 rounded-xl p-4 transition-all disabled:opacity-60 disabled:cursor-not-allowed flex flex-col justify-between ${
            isActive
              ? "border-indigo-500 bg-indigo-50/60 shadow-sm shadow-indigo-100"
              : "border-gray-200 hover:border-indigo-300"
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-1">
              <p className="text-sm font-bold text-gray-900">{label.name}</p>
              {isActive && (
                <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-600 bg-indigo-100 px-2 py-0.5 rounded-full">
                  Active
                </span>
              )}
            </div>
            <p className="text-xs text-gray-500 leading-snug">{label.desc}</p>
          </div>
          {label.ratio && (
            <div className="mt-3 pt-2 border-t border-gray-200 flex flex-wrap items-center justify-between gap-1 text-[11px]">
              <span className="font-semibold text-indigo-700 bg-indigo-100/70 px-1.5 py-0.5 rounded text-[10px]">
                {label.ratio}
              </span>
              {label.sizeHint && (
                <span className="text-gray-600 text-[10px] font-mono font-medium whitespace-normal">
                  {label.sizeHint}
                </span>
              )}
            </div>
          )}
        </button>
      );
    })}
  </div>
);
