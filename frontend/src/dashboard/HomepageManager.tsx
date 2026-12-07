import { useState, useEffect, useRef, useCallback } from "react";
import api from "../utils/api";
import toast from "react-hot-toast";
import { useBodyScrollLock } from "../hooks/useBodyScrollLock";
import { useStaffPermissions } from "../context/StaffPermissionContext";
import { useAuth } from "../context/AuthContext";
import {
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  ArrowsUpDownIcon,
  PhotoIcon,
  CheckIcon,
  CheckCircleIcon,
  XCircleIcon,
  StarIcon,
  MagnifyingGlassIcon,
  SpeakerWaveIcon,
  RectangleStackIcon,
  PhotoIcon as HeroPhotoIcon,
  Squares2X2Icon,
  SparklesIcon,
  ChevronDownIcon,
  SwatchIcon,
  ComputerDesktopIcon,
  XMarkIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";
import CanvaStudioWorkspace, { StudioDrawerTarget } from "./studio/CanvaStudioWorkspace";
import { THEMES, DEFAULT_THEME_ID } from "../utils/themes";
import { OCCASION_PRESETS, type OccasionPreset } from "../utils/occasionPresets";
import { FESTIVE_ANNOUNCEMENTS } from "../components/AnnouncementBar";

import { StarIcon as StarSolidIcon } from "@heroicons/react/24/solid";
import { formatDiscountBadge } from "../utils/product";
import {
  PreFooterConfig,
  PreFooterBannerItem,
  DEFAULT_PRE_FOOTER_CONFIG,
} from "../components/PreFooterBannerSlider";
import {
  FeaturedCategorySlot,
  FeaturedCategoriesConfig,
  DEFAULT_FEATURED_CATEGORIES_CONFIG,
} from "../components/AlternatingShowcase";

import {
  CustomDropdownSelect,
  BannerType,
  Tab,
  NavbarTemplateData,
  NavbarConfig,
  DEFAULT_NAVBAR,
  NAVBAR_DEFAULT_COLORS,
  NAVBAR_TEMPLATE_LABELS,
  HomeBanner,
  SectionHeader,
  FeaturedProduct,
  HeroTemplateData,
  HeroConfig,
  FooterLinkItem,
  FooterLinkColumn,
  FooterTemplateData,
  FooterConfig,
  DEFAULT_LINK_COLUMNS,
  DEFAULT_HERO,
  DEFAULT_FOOTER,
  DEFAULT_ANNOUNCEMENT_TEXT,
  emptyForm,
  HERO_TEMPLATE_LABELS,
  FOOTER_TEMPLATE_LABELS,
  FOOTER_DEFAULT_COLORS,
  ANNOUNCEMENT_TEMPLATE_LABELS,
  CAROUSEL_TEMPLATE_LABELS,
  DISCOUNT_TEMPLATE_LABELS,
  FEATURED_TEMPLATE_LABELS,
  SectionTemplatePicker,
} from "./homepage/homepageShared";
import { ThemeTabPanel } from "./homepage/ThemeTabPanel";
import { BannerModals } from "./homepage/BannerModals";
import { AnnouncementTabPanel } from "./homepage/AnnouncementTabPanel";
import { CategoriesTabPanel } from "./homepage/CategoriesTabPanel";

export default function HomepageManager() {
  // hasPermission() already returns true unconditionally for ADMIN/SUPER_ADMIN (see
  // StaffPermissionContext.tsx) — a STAFF member without the specific permission below
  // is the only case any of these come back false. This page previously had NO
  // permission awareness at all: every Save/Add/Delete/Toggle control rendered fully
  // interactive regardless of what the logged-in staff member actually had, so clicking
  // one just produced a raw {"message":"You do not have permission..."} network 403 with
  // no warning. Each handler below now checks up front and shows a clear toast instead.
  const { hasPermission } = useStaffPermissions();
  const { user } = useAuth();
  const canBannerAdd = hasPermission("BANNER_ADD");
  const canBannerEdit = hasPermission("BANNER_EDIT");
  const canBannerDelete = hasPermission("BANNER_DELETE");
  const NO_PERMISSION_MSG = "You don't have permission to make changes here — ask an admin to grant it.";
  // The announcement-bar endpoints (/admin/company-settings, /admin/announcement-toggle)
  // are role-gated ADMIN-only on the backend (see admin.routes.ts) — not staff-permission
  // aware at all, unlike everything else on this page. No BANNER_* permission unlocks
  // them, so this is a flat role check rather than hasPermission(...).
  const isStaff = user.role === "STAFF";

  const [contentDrawerOpen, setContentDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("ANNOUNCEMENT");

  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [discountSection, setDiscountSection] = useState<SectionHeader>({
    title: "SHOP NOW AND SAVE 30%",
    subtitle: "Grace at a Great Price! Sarees on Discount",
  });
  const [carouselSection, setCarouselSection] = useState<SectionHeader>({
    title: "Curated Looks For You",
    subtitle: "",
  });
  const [featuredSection, setFeaturedSection] = useState<SectionHeader>({
    title: "Featured Collections",
    subtitle: "",
  });
  const [promoSection, setPromoSection] = useState<SectionHeader>({
    title: "Special Offers",
    subtitle: "",
  });
  const [loading, setLoading] = useState(true);
  const [configLoading, setConfigLoading] = useState(true);

  // Announcement state
  const [announcementText, setAnnouncementText] = useState(
    DEFAULT_ANNOUNCEMENT_TEXT,
  );
  const [announcementEnabled, setAnnouncementEnabled] = useState(false);
  const [togglingAnnouncement, setTogglingAnnouncement] = useState(false);
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);

  // Hero config state
  const [heroConfig, setHeroConfig] = useState<HeroConfig>(DEFAULT_HERO);
  const [savingHero, setSavingHero] = useState(false);
  const [editingHeroTemplate, setEditingHeroTemplate] = useState<string | null>(
    null,
  );
  const [heroForm, setHeroForm] = useState<HeroTemplateData>(
    DEFAULT_HERO.templates["1"],
  );

  // Navbar config state
  const [navbarConfig, setNavbarConfig] = useState<NavbarConfig>(() => {
    try {
      const cached = localStorage.getItem("crm_navbar_cache");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed.activeTemplate === "number") {
          return { ...DEFAULT_NAVBAR, ...parsed };
        }
      }
    } catch {}
    return DEFAULT_NAVBAR;
  });
  const [savingNavbar, setSavingNavbar] = useState(false);
  const [editingNavbarTemplate, setEditingNavbarTemplate] = useState<string | null>(null);
  const [navbarForm, setNavbarForm] = useState<NavbarTemplateData>({});

  // Footer config state
  const [footerConfig, setFooterConfig] =
    useState<FooterConfig>(DEFAULT_FOOTER);
  const [savingFooter, setSavingFooter] = useState(false);
  const [editingFooterTemplate, setEditingFooterTemplate] = useState<
    string | null
  >(null);
  const [footerForm, setFooterForm] = useState<FooterTemplateData>(
    DEFAULT_FOOTER.templates["1"],
  );

  // Pre-footer config state
  const [preFooterConfig, setPreFooterConfig] =
    useState<PreFooterConfig>(DEFAULT_PRE_FOOTER_CONFIG);
  const [savingPreFooter, setSavingPreFooter] = useState(false);
  const [uploadingPreFooterSlot, setUploadingPreFooterSlot] = useState<number | null>(null);

  // Additional category showcases state (Featured Sections 2-5)
  const [featuredCatConfig, setFeaturedCatConfig] =
    useState<FeaturedCategoriesConfig>(DEFAULT_FEATURED_CATEGORIES_CONFIG);
  const [savingFeaturedCategories, setSavingFeaturedCategories] = useState(false);
  const [allCategoriesList, setAllCategoriesList] = useState<{ id: string; name: string }[]>([]);

  // Storefront theme state — themeId is the saved/live value; draftThemeId is what's
  // currently selected in the picker but not yet saved (drives the instant preview via
  // StorefrontPreviewFrame's previewThemeId prop, independent of what's actually live).
  const [themeId, setThemeId] = useState<string>(DEFAULT_THEME_ID);
  const [draftThemeId, setDraftThemeId] = useState<string>(DEFAULT_THEME_ID);
  const [draftLayoutId, setDraftLayoutId] = useState<string>("classic");
  const [customButtonBg, setCustomButtonBg] = useState<string>("");
  const [customButtonText, setCustomButtonText] = useState<string>("");
  const [draftButtonBg, setDraftButtonBg] = useState<string>("");
  const [draftButtonText, setDraftButtonText] = useState<string>("");
  // Category card shape state ('square' | 'circle')
  const [categoryShape, setCategoryShape] = useState<"square" | "circle">("square");
  const [draftCategoryShape, setDraftCategoryShape] = useState<"square" | "circle">("square");
  const [savingCategoryShape, setSavingCategoryShape] = useState(false);

  // Presentation-only template choices for the 4 sections that have no per-template
  // content of their own (see companySettings.controller.ts's SECTION_TEMPLATE_KEYS) —
  // just which hand-built layout renders the same announcement text / banner rows /
  // featured products. Only "1" exists today; more land here the same way Hero/Footer's
  // template numbers grew, with zero change to sections nobody has re-picked.
  const [announcementTemplate, setAnnouncementTemplate] = useState(1);
  const [carouselTemplate, setCarouselTemplate] = useState(1); // PROMO_BANNER / "Banner Carousel" tab
  const [discountTemplate, setDiscountTemplate] = useState(1);
  const [featuredTemplate, setFeaturedTemplate] = useState(1);
  const [savingTheme, setSavingTheme] = useState(false);

  // Occasion presets state
  const [activeOccasionId, setActiveOccasionId] = useState<string | null>(null);
  const [applyingPreset, setApplyingPreset] = useState(false);
  const [disablingOccasion, setDisablingOccasion] = useState(false);

  // Bumped after every successful save that changes real storefront content — the
  // single shared preview's src is otherwise fixed for its whole mounted lifetime (see
  // StorefrontPreviewFrame's own comment), so this is what tells it to actually go
  // fetch what was just saved instead of continuing to show stale, first-load content.
  const [previewReloadToken, setPreviewReloadToken] = useState(0);
  const refreshPreview = () => setPreviewReloadToken((n) => n + 1);

  // Featured products state
  const [featuredProducts, setFeaturedProducts] = useState<FeaturedProduct[]>(
    [],
  );
  const [featuredLoading, setFeaturedLoading] = useState(false);
  const [featuredSearch, setFeaturedSearch] = useState("");
  const [featuredFilter, setFeaturedFilter] = useState<
    "ALL" | "FEATURED_ONLY" | "UNFEATURED_ONLY"
  >("ALL");
  const [featuredPage, setFeaturedPage] = useState(1);
  const [featuredTotalPages, setFeaturedTotalPages] = useState(1);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [orderSavingId, setOrderSavingId] = useState<string | null>(null);
  const [orderEditId, setOrderEditId] = useState<string | null>(null);
  const [orderInput, setOrderInput] = useState("");

  // Header edit state (for DISCOUNT/CAROUSEL/FEATURED/PROMO section headers)
  const [editingSection, setEditingSection] = useState<
    "DISCOUNT" | "CAROUSEL" | "FEATURED" | "PROMO" | null
  >(null);
  const [sectionForm, setSectionForm] = useState({ title: "", subtitle: "" });
  const [savingSection, setSavingSection] = useState(false);

  // Banner modal
  const [showModal, setShowModal] = useState(false);
  const [bannerToDelete, setBannerToDelete] = useState<HomeBanner | null>(null);
  useBodyScrollLock(showModal || contentDrawerOpen || !!bannerToDelete);
  const [editBanner, setEditBanner] = useState<HomeBanner | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingHeroImage, setUploadingHeroImage] = useState<number | null>(
    null,
  );
  const [uploadingBgImage, setUploadingBgImage] = useState(false);

  // ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ Fetch ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬

  const fetchBanners = useCallback(async () => {
    try {
      setLoading(true);
      const { data } = await api.get("/home-banners/admin");
      setBanners(data.banners);
      setDiscountSection(data.discountSection);
      if (data.carouselSection) setCarouselSection(data.carouselSection);
      if (data.featuredSection) setFeaturedSection(data.featuredSection);
      if (data.promoSection) setPromoSection(data.promoSection);
    } catch {
      toast.error("Failed to load homepage banners");
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchHomepageConfig = useCallback(async () => {
    try {
      setConfigLoading(true);
      const [settingsResp, configResp] = await Promise.all([
        api.get("/admin/company-settings"),
        api.get("/admin/homepage-config"),
      ]);
      const announcementRaw: string =
        settingsResp.data?.settings?.ANNOUNCEMENT_BAR ?? "";
      if (announcementRaw) setAnnouncementText(announcementRaw);
      const enabledVal: string =
        settingsResp.data?.settings?.ANNOUNCEMENT_BAR_ENABLED ?? "true";
      setAnnouncementEnabled(enabledVal !== "false");
      // `templates` is deep-merged per key (not shallow-spread) — a store's saved
      // HERO_CONFIG/FOOTER_CONFIG blob predates whichever templates were added after it
      // was first saved, so a shallow `{...DEFAULT_HERO, ...fetched}` would silently
      // drop any newly-added template's defaults the moment ANY template had ever been
      // saved (fetched.templates entirely replacing DEFAULT_HERO.templates instead of
      // filling in what's missing). Mirrors HeroSection.tsx's own per-key merge.
      if (configResp.data?.heroConfig) {
        const fetchedHero = configResp.data.heroConfig;
        const mergedHero: HeroConfig = {
          activeTemplate: fetchedHero.activeTemplate ?? DEFAULT_HERO.activeTemplate,
          templates: Object.fromEntries(
            Object.keys(DEFAULT_HERO.templates).map((key) => [
              key,
              { ...DEFAULT_HERO.templates[key], ...fetchedHero.templates?.[key] },
            ]),
          ),
        };
        setHeroConfig(mergedHero);
        try {
          localStorage.setItem("crm_hero_config_cache", JSON.stringify(mergedHero));
        } catch {}
      }
      if (configResp.data?.navbarConfig) {
        const fetchedNavbar = configResp.data.navbarConfig;
        const mergedNavbar: NavbarConfig = {
          activeTemplate: fetchedNavbar.activeTemplate ?? DEFAULT_NAVBAR.activeTemplate,
          templates: {
            ...DEFAULT_NAVBAR.templates,
            ...(fetchedNavbar.templates || {}),
          },
        };
        setNavbarConfig(mergedNavbar);
        try {
          localStorage.setItem("crm_navbar_cache", JSON.stringify(mergedNavbar));
        } catch {
          // ignore
        }
      }
      if (configResp.data?.footerConfig) {
        const fetchedFooter = configResp.data.footerConfig;
        const mergedFooter = {
          activeTemplate: fetchedFooter.activeTemplate ?? DEFAULT_FOOTER.activeTemplate,
          templates: Object.fromEntries(
            Object.keys(DEFAULT_FOOTER.templates).map((key) => [
              key,
              { ...DEFAULT_FOOTER.templates[key], ...fetchedFooter.templates?.[key] },
            ]),
          ),
        };
        setFooterConfig(mergedFooter as FooterConfig);
        try {
          localStorage.setItem("crm_footer_config_cache", JSON.stringify(mergedFooter));
        } catch {
          // ignore
        }
      }
      if (configResp.data?.preFooterConfig) {
        const fetchedPreFooter = configResp.data.preFooterConfig;
        setPreFooterConfig({
          enabled: fetchedPreFooter.enabled ?? DEFAULT_PRE_FOOTER_CONFIG.enabled,
          autoplaySpeed: fetchedPreFooter.autoplaySpeed ?? DEFAULT_PRE_FOOTER_CONFIG.autoplaySpeed,
          banners: Array.isArray(fetchedPreFooter.banners) ? fetchedPreFooter.banners : [],
        });
      }
      if (configResp.data?.featuredCategoriesConfig) {
        const fetchedCatConfig = configResp.data.featuredCategoriesConfig;
        setFeaturedCatConfig({
          slots:
            Array.isArray(fetchedCatConfig.slots) && fetchedCatConfig.slots.length > 0
              ? fetchedCatConfig.slots
              : DEFAULT_FEATURED_CATEGORIES_CONFIG.slots,
        });
      }
      // Hydrate the layout archetype from server so the preview shows the correct layout
      const fetchedLayoutId = configResp.data?.themeLayoutId;
      if (fetchedLayoutId) {
        setDraftLayoutId(fetchedLayoutId);
      }

      const fetchedThemeConfig = configResp.data?.themeConfig;
      const fetchedThemeId: string | undefined = fetchedThemeConfig?.themeId;
      if (fetchedThemeId) {
        setThemeId(fetchedThemeId);
        setDraftThemeId(fetchedThemeId);
      }
      if (fetchedThemeConfig?.customButtonBg) {
        setCustomButtonBg(fetchedThemeConfig.customButtonBg);
        setDraftButtonBg(fetchedThemeConfig.customButtonBg);
      } else {
        setCustomButtonBg("");
        setDraftButtonBg("");
      }
      if (fetchedThemeConfig?.customButtonText) {
        setCustomButtonText(fetchedThemeConfig.customButtonText);
        setDraftButtonText(fetchedThemeConfig.customButtonText);
      } else {
        setCustomButtonText("");
        setDraftButtonText("");
      }
      if (typeof configResp.data?.announcementTemplate === "number")
        setAnnouncementTemplate(configResp.data.announcementTemplate);
      if (typeof configResp.data?.carouselTemplate === "number")
        setCarouselTemplate(configResp.data.carouselTemplate);
      if (typeof configResp.data?.discountTemplate === "number")
        setDiscountTemplate(configResp.data.discountTemplate);
      if (typeof configResp.data?.featuredTemplate === "number")
        setFeaturedTemplate(configResp.data.featuredTemplate);
      if (configResp.data?.categoryShape) {
        setCategoryShape(configResp.data.categoryShape);
        setDraftCategoryShape(configResp.data.categoryShape);
      }
      if (typeof configResp.data?.activeOccasionId !== "undefined")
        setActiveOccasionId(configResp.data.activeOccasionId || null);
    } catch {
      // silently keep defaults
    } finally {
      setConfigLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBanners();
    fetchHomepageConfig();
  }, [fetchBanners, fetchHomepageConfig]);

  const sortFeaturedList = useCallback((list: FeaturedProduct[]) => {
    return [...list].sort((a, b) => {
      if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
      const orderA = a.featuredOrder ?? 99999;
      const orderB = b.featuredOrder ?? 99999;
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });
  }, []);

  const fetchFeaturedProducts = useCallback(
    async (search = featuredSearch, page = featuredPage) => {
      try {
        setFeaturedLoading(true);
        const params = new URLSearchParams({
          search,
          page: String(page),
          limit: "20",
        });
        const { data } = await api.get(
          `/home-banners/featured-products?${params}`,
        );
        setFeaturedProducts(sortFeaturedList(data.products));
        setFeaturedTotalPages(data.pagination.totalPages || 1);
      } catch {
        toast.error("Failed to load products");
      } finally {
        setFeaturedLoading(false);
      }
    },
    [featuredSearch, featuredPage, sortFeaturedList],
  );

  useEffect(() => {
    if (activeTab === "FEATURED") fetchFeaturedProducts();
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // -- Navigation menu --------------------------------------------------------
  // Reuses the admin category list endpoint (same one Catalog Management uses) rather
  // than a dedicated one -- it already returns every field on Category, including
  // showInNav/navOrder, so there's nothing new to add server-side for reading.

  const fetchCategories = useCallback(async () => {
    try {
      const { data } = await api.get("/category/list");
      const rawList = data.list || [];
      const allCats = rawList
        .filter((c: any) => c.status !== "inactive")
        .map((c: any) => ({
          id: c._id ?? c.id,
          name: c.parentId ? `— ${c.name}` : c.name,
        }))
        .sort((a: any, b: any) =>
          a.name.replace(/^—\s*/, "").localeCompare(b.name.replace(/^—\s*/, ""))
        );
      setAllCategoriesList(allCats);
    } catch {
      toast.error("Failed to load categories");
    }
  }, []);

  useEffect(() => {
    if (activeTab === "FEATURED") fetchCategories();
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  // -- Announcement -------------------------------------------------------

  const saveAnnouncement = async () => {
    if (isStaff) {
      toast.error("Only an admin can edit the announcement bar.", { id: "announcement-admin-error" });
      return;
    }
    if (savingAnnouncement) return;
    try {
      setSavingAnnouncement(true);
      await api.put("/admin/company-settings", {
        announcementBar: announcementText,
      });
      toast.success("Announcement bar updated", { id: "announcement-bar-updated" });
      refreshPreview();
    } catch {
      toast.error("Failed to save announcement", { id: "announcement-bar-error" });
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const toggleAnnouncement = async (enabled: boolean) => {
    if (isStaff) {
      toast.error("Only an admin can enable/disable the announcement bar.", { id: "announcement-toggle-perm" });
      return;
    }
    if (togglingAnnouncement) return;
    try {
      setTogglingAnnouncement(true);
      await api.patch("/admin/announcement-toggle", { enabled });
      setAnnouncementEnabled(enabled);
      toast.success(`Announcement bar ${enabled ? "enabled" : "disabled"}`, { id: "announcement-toggle-status" });
      refreshPreview();
    } catch {
      toast.error("Failed to update announcement bar visibility", { id: "announcement-toggle-error" });
    } finally {
      setTogglingAnnouncement(false);
    }
  };

  // Storefront Theme
  const saveTheme = async () => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    if (savingTheme) return;
    setSavingTheme(true);
    try {
      const payload = {
        themeId: draftThemeId,
        customButtonBg: draftButtonBg || null,
        customButtonText: draftButtonText || null,
      };
      await api.put("/admin/homepage-config/theme", payload);
      // Also persist the layout selection if it differs from what was last saved
      await api.put("/admin/homepage-config/theme-layout", { themeLayoutId: draftLayoutId });
      setThemeId(draftThemeId);
      setCustomButtonBg(draftButtonBg);
      setCustomButtonText(draftButtonText);
      toast.success("Storefront theme, layout & button colors saved", { id: "storefront-theme-updated" });
      refreshPreview();
    } catch {
      toast.error("Failed to update storefront theme", { id: "storefront-theme-error" });
      // Roll the draft back to the last saved value so the picker/preview don't keep
      // showing a theme that never actually saved.
      setDraftThemeId(themeId);
      setDraftButtonBg(customButtonBg);
      setDraftButtonText(customButtonText);
    } finally {
      setSavingTheme(false);
    }
  };

  const handleSaveCategoryShape = async (shapeToSave: "square" | "circle" = draftCategoryShape) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    if (savingCategoryShape) return;
    setSavingCategoryShape(true);
    try {
      const res = await api.put("/admin/homepage-config/category-shape", {
        categoryShape: shapeToSave,
      });
      const savedShape = res.data?.categoryShape || shapeToSave;
      setCategoryShape(savedShape);
      setDraftCategoryShape(savedShape);
      try {
        localStorage.setItem("storra_category_shape_cache", savedShape);
      } catch {}
      refreshPreview();
      toast.success(`Category shape saved as ${savedShape}`, { id: "cat-shape-save" });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save category shape", { id: "cat-shape-err" });
    } finally {
      setSavingCategoryShape(false);
    }
  };

  // -¢------¬-¢------¬ Presentation-only section templates (Announcement/Carousel/Discount/Featured) -¢------¬-¢------¬
  // Each is a bare positive integer, not a JSON blob — no per-template content to save,
  // just which layout renders the section's existing data (see the state declarations
  // above). All four follow the identical save-then-preview-refresh shape, factored into
  // one helper instead of four near-copies of the same nine lines.
  const saveSectionTemplate = async (
    endpoint: string,
    templateNum: number,
    currentValue: number,
    setter: React.Dispatch<React.SetStateAction<number>>,
  ) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "section-perm-error" });
      return;
    }
    setter(templateNum); // optimistic — the picker should react instantly
    try {
      await api.put(endpoint, { activeTemplate: templateNum });
      toast.success("Template updated", { id: `template-update-${endpoint}` });
      refreshPreview();
    } catch {
      toast.error("Failed to update template", { id: `template-error-${endpoint}` });
      setter(currentValue); // roll back to whatever was actually saved before this click
    }
  };

  const handleAnnouncementTemplateSelect = (n: number) =>
    saveSectionTemplate("/admin/homepage-config/announcement-template", n, announcementTemplate, setAnnouncementTemplate);
  const handleCarouselTemplateSelect = (n: number) =>
    saveSectionTemplate("/admin/homepage-config/carousel-template", n, carouselTemplate, setCarouselTemplate);
  const handleDiscountTemplateSelect = (n: number) =>
    saveSectionTemplate("/admin/homepage-config/discount-template", n, discountTemplate, setDiscountTemplate);
  const handleFeaturedTemplateSelect = (n: number) =>
    saveSectionTemplate("/admin/homepage-config/featured-template", n, featuredTemplate, setFeaturedTemplate);

  const handleSlotTemplateSelect = async (slotIdx: number, templateNum: number) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    const currentSlots =
      Array.isArray(featuredCatConfig.slots) && featuredCatConfig.slots.length > 0
        ? [...featuredCatConfig.slots]
        : [...DEFAULT_FEATURED_CATEGORIES_CONFIG.slots];
    while (currentSlots.length <= slotIdx) {
      currentSlots.push({
        id: `slot-${currentSlots.length + 1}`,
        categoryId: "",
        customTitle: "",
        customSubtitle: "",
        limit: 8,
        isActive: true,
        template: 1,
      });
    }
    const previousSlots = [...currentSlots];
    currentSlots[slotIdx] = { ...currentSlots[slotIdx], template: templateNum };
    const cleanSlots: FeaturedCategorySlot[] = currentSlots.slice(0, 2).map((s, idx) => ({
      id: s.id || `slot-${idx + 1}`,
      categoryId: (s.categoryId || "").trim(),
      customTitle: (s.customTitle || "").trim(),
      customSubtitle: (s.customSubtitle || "").trim(),
      limit: Number(s.limit) || 8,
      isActive: s.isActive !== false,
      template: Number(s.template) || 1,
    }));
    const payload: FeaturedCategoriesConfig = { slots: cleanSlots };
    setFeaturedCatConfig(payload);
    try {
      await api.put("/admin/homepage-config/featured-categories", payload);
      refreshPreview();
      toast.success(
        `Featured Section ${slotIdx + 2} layout updated to ${FEATURED_TEMPLATE_LABELS[String(templateNum)]?.name || "Template " + templateNum}`,
        { id: `feat-slot-${slotIdx}-template` }
      );
    } catch (err: any) {
      console.error("handleSlotTemplateSelect error:", err);
      const msg = err?.response?.data?.message || "Failed to update layout";
      toast.error(msg, { id: `feat-slot-${slotIdx}-template-err` });
      setFeaturedCatConfig({ slots: previousSlots });
    }
  };

  // -¢------¬-¢------¬-¢------¬ Occasion presets -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬
  // A preset counts as "currently applied" when activeOccasionId matches the preset id.
  const isPresetApplied = (preset: OccasionPreset) => activeOccasionId === preset.id;
  const activeOccasion = OCCASION_PRESETS.find((preset) => preset.id === activeOccasionId) || null;
  const isOccasionActive = Boolean(activeOccasion);

  const applyOccasionPreset = async (preset: OccasionPreset) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    setApplyingPreset(true);
    try {
      await api.put("/admin/homepage-config/occasion", { occasionId: preset.id });
      setActiveOccasionId(preset.id);

      // Pre-fill announcementText with this festival's marquee copy so it is immediately editable
      const festivePreset = FESTIVE_ANNOUNCEMENTS[preset.id];
      if (festivePreset?.items?.length) {
        setAnnouncementText(festivePreset.items.join(" | "));
      }

      toast.success(`${preset.name} ambient animation activated! 🎉`);
      refreshPreview();
    } catch {
      toast.error("Failed to activate festive occasion");
    } finally {
      setApplyingPreset(false);
    }
  };

  const disableActiveOccasion = async () => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    setDisablingOccasion(true);
    try {
      await api.put("/admin/homepage-config/occasion", { occasionId: null });
      setActiveOccasionId(null);
      toast.success("Festive occasion deactivated");
      refreshPreview();
    } catch {
      toast.error("Failed to deactivate festive occasion");
    } finally {
      setDisablingOccasion(false);
    }
  };

  const handleOccasionToggle = () => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    if (isOccasionActive) {
      disableActiveOccasion();
    } else {
      toast("Select any festive occasion below and click Activate to turn it on.", {
        icon: "✨",
        id: "occasion-toggle-hint",
      });
      document.getElementById("occasion-presets-grid")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };


  // -¢------¬-¢------¬-¢------¬ Hero Config -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬

  const handleHeroTemplateSelect = async (templateNum: number) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "hero-perm-error" });
      return;
    }
    const updated = {
      ...heroConfig,
      activeTemplate: templateNum as 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10,
    };
    setHeroConfig(updated);
    try {
      await api.put("/admin/homepage-config/hero", updated);
      try {
        localStorage.setItem("crm_hero_config_cache", JSON.stringify(updated));
        window.dispatchEvent(new CustomEvent("crm_hero_config_updated"));
      } catch {}
      toast.success(`Hero template ${templateNum} activated`, { id: "hero-template-activated" });
      refreshPreview();
    } catch {
      toast.error("Failed to update hero template", { id: "hero-template-error" });
    }
  };

  const openHeroEdit = (templateKey: string) => {
    // Falls back to THIS template's own defaults, not template 1's — matters whenever
    // the DB's saved HERO_CONFIG predates a newly-added template (e.g. right after
    // Template6 shipped, existing installs' saved blob has no "6" entry yet).
    const rawData =
      heroConfig.templates[templateKey] ??
      DEFAULT_HERO.templates[templateKey] ??
      DEFAULT_HERO.templates["1"];
    const cleaned = { ...rawData };
    // Prevent cross-template field leakage between collage/carousel templates and background image templates
    if (["1", "3", "5", "6", "8", "9"].includes(templateKey)) {
      delete cleaned.bgImage;
    } else if (["2", "4", "10"].includes(templateKey)) {
      delete cleaned.images;
      delete cleaned.imageTitles;
      delete cleaned.imageLinks;
      delete cleaned.imageSubtitles;
    } else if (["7"].includes(templateKey)) {
      delete cleaned.bgImage;
      delete cleaned.images;
      delete cleaned.imageTitles;
      delete cleaned.imageLinks;
      delete cleaned.imageSubtitles;
    }
    setHeroForm(cleaned);
    setEditingHeroTemplate(templateKey);
  };

  const saveHeroTemplate = async () => {
    if (!editingHeroTemplate) return;
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "hero-perm-error" });
      return;
    }
    if (savingHero) return;

    // Sanitize template data to prevent cross-pollution between bgImage and images
    const sanitizedForm: HeroTemplateData = { ...heroForm };
    if (["1", "3", "5", "6", "8", "9"].includes(editingHeroTemplate)) {
      delete sanitizedForm.bgImage;
    } else if (["2", "4", "10"].includes(editingHeroTemplate)) {
      delete sanitizedForm.images;
      delete sanitizedForm.imageTitles;
      delete sanitizedForm.imageLinks;
      delete sanitizedForm.imageSubtitles;
    } else if (["7"].includes(editingHeroTemplate)) {
      delete sanitizedForm.bgImage;
      delete sanitizedForm.images;
      delete sanitizedForm.imageTitles;
      delete sanitizedForm.imageLinks;
      delete sanitizedForm.imageSubtitles;
    }

    const updated: HeroConfig = {
      ...heroConfig,
      templates: { ...heroConfig.templates, [editingHeroTemplate]: sanitizedForm },
    };
    try {
      setSavingHero(true);
      await api.put("/admin/homepage-config/hero", updated);
      setHeroConfig(updated);
      try {
        localStorage.setItem("crm_hero_config_cache", JSON.stringify(updated));
        window.dispatchEvent(new CustomEvent("crm_hero_config_updated"));
      } catch {}
      setEditingHeroTemplate(null);
      toast.success("Hero template saved", { id: "hero-template-saved" });
      refreshPreview();
    } catch {
      toast.error("Failed to save hero template", { id: "hero-template-save-error" });
    } finally {
      setSavingHero(false);
    }
  };

  const MAX_IMAGE_SIZE = 1 * 1024 * 1024; // 1 MB

  const uploadHeroImage = async (file: File, index: number) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "hero-upload-perm-error" });
      return;
    }
    if (file.size >= MAX_IMAGE_SIZE) {
      toast.error("Please add image below 1 MB", { id: "hero-img-upload-error" });
      return;
    }
    const previousUrl = heroForm.images?.[index];
    try {
      setUploadingHeroImage(index);
      const fd = new FormData();
      fd.append("image", file);
      fd.append("folder", "hero");
      if (previousUrl) {
        fd.append("previousUrl", previousUrl);
      }
      const { data } = await api.post("/admin/upload-image", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const imgs = [...(heroForm.images ?? [])];
      imgs[index] = data.url;
      setHeroForm((p) => ({ ...p, images: imgs }));
      toast.success("Image uploaded successfully", { id: "hero-img-uploaded" });
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Image upload failed";
      toast.error(msg, { id: "hero-img-upload-error" });
    } finally {
      setUploadingHeroImage(null);
    }
  };

  const uploadHeroBgImage = async (file: File) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "hero-upload-perm-error" });
      return;
    }
    if (file.size >= MAX_IMAGE_SIZE) {
      toast.error("Please add image below 1 MB", { id: "hero-bg-upload-error" });
      return;
    }
    const previousUrl = heroForm.bgImage;
    try {
      setUploadingBgImage(true);
      const fd = new FormData();
      fd.append("image", file);
      fd.append("folder", "hero");
      if (previousUrl) {
        fd.append("previousUrl", previousUrl);
      }
      const { data } = await api.post("/admin/upload-image", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setHeroForm((p) => ({ ...p, bgImage: data.url }));
      toast.success("Image uploaded successfully", { id: "hero-bg-uploaded" });
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Image upload failed";
      toast.error(msg, { id: "hero-bg-upload-error" });
    } finally {
      setUploadingBgImage(false);
    }
  };

  const removeHeroImage = async (index: number) => {
    const oldUrl = heroForm.images?.[index];
    const imgs = [...(heroForm.images ?? [])];
    imgs[index] = "";
    setHeroForm((p) => ({ ...p, images: imgs }));

    if (oldUrl) {
      try {
        await api.post("/admin/delete-image", { url: oldUrl });
        toast.success("Image removed", { id: "hero-img-removed" });
      } catch (err) {
        console.warn("Failed to delete removed hero image from Cloudinary", err);
      }
    }
  };

  const removeHeroBgImage = async () => {
    const oldUrl = heroForm.bgImage;
    setHeroForm((p) => ({ ...p, bgImage: "" }));

    if (oldUrl) {
      try {
        await api.post("/admin/delete-image", { url: oldUrl });
        toast.success("Background image removed", { id: "hero-bg-removed" });
      } catch (err) {
        console.warn("Failed to delete background image from Cloudinary", err);
      }
    }
  };

  // -¢------¬-¢------¬ Header / Navbar Config -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬

  const handleNavbarTemplateSelect = async (templateNum: number) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "navbar-perm-error" });
      return;
    }
    if (savingNavbar) return;
    const updated: NavbarConfig = {
      ...navbarConfig,
      activeTemplate: templateNum as 1 | 2 | 3 | 4 | 5 | 6,
    };
    setNavbarConfig(updated);
    try {
      setSavingNavbar(true);
      await api.put("/admin/homepage-config/navbar", updated);
      toast.success(`Header template ${templateNum} activated`, { id: "navbar-template-activated" });
      try {
        localStorage.setItem("crm_navbar_cache", JSON.stringify(updated));
      } catch {}
      window.postMessage({ type: "STORRA_PREVIEW_NAVBAR", template: templateNum }, "*");
      document.querySelectorAll("iframe").forEach((frame) => {
        try {
          frame.contentWindow?.postMessage({ type: "STORRA_PREVIEW_NAVBAR", template: templateNum }, "*");
        } catch {}
      });
      refreshPreview();
    } catch {
      toast.error("Failed to update navbar template", { id: "navbar-template-error" });
    } finally {
      setSavingNavbar(false);
    }
  };

  const openNavbarEdit = (templateKey: string) => {
    const existing = navbarConfig.templates?.[templateKey] || {};
    setNavbarForm({ ...existing });
    setEditingNavbarTemplate(templateKey);
  };

  const saveNavbarTemplate = async () => {
    if (!editingNavbarTemplate) return;
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "navbar-perm-error" });
      return;
    }
    if (savingNavbar) return;
    const sanitizeSolidHex = (val?: string): string | undefined => {
      if (!val) return undefined;
      let s = val.trim();
      if (s.toLowerCase() === "white") return "#ffffff";
      if (s.toLowerCase() === "black") return "#000000";
      if (!s.startsWith("#") && /^[0-9A-Fa-f]{3,6}$/.test(s)) s = "#" + s;
      if (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(s)) return s;
      return undefined;
    };

    const validBg = sanitizeSolidHex(navbarForm.bgColor);
    const validText = sanitizeSolidHex(navbarForm.textColor);

    const cleanedForm: NavbarTemplateData = {};
    if (validBg) cleanedForm.bgColor = validBg;
    if (validText) cleanedForm.textColor = validText;

    const updated: NavbarConfig = {
      ...navbarConfig,
      templates: {
        ...(navbarConfig.templates || {}),
        [editingNavbarTemplate]: cleanedForm,
      },
    };
    try {
      setSavingNavbar(true);
      await api.put("/admin/homepage-config/navbar", updated);
      setNavbarConfig(updated);
      try {
        localStorage.setItem("crm_navbar_cache", JSON.stringify(updated));
        window.dispatchEvent(new CustomEvent("crm_navbar_cache_updated"));
      } catch {
        // ignore
      }
      window.postMessage({ type: "STORRA_PREVIEW_NAVBAR", template: updated.activeTemplate, config: updated }, "*");
      document.querySelectorAll("iframe").forEach((frame) => {
        try {
          frame.contentWindow?.postMessage({ type: "STORRA_PREVIEW_NAVBAR", template: updated.activeTemplate, config: updated }, "*");
        } catch {}
      });
      setEditingNavbarTemplate(null);
      toast.success("Header template colors saved", { id: "navbar-template-saved" });
      refreshPreview();
    } catch {
      toast.error("Failed to save header template colors", { id: "navbar-template-save-error" });
    } finally {
      setSavingNavbar(false);
    }
  };

  // ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ Footer Config ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬

  const handleFooterTemplateSelect = async (templateNum: number) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "footer-perm-error" });
      return;
    }
    const updated = {
      ...footerConfig,
      activeTemplate: templateNum as 1 | 2 | 3 | 4 | 5 | 6,
    };
    setFooterConfig(updated);
    try {
      localStorage.setItem("crm_footer_config_cache", JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent("crm_footer_config_updated"));
    } catch {
      // ignore
    }
    try {
      await api.put("/admin/homepage-config/footer", updated);
      toast.success(`Footer template ${templateNum} activated`, { id: "footer-template-activated" });
      refreshPreview();
    } catch {
      toast.error("Failed to update footer template", { id: "footer-template-error" });
    }
  };

  const openFooterEdit = (templateKey: string) => {
    // Same "fall back to this template's own defaults" fix as openHeroEdit above.
    const existing = footerConfig.templates[templateKey] ?? DEFAULT_FOOTER.templates[templateKey] ?? DEFAULT_FOOTER.templates["1"];
    const defaultBlend = templateKey === "2" || templateKey === "4" || templateKey === "6";
    setFooterForm({
      ...existing,
      showCompanyName: existing?.showCompanyName !== undefined ? existing.showCompanyName : true,
      blendLogoWithBg: existing?.blendLogoWithBg !== undefined ? existing.blendLogoWithBg : defaultBlend,
    });
    setEditingFooterTemplate(templateKey);
  };

  // Templates 1/2/3/5/6's link-grid columns — always exactly 3 (Shop/Company/Support by
  // default), each with 2 links. Both helpers copy-on-write down to the specific link
  // being edited so React sees a new array/object and re-renders.
  const updateLinkColumnHeading = (colIdx: number, heading: string) => {
    setFooterForm((p) => {
      const cols = (p.linkColumns ?? DEFAULT_LINK_COLUMNS).map((c) => ({ ...c, links: [...c.links] }));
      cols[colIdx].heading = heading;
      return { ...p, linkColumns: cols };
    });
  };
  const updateLinkItem = (colIdx: number, linkIdx: number, patch: Partial<FooterLinkItem>) => {
    setFooterForm((p) => {
      const cols = (p.linkColumns ?? DEFAULT_LINK_COLUMNS).map((c) => ({ ...c, links: [...c.links] }));
      cols[colIdx].links[linkIdx] = { ...cols[colIdx].links[linkIdx], ...patch };
      return { ...p, linkColumns: cols };
    });
  };

  const saveFooterTemplate = async () => {
    if (!editingFooterTemplate) return;
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "footer-perm-error" });
      return;
    }
    if (savingFooter) return;
    const sanitizeSolidHex = (val?: string): string | undefined => {
      if (!val) return undefined;
      let s = val.trim();
      if (s.toLowerCase() === "white") return "#ffffff";
      if (s.toLowerCase() === "black") return "#000000";
      if (!s.startsWith("#") && /^[0-9A-Fa-f]{3,6}$/.test(s)) s = "#" + s;
      if (/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(s)) return s;
      return undefined;
    };

    const validBg = sanitizeSolidHex(footerForm.bgColor);
    const validText = sanitizeSolidHex(footerForm.textColor);

    const cleanedForm: FooterTemplateData = { ...footerForm };
    if (validBg) cleanedForm.bgColor = validBg;
    else delete cleanedForm.bgColor;
    if (validText) cleanedForm.textColor = validText;
    else delete cleanedForm.textColor;
    cleanedForm.blendLogoWithBg = Boolean(footerForm.blendLogoWithBg);
    const updated: FooterConfig = {
      ...footerConfig,
      templates: {
        ...footerConfig.templates,
        [editingFooterTemplate]: cleanedForm,
      },
    };
    try {
      setSavingFooter(true);
      await api.put("/admin/homepage-config/footer", updated);
      setFooterConfig(updated);
      try {
        localStorage.setItem("crm_footer_config_cache", JSON.stringify(updated));
        window.dispatchEvent(new CustomEvent("crm_footer_config_updated"));
      } catch {
        // ignore
      }
      setEditingFooterTemplate(null);
      toast.success("Footer template saved", { id: "footer-template-saved" });
      refreshPreview();
    } catch {
      toast.error("Failed to save footer template", { id: "footer-template-save-error" });
    } finally {
      setSavingFooter(false);
    }
  };

  // -¢------¬-¢------¬ Pre-Footer Banners -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬

  const updatePreFooterSlot = (index: number, updates: Partial<PreFooterBannerItem>) => {
    setPreFooterConfig((prev) => {
      const banners = [...(prev.banners || [])];
      while (banners.length <= index) {
        banners.push({
          id: `pf-${Date.now()}-${banners.length}`,
          image: "",
          link: "",
          title: "",
          isActive: true,
        });
      }
      banners[index] = {
        ...banners[index],
        ...updates,
        id: banners[index].id || `pf-${Date.now()}-${index}`,
      };
      return { ...prev, banners };
    });
  };

  const uploadPreFooterSlotImage = async (file: File, index: number) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "prefooter-upload-perm-error" });
      return;
    }
    if (file.size >= MAX_IMAGE_SIZE) {
      toast.error("Please add image below 1 MB", { id: "prefooter-img-size-error" });
      return;
    }
    const currentSlot = preFooterConfig.banners?.[index];
    const previousUrl = currentSlot?.image;
    try {
      setUploadingPreFooterSlot(index);
      const fd = new FormData();
      fd.append("image", file);
      fd.append("folder", "pre-footer");
      if (previousUrl) {
        fd.append("previousUrl", previousUrl);
      }
      const { data } = await api.post("/admin/upload-image", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      updatePreFooterSlot(index, { image: data.url, isActive: true });
      toast.success(`Banner ${index + 1} uploaded successfully`, { id: "prefooter-img-uploaded" });
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Image upload failed";
      toast.error(msg, { id: "prefooter-img-upload-error" });
    } finally {
      setUploadingPreFooterSlot(null);
    }
  };

  const removePreFooterSlotImage = async (index: number) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "prefooter-delete-perm-error" });
      return;
    }
    const currentSlot = preFooterConfig.banners?.[index];
    const oldUrl = currentSlot?.image;
    updatePreFooterSlot(index, { image: "", link: "", title: "" });
    if (oldUrl) {
      try {
        await api.post("/admin/delete-image", { url: oldUrl });
        toast.success(`Banner ${index + 1} image removed`, { id: "prefooter-img-removed" });
      } catch {
        // Silently handled
      }
    }
  };

  const savePreFooterConfig = async () => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "prefooter-perm-error" });
      return;
    }
    if (savingPreFooter) return;

    const cleanBanners = (preFooterConfig.banners || [])
      .filter((b) => b && typeof b.image === "string" && b.image.trim() !== "")
      .slice(0, 3)
      .map((b, idx) => ({
        id: b.id || `pf-${Date.now()}-${idx}`,
        image: b.image.trim(),
        link: (b.link || "").trim(),
        title: (b.title || "").trim(),
        isActive: b.isActive !== false,
      }));

    const payload: PreFooterConfig = {
      enabled: preFooterConfig.enabled !== false,
      banners: cleanBanners,
    };

    try {
      setSavingPreFooter(true);
      await api.put("/admin/homepage-config/pre-footer", payload);
      setPreFooterConfig(payload);
      toast.success("Pre-footer banners saved successfully", { id: "prefooter-saved" });
      refreshPreview();
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Failed to save pre-footer banners";
      toast.error(msg, { id: "prefooter-save-error" });
    } finally {
      setSavingPreFooter(false);
    }
  };

  // -¢------¬-¢------¬ Category Showcases (Sections 2 to 3) -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬

  const updateFeaturedCategorySlot = (
    index: number,
    patch: Partial<FeaturedCategorySlot>
  ) => {
    setFeaturedCatConfig((prev) => {
      const currentSlots =
        Array.isArray(prev.slots) && prev.slots.length > 0
          ? [...prev.slots]
          : [...DEFAULT_FEATURED_CATEGORIES_CONFIG.slots];
      while (currentSlots.length <= index) {
        currentSlots.push({
          id: `slot-${currentSlots.length + 1}`,
          categoryId: "",
          customTitle: "",
          customSubtitle: "",
          limit: 8,
          isActive: true,
          template: 1,
        });
      }
      currentSlots[index] = { ...currentSlots[index], ...patch };
      return { ...prev, slots: currentSlots };
    });
  };

  const saveFeaturedCategoriesConfig = async () => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG, { id: "featured-cat-perm-error" });
      return;
    }
    if (savingFeaturedCategories) return;

    const cleanSlots: FeaturedCategorySlot[] = (
      featuredCatConfig.slots || DEFAULT_FEATURED_CATEGORIES_CONFIG.slots
    )
      .slice(0, 2)
      .map((s, idx) => ({
        id: s.id || `slot-${idx + 1}`,
        categoryId: (s.categoryId || "").trim(),
        customTitle: (s.customTitle || "").trim(),
        customSubtitle: (s.customSubtitle || "").trim(),
        limit: Number(s.limit) || 8,
        isActive: s.isActive !== false,
        template: Number(s.template) || 1,
      }));

    const payload: FeaturedCategoriesConfig = {
      slots: cleanSlots,
    };

    try {
      setSavingFeaturedCategories(true);
      const { data } = await api.put(
        "/admin/homepage-config/featured-categories",
        payload
      );
      if (data?.featuredCategoriesConfig) {
        setFeaturedCatConfig(data.featuredCategoriesConfig);
      } else {
        setFeaturedCatConfig(payload);
      }
      toast.success("Category showcase sections saved successfully", {
        id: "featured-cat-saved",
      });
      refreshPreview();
    } catch (err: any) {
      const msg =
        err?.response?.data?.message || "Failed to save category showcases";
      toast.error(msg, { id: "featured-cat-save-error" });
    } finally {
      setSavingFeaturedCategories(false);
    }
  };

  // ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ Featured ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬

  const handleFeaturedSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setFeaturedPage(1);
    fetchFeaturedProducts(featuredSearch, 1);
  };

  const handleToggleFeatured = async (product: FeaturedProduct) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    try {
      setTogglingId(product.id);
      const { data } = await api.patch(
        `/home-banners/featured-products/${product.id}/toggle`,
      );
      setFeaturedProducts((prev) =>
        sortFeaturedList(
          prev.map((p) => (p.id === product.id ? { ...p, ...data } : p))
        )
      );
      toast.success(
        data.isFeatured
          ? `"${product.name}" enabled in Featured Collections`
          : `"${product.name}" disabled from Featured Collections`,
      );
      refreshPreview();
    } catch {
      toast.error("Failed to update featured status");
    } finally {
      setTogglingId(null);
    }
  };

  const handleSwapFeaturedOrder = async (
    product: FeaturedProduct,
    direction: "UP" | "DOWN",
  ) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    const activeFeatured = featuredProducts.filter((p) => p.isFeatured);
    const currentIndex = activeFeatured.findIndex((p) => p.id === product.id);
    if (currentIndex === -1) return;

    const targetIndex = direction === "UP" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= activeFeatured.length) return;

    const neighborProduct = activeFeatured[targetIndex];
    const newCurrentOrder = targetIndex + 1;
    const newNeighborOrder = currentIndex + 1;

    try {
      setOrderSavingId(product.id);
      await Promise.all([
        api.patch(`/home-banners/featured-products/${product.id}/order`, {
          order: newCurrentOrder,
        }),
        api.patch(`/home-banners/featured-products/${neighborProduct.id}/order`, {
          order: newNeighborOrder,
        }),
      ]);

      setFeaturedProducts((prev) =>
        sortFeaturedList(
          prev.map((p) => {
            if (p.id === product.id)
              return { ...p, featuredOrder: newCurrentOrder };
            if (p.id === neighborProduct.id)
              return { ...p, featuredOrder: newNeighborOrder };
            return p;
          })
        )
      );

      toast.success(`Moved "${product.name}" to position #${newCurrentOrder}`);
      refreshPreview();
    } catch {
      toast.error("Failed to update order position");
    } finally {
      setOrderSavingId(null);
    }
  };

  const handleSaveOrder = async (
    product: FeaturedProduct,
    explicitOrder?: number,
  ) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    const targetVal =
      explicitOrder !== undefined ? explicitOrder : parseInt(orderInput);
    if (isNaN(targetVal) || targetVal < 1) {
      toast.error("Order position must be 1 or greater");
      return;
    }

    try {
      setOrderSavingId(product.id);

      const activeFeatured = featuredProducts.filter(
        (p) => p.isFeatured && p.id !== product.id
      );
      const targetIdx = Math.max(
        0,
        Math.min(targetVal - 1, activeFeatured.length)
      );
      activeFeatured.splice(targetIdx, 0, product);

      const updates = activeFeatured.map((item, idx) => ({
        id: item.id,
        order: idx + 1,
      }));

      await Promise.all(
        updates
          .filter(
            (u) =>
              u.id === product.id ||
              u.order !==
                featuredProducts.find((p) => p.id === u.id)?.featuredOrder
          )
          .map((u) =>
            api.patch(`/home-banners/featured-products/${u.id}/order`, {
              order: u.order,
            })
          )
      );

      setFeaturedProducts((prev) =>
        sortFeaturedList(
          prev.map((p) => {
            const match = updates.find((u) => u.id === p.id);
            return match ? { ...p, featuredOrder: match.order } : p;
          })
        )
      );

      setOrderEditId(null);
      toast.success(
        `Position #${targetIdx + 1} assigned to "${product.name}"`,
      );
      refreshPreview();
    } catch {
      toast.error("Failed to update order position");
    } finally {
      setOrderSavingId(null);
    }
  };

  const filtered =
    activeTab === "DISCOUNT_PANEL" ||
      activeTab === "CAROUSEL_ITEM" ||
      activeTab === "PROMO_BANNER"
      ? banners.filter((b) => b.type === activeTab)
      : [];

  // ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ Section Header ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬

  const openHeaderEdit = (
    section: "DISCOUNT" | "CAROUSEL" | "FEATURED" | "PROMO",
  ) => {
    const current =
      section === "DISCOUNT"
        ? discountSection
        : section === "CAROUSEL"
          ? carouselSection
          : section === "PROMO"
            ? promoSection
            : featuredSection;
    setSectionForm({ title: current.title, subtitle: current.subtitle });
    setEditingSection(section);
  };

  const saveHeader = async () => {
    if (!editingSection) return;
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    try {
      setSavingSection(true);
      const endpoint =
        editingSection === "DISCOUNT"
          ? "/home-banners/discount-header"
          : editingSection === "CAROUSEL"
            ? "/home-banners/carousel-header"
            : editingSection === "PROMO"
              ? "/home-banners/promo-header"
              : "/home-banners/featured-header";
      await api.put(endpoint, sectionForm);
      if (editingSection === "DISCOUNT") setDiscountSection({ ...sectionForm });
      else if (editingSection === "CAROUSEL")
        setCarouselSection({ ...sectionForm });
      else if (editingSection === "PROMO") setPromoSection({ ...sectionForm });
      else setFeaturedSection({ ...sectionForm });
      setEditingSection(null);
      toast.success("Header updated");
      refreshPreview();
    } catch {
      toast.error("Failed to update header");
    } finally {
      setSavingSection(false);
    }
  };

  // ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ Banner form ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬

  const openCreate = () => {
    setEditBanner(null);
    const bannerType: BannerType =
      activeTab === "DISCOUNT_PANEL" ||
        activeTab === "CAROUSEL_ITEM" ||
        activeTab === "PROMO_BANNER"
        ? activeTab
        : "DISCOUNT_PANEL";
    setForm({ ...emptyForm, type: bannerType });
    setImageFile(null);
    setImagePreview("");
    setShowModal(true);
  };

  const openEdit = (banner: HomeBanner) => {
    setEditBanner(banner);
    setForm({
      type: banner.type,
      title: banner.title,
      link: banner.link ?? "",
      discount: banner.discount ?? "",
      description: banner.description ?? "",
      sortOrder: String(banner.sortOrder),
      isActive: banner.isActive,
    });
    setImageFile(null);
    setImagePreview(banner.image);
    setShowModal(true);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size >= MAX_IMAGE_SIZE) {
      toast.error("Please add image below 1 MB");
      e.target.value = "";
      return;
    }
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editBanner ? !canBannerEdit : !canBannerAdd) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    if (!editBanner && !imageFile) {
      toast.error("Please select an image");
      return;
    }
    const fd = new FormData();
    fd.append("type", form.type);
    fd.append("title", form.title);
    fd.append("link", form.link.trim());
    fd.append("discount", form.discount);
    fd.append("description", form.description);
    fd.append("sortOrder", form.sortOrder);
    fd.append("isActive", String(form.isActive));
    if (imageFile) fd.append("image", imageFile);
    try {
      setSaving(true);
      if (editBanner) {
        await api.put(`/home-banners/${editBanner.id}`, fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        toast.success("Banner updated");
      } else {
        await api.post("/home-banners", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        toast.success("Banner created");
      }
      setShowModal(false);
      fetchBanners();
      refreshPreview();
    } catch (err: any) {
      const errData = err?.response?.data;
      let msg = errData?.message || "Failed to save banner";
      if (errData?.errors) {
        const fieldMsgs = Object.entries(errData.errors)
          .map(([f, m]: [string, any]) => `${f}: ${Array.isArray(m) ? m.join(", ") : m}`)
          .join(" | ");
        if (fieldMsgs) msg = `${msg}: ${fieldMsgs}`;
      }
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (banner: HomeBanner) => {
    if (!canBannerDelete) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    setBannerToDelete(banner);
  };

  const handleConfirmDelete = async () => {
    if (!bannerToDelete) return;
    if (!canBannerDelete) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    try {
      setDeletingId(bannerToDelete.id);
      await api.delete(`/home-banners/${bannerToDelete.id}`);
      toast.success("Banner deleted");
      setBanners((prev) => prev.filter((b) => b.id !== bannerToDelete.id));
      refreshPreview();
      setBannerToDelete(null);
    } catch {
      toast.error("Failed to delete banner");
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggle = async (banner: HomeBanner) => {
    if (!canBannerEdit) {
      toast.error(NO_PERMISSION_MSG);
      return;
    }
    try {
      const { data } = await api.patch(`/home-banners/${banner.id}/toggle`);
      setBanners((prev) => prev.map((b) => (b.id === banner.id ? data : b)));
      refreshPreview();
    } catch {
      toast.error("Failed to toggle banner");
    }
  };

  // -¢------¬-¢------¬-¢------¬ Tab definitions -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬

  const TABS: { key: Tab; label: string; icon: React.ReactNode; layouts?: string[] }[] = [
    {
      key: "OCCASIONS",
      label: "Occasions",
      icon: <SparklesIcon className="w-4 h-4 text-amber-500" />,
      layouts: ["classic"],
    },
    {
      key: "ANNOUNCEMENT",
      label: "Announcement Bar",
      icon: <SpeakerWaveIcon className="w-4 h-4" />,
    },
    {
      key: "HEADER",
      label: "Header / Navbar",
      icon: <ComputerDesktopIcon className="w-4 h-4" />,
    },
    {
      key: "HERO",
      label: "Hero Section",
      icon: <HeroPhotoIcon className="w-4 h-4" />,
      layouts: ["classic", "luxury-atelier", "electronics-hub", "marketplace-mega", "artisan-craft"],
    },
    {
      key: "CATEGORIES",
      label: "Categories Section",
      icon: <Squares2X2Icon className="w-4 h-4" />,
      layouts: ["classic", "quick-grocery", "luxury-atelier", "electronics-hub", "marketplace-mega", "artisan-craft"],
    },
    {
      key: "PROMO_BANNER",
      label: "Banner Carousel",
      icon: <RectangleStackIcon className="w-4 h-4" />,
    },
    { key: "DISCOUNT_PANEL", label: "Discount Panels", icon: null, layouts: ["classic", "quick-grocery", "luxury-atelier", "electronics-hub", "marketplace-mega", "artisan-craft"] },
    { key: "CAROUSEL_ITEM", label: "Curated Carousel", icon: null, layouts: ["classic", "luxury-atelier", "electronics-hub", "marketplace-mega", "artisan-craft"] },
    { key: "FEATURED", label: "Featured Collections", icon: null },
    {
      key: "PRE_FOOTER",
      label: "Pre-Footer Banners",
      icon: <RectangleStackIcon className="w-4 h-4" />,
      layouts: ["classic"],
    },
    {
      key: "FOOTER",
      label: "Footer Section",
      icon: <Squares2X2Icon className="w-4 h-4" />,
    },
    {
      key: "THEME",
      label: "Storefront Theme",
      icon: <SwatchIcon className="w-4 h-4" />,
    },
  ];

  const visibleTabs = TABS.filter((t) => !t.layouts || t.layouts.includes(draftLayoutId));

  useEffect(() => {
    if (!visibleTabs.some((t) => t.key === activeTab)) {
      setActiveTab(visibleTabs[0]?.key || "THEME");
    }
  }, [draftLayoutId]);

  // -¢------¬-¢------¬-¢------¬ Render -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬

  // --- Unified Storefront Visual Studio + Contextual Slide-Over Content Drawer ---

  useEffect(() => {
    if (!contentDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !showModal && !bannerToDelete) {
        setContentDrawerOpen(false);
        refreshPreview();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [contentDrawerOpen, showModal, bannerToDelete]);

  const handleOpenContentDrawer = (target: StudioDrawerTarget) => {
    const map: Partial<Record<StudioDrawerTarget, Tab>> = {
      THEME: "THEME",
      HEADER: "HEADER",
      ANNOUNCEMENT: "ANNOUNCEMENT",
      OCCASIONS: "OCCASIONS",
      hero: "HERO",
      categories: "CATEGORIES",
      "promo-banners": "PROMO_BANNER",
      "curated-looks": "CAROUSEL_ITEM",
      discounts: "DISCOUNT_PANEL",
      featured: "FEATURED",
      "grocery-essentials": "FEATURED",
      "b2b-catalog": "FEATURED",
      footer: "FOOTER",
    };
    setActiveTab(map[target] || "THEME");
    setContentDrawerOpen(true);
  };

  const closeContentDrawer = () => {
    setContentDrawerOpen(false);
    refreshPreview();
  };

  const activeTabMeta = TABS.find((t) => t.key === activeTab);

  return (
    <div className="px-3 sm:px-5 py-3 w-full bg-slate-50/50 min-h-screen">
      {/* Single Unified Storefront Visual Studio */}
      <CanvaStudioWorkspace
        canEdit={canBannerEdit}
        reloadToken={previewReloadToken}
        previewThemeId={contentDrawerOpen && activeTab === "THEME" ? draftThemeId : undefined}
        previewButtonBg={contentDrawerOpen && activeTab === "THEME" ? (draftButtonBg || null) : undefined}
        previewButtonText={contentDrawerOpen && activeTab === "THEME" ? (draftButtonText || null) : undefined}
        previewCategoryShape={draftCategoryShape}
        onOpenContentDrawer={handleOpenContentDrawer}
        onLayoutChanged={setDraftLayoutId}
      />

      {/* Contextual Slide-Over Content & Global Settings Drawer */}
      {contentDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeContentDrawer();
          }}
        >
          <div className="w-full max-w-4xl bg-slate-50 h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
            {/* Sticky Drawer Header */}
            <div className="bg-white border-b border-slate-200 px-5 py-3.5 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-indigo-600">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
                    Section Content & Global Settings
                  </div>
                  <h2 className="text-lg font-extrabold text-slate-900 mt-0.5">
                    {activeTabMeta?.label || "Section Editor"}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeContentDrawer}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-white cursor-pointer shadow-xs"
                  >
                    <span>Done & Sync Canvas</span>
                  </button>
                  <button
                    type="button"
                    onClick={closeContentDrawer}
                    aria-label="Close section drawer"
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Compact Section Switcher Pills */}
              <div className="flex flex-wrap gap-1 mt-3 pt-2.5 border-t border-slate-100">
                {visibleTabs.map(({ key, label, icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-lg transition-all cursor-pointer ${
                      activeTab === key
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                    }`}
                  >
                    {icon && <span className={activeTab === key ? "text-white" : "text-slate-400"}>{icon}</span>}
                    {label}
                    {key === "OCCASIONS" && isOccasionActive && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                        title={`Active Occasion: ${activeOccasion?.name}`}
                      />
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable Drawer Editor Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              <div className="min-w-0">

      {/* -¢------¬-¢------¬ OCCASIONS TAB -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬ */}
      {activeTab === "OCCASIONS" && (
        <div className="space-y-6 animate-fadeIn">
          {/* Master Occasion Status & Toggle Card */}
          <div
            className={`rounded-2xl border p-5 transition-all duration-300 shadow-sm ${
              isOccasionActive
                ? "bg-gradient-to-r from-emerald-500/10 via-emerald-50/50 to-white border-emerald-300 ring-1 ring-emerald-200"
                : "bg-white border-gray-200"
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center text-2xl shrink-0 transition-colors ${
                    isOccasionActive
                      ? "bg-emerald-600 text-white shadow-md shadow-emerald-200"
                      : "bg-slate-100 text-slate-400"
                  }`}
                >
                  {isOccasionActive ? (activeOccasion?.emoji ?? "🎉") : "✨"}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-gray-950">
                      {isOccasionActive ? (
                        <>
                          <span>Active Occasion:</span>{" "}
                          <span className="text-emerald-700 font-black">
                            {activeOccasion?.name}
                          </span>
                        </>
                      ) : (
                        "Festive Occasions Mode"
                      )}
                    </h3>
                    {isOccasionActive && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-300">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                        Live on Store
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5 max-w-xl leading-relaxed">
                    {isOccasionActive
                      ? `Your storefront theme, hero, footer, and promotional layouts are currently running the ${activeOccasion?.name} preset. Toggle off to return to your standard store layout.`
                      : "No festive occasion is currently active. Your storefront is using standard store themes and section templates."}
                  </p>
                </div>
              </div>

              {/* Master Toggle Switch & Turn Off Action */}
              <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                <span
                  className={`text-xs font-bold uppercase tracking-wider transition-colors ${
                    isOccasionActive ? "text-emerald-700" : "text-gray-400"
                  }`}
                >
                  {disablingOccasion
                    ? "Turning off..."
                    : isOccasionActive
                    ? "Occasion On"
                    : "Occasion Off"}
                </span>

                {/* Toggle Button */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={isOccasionActive}
                  disabled={disablingOccasion || applyingPreset || !canBannerEdit}
                  onClick={handleOccasionToggle}
                  title={
                    isOccasionActive
                      ? "Click to disable occasion and restore default store settings"
                      : "Click to activate an occasion preset"
                  }
                  className={`relative inline-flex h-7 w-12 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed ${
                    isOccasionActive ? "bg-emerald-600" : "bg-gray-300"
                  }`}
                >
                  <span className="sr-only">Toggle festive occasion</span>
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                      isOccasionActive ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>

                {/* Explicit Turn Off Button when active */}
                {isOccasionActive && (
                  <button
                    type="button"
                    disabled={disablingOccasion || applyingPreset || !canBannerEdit}
                    onClick={disableActiveOccasion}
                    className="px-3.5 py-1.5 text-xs font-bold uppercase tracking-wide text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                  >
                    {disablingOccasion ? (
                      <>
                        <svg
                          className="animate-spin h-3.5 w-3.5 text-rose-700"
                          fill="none"
                          viewBox="0 0 24 24"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                          />
                        </svg>
                        <span>Turning Off...</span>
                      </>
                    ) : (
                      <>
                        <XCircleIcon className="w-4 h-4 text-rose-600" />
                        <span>Turn Off</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Active Festive Announcement Banner Editor */}
          {isOccasionActive && activeOccasion && (
            <div className="bg-white border-2 border-amber-300/80 rounded-2xl p-6 shadow-md space-y-4 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-amber-100/40 rounded-full blur-2xl pointer-events-none" />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-gray-100">
                <div className="flex items-center gap-2.5">
                  <span className="text-2xl">{activeOccasion.emoji}</span>
                  <div>
                    <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                      <span>{activeOccasion.name} Announcement Banner</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-200">
                        Live Festive Banner
                      </span>
                    </h4>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Edit the announcement message scrolling at the top of your storefront during {activeOccasion.name}. Separate multiple messages using <code className="bg-gray-100 text-gray-700 px-1 py-0.5 rounded font-mono font-bold">|</code>.
                    </p>
                  </div>
                </div>

                {FESTIVE_ANNOUNCEMENTS[activeOccasion.id] && (
                  <button
                    type="button"
                    onClick={() => {
                      const defaults = FESTIVE_ANNOUNCEMENTS[activeOccasion.id]?.items.join(" | ");
                      if (defaults) {
                        setAnnouncementText(defaults);
                        toast.success(`Reset to ${activeOccasion.name} default messages! Click 'Save Festive Banner' to publish.`);
                      }
                    }}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-lg border border-indigo-200 transition-colors shrink-0 self-start sm:self-center flex items-center gap-1.5"
                  >
                    <span>»</span>
                    <span>Reset to {activeOccasion.name} Defaults</span>
                  </button>
                )}
              </div>

              {/* Live Festive Banner Preview */}
              {FESTIVE_ANNOUNCEMENTS[activeOccasion.id] && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                    Live Banner Preview
                  </span>
                  <div
                    className="w-full py-2.5 px-4 rounded-xl border flex items-center justify-center gap-3 overflow-hidden text-xs sm:text-sm font-medium shadow-inner"
                    style={{
                      background: FESTIVE_ANNOUNCEMENTS[activeOccasion.id].gradient,
                      borderColor: FESTIVE_ANNOUNCEMENTS[activeOccasion.id].borderColor,
                      color: FESTIVE_ANNOUNCEMENTS[activeOccasion.id].textColor,
                      fontFamily: FESTIVE_ANNOUNCEMENTS[activeOccasion.id].fontFamily,
                    }}
                  >
                    <span className="text-base animate-bounce">
                      {FESTIVE_ANNOUNCEMENTS[activeOccasion.id].icons[0] || "✨"}
                    </span>
                    <span className="truncate max-w-xl text-center">
                      {(announcementText || FESTIVE_ANNOUNCEMENTS[activeOccasion.id].items.join(" | "))
                        .split("|")[0]
                        ?.trim() || `Happy ${activeOccasion.name}!`}
                    </span>
                    <span className="text-base animate-bounce">
                      {FESTIVE_ANNOUNCEMENTS[activeOccasion.id].icons[1] ||
                        FESTIVE_ANNOUNCEMENTS[activeOccasion.id].icons[0] ||
                        "✨"}
                    </span>
                  </div>
                </div>
              )}

              {/* Textarea */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                  Banner Text / Announcement Pipeline
                </label>
                <textarea
                  rows={4}
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  placeholder={`e.g. Happy ${activeOccasion.name}! | Special Festive Offers Inside | Limited Time Deals`}
                  className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-800 bg-slate-50/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all resize-none shadow-inner leading-relaxed"
                />
              </div>

              {/* Save Button */}
              <div className="flex items-center justify-between pt-1">
                <p className="text-[11px] text-gray-400">
                  Tip: Changes are instantly pushed live to the storefront marquee once saved.
                </p>
                <button
                  type="button"
                  onClick={() => saveAnnouncement()}
                  disabled={savingAnnouncement}
                  className="px-6 py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white rounded-xl text-xs font-bold tracking-wide uppercase shadow-md shadow-amber-600/20 active:scale-[0.98] transition-all disabled:opacity-50 flex items-center gap-2"
                >
                  {savingAnnouncement ? (
                    <>
                      <svg className="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Saving Festive Banner...
                    </>
                  ) : (
                    <>
                      <span>💾</span>
                      <span>Save Festive Banner</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4">
            <p className="text-sm text-indigo-800 font-medium leading-relaxed">
              Activate any festive occasion below to run its celebratory ambient animation (e.g. falling flower petals for Onam, sparkles for Diwali, gentle snow for Christmas/New Year, gulal for Holi, confetti for Sales) across your storefront. Your custom Hero Section template and theme remain completely untouched and intact.
            </p>
          </div>

          <div id="occasion-presets-grid" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {OCCASION_PRESETS.map((preset) => {
              const theme = THEMES.find((t) => t.id === preset.themeId);
              const applied = isPresetApplied(preset);
              return (
                <div
                  key={preset.id}
                  className={`border-2 rounded-xl overflow-hidden transition-all ${
                    applied
                      ? "border-emerald-400 ring-2 ring-emerald-100 shadow-sm"
                      : "border-gray-200 hover:border-indigo-300"
                  }`}
                >
                  <div
                    className="h-20 flex items-center gap-3 px-5 relative"
                    style={{ background: theme?.primary ?? "#111", color: theme?.primaryInk ?? "#fff" }}
                  >
                    <span className="text-2xl">{preset.emoji}</span>
                    <div>
                      <p className="font-black tracking-tight">{preset.name}</p>
                      <p className="text-[11px] opacity-75">{theme?.name ?? preset.themeId}</p>
                    </div>
                    {applied && (
                      <span className="absolute top-2 right-2 flex items-center gap-1 bg-emerald-500 text-white text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full shadow-sm">
                        <CheckCircleIcon className="w-3 h-3" /> Applied
                      </span>
                    )}
                  </div>
                  <div className="p-4 bg-white">
                    <p className="text-xs text-gray-500 mb-4 leading-snug">{preset.description}</p>
                    {applied ? (
                      <button
                        onClick={disableActiveOccasion}
                        disabled={disablingOccasion || applyingPreset || !canBannerEdit}
                        className="w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wide bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 shadow-sm"
                      >
                        <XCircleIcon className="w-4 h-4 text-rose-600" />
                        {disablingOccasion ? "Turning Off..." : "Turn Off Animation"}
                      </button>
                    ) : (
                      <button
                        onClick={() => applyOccasionPreset(preset)}
                        disabled={disablingOccasion || applyingPreset || !canBannerEdit}
                        className="w-full py-2.5 rounded-xl text-xs font-bold uppercase tracking-wide bg-indigo-600 hover:bg-indigo-700 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-sm flex items-center justify-center gap-1.5"
                      >
                        <SparklesIcon className="w-4 h-4" />
                        Activate {preset.name}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>


        </div>
      )}

      {/* -¢------¬-¢------¬ ANNOUNCEMENT TAB -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬ */}
      {activeTab === "ANNOUNCEMENT" && (
        <AnnouncementTabPanel
          isOccasionActive={isOccasionActive}
          activeOccasion={activeOccasion}
          setActiveTab={setActiveTab}
          announcementTemplate={announcementTemplate}
          handleAnnouncementTemplateSelect={handleAnnouncementTemplateSelect}
          canBannerEdit={canBannerEdit}
          configLoading={configLoading}
          toggleAnnouncement={toggleAnnouncement}
          togglingAnnouncement={togglingAnnouncement}
          announcementEnabled={announcementEnabled}
          announcementText={announcementText}
          setAnnouncementText={setAnnouncementText}
          saveAnnouncement={saveAnnouncement}
          savingAnnouncement={savingAnnouncement}
        />
      )}

      {/* ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ HERO TAB ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ */}
      {activeTab === "HERO" && (
        <div>
          <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 mb-6">
            <p className="text-sm text-indigo-700 font-medium">
              Choose one of 5 modern hero section templates. Edit each
              template's content independently. The{" "}
              <span className="font-bold">active</span> template is shown on the
              live homepage.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mb-8">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map((key) => {
              const label = HERO_TEMPLATE_LABELS[key];
              const isActive = String(heroConfig.activeTemplate) === key;
              const isEditing = editingHeroTemplate === key;
              const isDarkStrip = key === "2" || key === "3" || key === "5" || key === "6" || key === "8" || key === "9" || key === "10";
              return (
                <div
                  key={key}
                  className={`border-2 rounded-xl overflow-hidden transition-all ${isActive
                    ? "border-indigo-500 shadow-md shadow-indigo-100"
                    : "border-gray-200"
                    }`}
                >
                  {/* Template preview strip */}
                  <div
                    className={`h-24 flex items-center justify-center text-xs font-bold text-white tracking-wider uppercase ${key === "1"
                      ? "bg-gradient-to-r from-gray-100 to-indigo-100 text-gray-700"
                      : key === "2"
                        ? "bg-gradient-to-r from-gray-900 to-gray-700"
                        : key === "3"
                          ? "bg-gradient-to-r from-indigo-950 to-slate-900"
                          : key === "4"
                            ? "bg-gradient-to-r from-rose-50 to-purple-100 text-gray-900"
                            : key === "5"
                              ? "bg-gradient-to-r from-[#FF6A13] to-[#FFB03A] text-white"
                              : key === "6"
                                ? "bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-accent)] text-white"
                                : key === "7"
                                  ? "bg-gradient-to-r from-white to-gray-50 text-gray-700 border-b border-gray-100"
                                  : key === "8"
                                    ? "bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white"
                                    : key === "9"
                                      ? "bg-gradient-to-r from-neutral-800 to-neutral-600"
                                      : "bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white"
                      }`}
                  >
                    <div className="text-center px-3">
                      <p
                        className={`text-base font-black tracking-tight mb-1 ${isDarkStrip ? "text-white" : "text-gray-900"}`}
                      >
                        {label.name}
                      </p>
                      <p
                        className={`text-[10px] font-normal ${isDarkStrip ? "text-white/60" : "text-gray-500"}`}
                      >
                        Template {key}
                      </p>
                    </div>
                  </div>

                  <div className="p-4 bg-white">
                    <p className="text-xs text-gray-500 mb-3 leading-snug">
                      {label.desc}
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleHeroTemplateSelect(Number(key))}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${isActive
                          ? "bg-indigo-100 text-indigo-700 cursor-default"
                          : "bg-gray-100 text-gray-700 hover:bg-indigo-50 hover:text-indigo-700"
                          }`}
                      >
                        {isActive ? "Active" : "Set Active"}
                      </button>
                      <button
                        type="button"
                        onClick={() => openHeroEdit(key)}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                          isEditing
                            ? "bg-indigo-50 text-indigo-700 border-indigo-300"
                            : "bg-white text-gray-600 border-gray-300 hover:border-indigo-400 hover:text-indigo-600"
                        }`}
                      >
                        <PencilSquareIcon className="w-3.5 h-3.5" />
                        Edit
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Hero Template Edit Modal */}
          {editingHeroTemplate && (() => {
            const key = editingHeroTemplate;
            const label = HERO_TEMPLATE_LABELS[key];
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fadeIn"
                onClick={() => setEditingHeroTemplate(null)}
              >
                <div
                  className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Modal Header */}
                  <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/80 sticky top-0 z-10">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                        <PencilSquareIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-800 truncate">
                            Edit Content — {label?.name || `Template ${key}`}
                          </h3>
                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full shrink-0">
                            Template {key}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {label?.desc}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingHeroTemplate(null)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 ml-2"
                      title="Close"
                    >
                      <XMarkIcon className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Modal Body - Scrollable */}
                  <div className="p-5 space-y-4 overflow-y-auto flex-1">
                      {key !== "6" && key !== "9" && key !== "10" && (
                        <>
                          <div>
                            <label className="text-xs font-semibold text-gray-600">
                              Headline{" "}
                              <span className="font-normal text-gray-400">
                                (optional — leave blank to hide)
                              </span>
                            </label>
                            <input
                              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                              value={heroForm.title ?? ""}
                              onChange={(e) =>
                                setHeroForm((p) => ({
                                  ...p,
                                  title: e.target.value,
                                }))
                              }
                              placeholder="Hero headline (leave blank to hide)"
                            />
                          </div>
                          {key !== "5" && (
                            <div>
                              <label className="text-xs font-semibold text-gray-600">
                                Subtitle / Description{" "}
                                <span className="font-normal text-gray-400">
                                  (optional — leave blank to hide)
                                </span>
                              </label>
                              <textarea
                                rows={2}
                                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
                                value={heroForm.subtitle ?? ""}
                                onChange={(e) =>
                                  setHeroForm((p) => ({
                                    ...p,
                                    subtitle: e.target.value,
                                  }))
                                }
                                placeholder="Supporting text below the headline (leave blank to hide)"
                              />
                            </div>
                          )}
                          {key !== "8" && (
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-xs font-semibold text-gray-600">
                                  CTA Button Text{" "}
                                  <span className="font-normal text-gray-400">
                                    (optional)
                                  </span>
                                </label>
                                <input
                                  className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                  value={heroForm.ctaText ?? ""}
                                  onChange={(e) =>
                                    setHeroForm((p) => ({
                                      ...p,
                                      ctaText: e.target.value,
                                    }))
                                  }
                                  placeholder="e.g. Explore Now (leave blank to hide)"
                                />
                              </div>
                              <div>
                                <label className="text-xs font-semibold text-gray-600">
                                  CTA Link{" "}
                                  <span className="font-normal text-gray-400">
                                    (optional)
                                  </span>
                                </label>
                                <input
                                  className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                  value={heroForm.ctaLink ?? ""}
                                  onChange={(e) =>
                                    setHeroForm((p) => ({
                                      ...p,
                                      ctaLink: e.target.value,
                                    }))
                                  }
                                  placeholder="/products"
                                />
                              </div>
                            </div>
                          )}
                        </>
                      )}
                      {key === "1" && (
                        <div>
                          <label className="text-xs font-semibold text-gray-600">
                            Hero Images{" "}
                            <span className="font-normal text-gray-400">
                              (9 slots — fills the 3×3 image grid)
                            </span>
                          </label>
                          <p className="text-[11px] text-gray-400 mb-2">
                            Leave empty to use built-in sample images.
                          </p>
                          <div className="grid grid-cols-3 gap-1.5">
                            {Array.from({ length: 9 }).map((_, i) => {
                              const imgUrl = heroForm.images?.[i] ?? "";
                              const uploading = uploadingHeroImage === i;
                              return (
                                <label
                                  key={i}
                                  className="relative aspect-square rounded-lg overflow-hidden cursor-pointer border-2 border-dashed border-gray-200 hover:border-indigo-400 transition-colors bg-gray-50 flex items-center justify-center group"
                                >
                                  {imgUrl ? (
                                    <>
                                      <img
                                        src={imgUrl}
                                        alt=""
                                        className="w-full h-full object-cover"
                                      />
                                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                        <span className="text-white text-[9px] font-bold">
                                          Replace
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          removeHeroImage(i);
                                        }}
                                        className="absolute top-0.5 right-0.5 bg-red-500 text-white w-4 h-4 rounded-full text-[9px] flex items-center justify-center z-10 leading-none"
                                      >
                                        ×
                                      </button>
                                    </>
                                  ) : uploading ? (
                                    <div className="flex flex-col items-center justify-center gap-1">
                                      <svg className="animate-spin h-4 w-4 text-indigo-600" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                      </svg>
                                      <span className="text-[8px] text-indigo-600 font-bold tracking-wide">
                                        Uploading
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="text-center">
                                      <PhotoIcon className="w-4 h-4 text-gray-300 mx-auto" />
                                      <span className="text-[9px] text-gray-400 mt-0.5 block">
                                        {i + 1}
                                      </span>
                                    </div>
                                  )}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) uploadHeroImage(f, i);
                                      e.target.value = "";
                                    }}
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {key === "2" && (
                        <>
                          <div>
                            <label className="text-xs font-semibold text-gray-600">
                              Accent Label{" "}
                              <span className="font-normal text-gray-400">
                                (optional — small pill badge above headline, leave blank to hide)
                              </span>
                            </label>
                            <input
                              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                              value={heroForm.accentText ?? ""}
                              onChange={(e) =>
                                setHeroForm((p) => ({
                                  ...p,
                                  accentText: e.target.value,
                                }))
                              }
                              placeholder="e.g. SS26 Collection (leave blank to hide)"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-semibold text-gray-600">
                              Full-Width Background Photo{" "}
                              <span className="font-normal text-gray-400">
                                (leave blank for default)
                              </span>
                            </label>
                          <div className="mt-1 flex gap-2">
                            <input
                              className="flex-1 min-w-0 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                              value={heroForm.bgImage ?? ""}
                              onChange={(e) =>
                                setHeroForm((p) => ({
                                  ...p,
                                  bgImage: e.target.value,
                                }))
                              }
                              placeholder="https://..."
                            />
                            <label className="flex-none cursor-pointer flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 text-xs text-gray-600 hover:border-indigo-400 hover:text-indigo-600 transition-colors bg-white whitespace-nowrap">
                              {uploadingBgImage ? (
                                <>
                                  <svg className="animate-spin h-3.5 w-3.5 text-indigo-600" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                  </svg>
                                  <span>Uploading...</span>
                                </>
                              ) : (
                                <>
                                  <PhotoIcon className="w-3.5 h-3.5" />
                                  <span>Upload</span>
                                </>
                              )}
                              <input
                                type="file"
                                accept="image/*"
                                className="sr-only"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) uploadHeroBgImage(f);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                          </div>
                          {heroForm.bgImage && (
                            <div className="mt-2 min-h-[160px] max-h-72 w-full rounded-xl overflow-hidden border border-gray-200 bg-neutral-950 relative group flex items-center justify-center p-2.5 shadow-inner">
                              <img
                                src={heroForm.bgImage}
                                alt=""
                                className="max-h-64 w-auto h-auto object-contain rounded-lg shadow-md"
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.preventDefault();
                                  removeHeroBgImage();
                                }}
                                className="absolute top-2 right-2 bg-red-500 hover:bg-red-600 text-white text-[11px] font-medium px-2.5 py-1 rounded-lg shadow-md flex items-center gap-1 transition-colors z-10 cursor-pointer"
                                title="Remove image"
                              >
                                <TrashIcon className="w-3 h-3" />
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                      {key === "3" && (
                        <>
                          <div>
                            <label className="text-xs font-semibold text-gray-600">
                              Accent Label{" "}
                              <span className="font-normal text-gray-400">
                                (optional — small text above headline, leave blank to hide)
                              </span>
                            </label>
                            <input
                              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                              value={heroForm.accentText ?? ""}
                              onChange={(e) =>
                                setHeroForm((p) => ({
                                  ...p,
                                  accentText: e.target.value,
                                }))
                              }
                              placeholder="e.g. New Season (leave blank to hide)"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-semibold text-gray-600">
                              Collage Images{" "}
                              <span className="font-normal text-gray-400">
                                (4 slots — first spans full width)
                              </span>
                            </label>
                            <p className="text-[11px] text-gray-400 mb-2">
                              Leave empty to use built-in sample images.
                            </p>
                            <div className="grid grid-cols-2 gap-1.5">
                              {Array.from({ length: 4 }).map((_, i) => {
                                const imgUrl = heroForm.images?.[i] ?? "";
                                const uploading = uploadingHeroImage === i;
                                return (
                                  <label
                                    key={i}
                                    className={`relative overflow-hidden cursor-pointer border-2 border-dashed border-gray-200 hover:border-indigo-400 transition-colors bg-gray-50 flex items-center justify-center group rounded-lg ${i === 0 ? "col-span-2" : ""}`}
                                    style={{
                                      aspectRatio: i === 0 ? "3/1" : "1/1",
                                    }}
                                  >
                                    {imgUrl ? (
                                      <>
                                        <img
                                          src={imgUrl}
                                          alt=""
                                          className="w-full h-full object-cover"
                                        />
                                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                          <span className="text-white text-[9px] font-bold">
                                            Replace
                                          </span>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.preventDefault();
                                            removeHeroImage(i);
                                          }}
                                          className="absolute top-0.5 right-0.5 bg-red-500 text-white w-4 h-4 rounded-full text-[9px] flex items-center justify-center z-10 leading-none"
                                        >
                                          ×
                                        </button>
                                      </>
                                    ) : uploading ? (
                                      <div className="flex flex-col items-center justify-center gap-1">
                                        <svg className="animate-spin h-4 w-4 text-indigo-600" fill="none" viewBox="0 0 24 24">
                                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                        </svg>
                                        <span className="text-[8px] text-indigo-600 font-bold tracking-wide">
                                          Uploading
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="text-center">
                                        <PhotoIcon className="w-4 h-4 text-gray-300 mx-auto" />
                                        <span className="text-[9px] text-gray-400 mt-0.5 block">
                                          {i === 0
                                            ? "Wide image"
                                            : `Slot ${i + 1}`}
                                        </span>
                                      </div>
                                    )}
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="sr-only"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) uploadHeroImage(f, i);
                                        e.target.value = "";
                                      }}
                                    />
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        </>
                      )}
                      {key === "4" && (
                        <>
                          <div>
                            <label className="text-xs font-semibold text-gray-600">
                              Accent Label{" "}
                              <span className="font-normal text-gray-400">
                                (optional — small text above headline, leave blank to hide)
                              </span>
                            </label>
                            <input
                              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                              value={heroForm.accentText ?? ""}
                              onChange={(e) =>
                                setHeroForm((p) => ({
                                  ...p,
                                  accentText: e.target.value,
                                }))
                              }
                              placeholder="e.g. Trendy Collections (leave blank to hide)"
                            />
                          </div>
                          <div>
                            <label className="text-xs font-semibold text-gray-600">
                              Highlighted Word
                            </label>
                            <input
                              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                              value={heroForm.highlightText ?? ""}
                              onChange={(e) =>
                                setHeroForm((p) => ({
                                  ...p,
                                  highlightText: e.target.value,
                                }))
                              }
                              placeholder="Create"
                            />
                            <p className="text-[11px] text-gray-400 mt-0.5">
                              This exact word in the title will be rendered in
                              rose/pink color.
                            </p>
                          </div>
                          <div>
                            <label className="text-xs font-semibold text-gray-600">
                              Product / Model Image{" "}
                              <span className="font-normal text-gray-400">
                                (leave blank for default)
                              </span>
                            </label>
                            <div className="mt-1 flex gap-2">
                              <input
                                className="flex-1 min-w-0 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                value={heroForm.bgImage ?? ""}
                                onChange={(e) =>
                                  setHeroForm((p) => ({
                                    ...p,
                                    bgImage: e.target.value,
                                  }))
                                }
                                placeholder="https://..."
                              />
                              <label className="flex-none cursor-pointer flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 text-xs text-gray-600 hover:border-indigo-400 hover:text-indigo-600 transition-colors bg-white whitespace-nowrap">
                                {uploadingBgImage ? (
                                  <>
                                    <svg className="animate-spin h-3.5 w-3.5 text-indigo-600" fill="none" viewBox="0 0 24 24">
                                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                    </svg>
                                    <span>Uploading...</span>
                                  </>
                                ) : (
                                  <>
                                    <PhotoIcon className="w-3.5 h-3.5" />
                                    <span>Upload</span>
                                  </>
                                )}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="sr-only"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) uploadHeroBgImage(f);
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            </div>
                            <p className="text-[11px] text-amber-600 flex items-center gap-1 mt-1 font-medium">
                              <span>⚠️</span> For best results, use a PNG image with a transparent background.
                            </p>
                            {heroForm.bgImage && (
                              <div className="mt-2 min-h-[160px] max-h-72 w-full rounded-xl overflow-hidden border border-gray-200 bg-neutral-950 relative group flex items-center justify-center p-2.5 shadow-inner">
                                <img
                                  src={heroForm.bgImage}
                                  alt=""
                                  className="max-h-64 w-auto h-auto object-contain rounded-lg shadow-md"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    removeHeroBgImage();
                                  }}
                                  className="absolute top-2 right-2 bg-red-500 hover:bg-red-600 text-white text-[11px] font-medium px-2.5 py-1 rounded-lg shadow-md flex items-center gap-1 transition-colors z-10 cursor-pointer"
                                  title="Remove image"
                                >
                                  <TrashIcon className="w-3 h-3" />
                                  Remove
                                </button>
                              </div>
                            )}
                          </div>
                          <div>
                            <label className="text-xs font-semibold text-gray-600">
                              Floating Badge Text{" "}
                              <span className="font-normal text-gray-400">
                                (optional)
                              </span>
                            </label>
                            <textarea
                              rows={2}
                              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none font-mono"
                              value={heroForm.badgeText ?? ""}
                              onChange={(e) =>
                                setHeroForm((p) => ({
                                  ...p,
                                  badgeText: e.target.value,
                                }))
                              }
                              placeholder={"25%\nDiscount on Everything"}
                            />
                            <p className="text-[11px] text-gray-400 mt-0.5">
                              First line = big text (e.g. &quot;25%&quot;),
                              second line = subtitle. Leave blank to hide the
                              badge.
                            </p>
                          </div>
                        </>
                      )}
                      {key === "5" && (
                        <div className="space-y-3">
                          <div>
                            <label className="text-xs font-semibold text-gray-600 block">
                              Top Accent Title{" "}
                              <span className="font-normal text-gray-400">
                                (optional — small text above headline, leave blank to hide)
                              </span>
                            </label>
                            <input
                              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white"
                              value={heroForm.accentText ?? ""}
                              onChange={(e) =>
                                setHeroForm((p) => ({
                                  ...p,
                                  accentText: e.target.value,
                                }))
                              }
                              placeholder="e.g. New Season (leave blank to hide)"
                            />
                          </div>
                          <label className="text-xs font-semibold text-gray-600 block">
                            Collage Images{" "}
                            <span className="font-normal text-gray-400">
                              (7 slots — matching the Fashion Gallery layout)
                            </span>
                          </label>
                          <p className="text-[11px] text-gray-400">
                            Leave empty to use built-in sample images.
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {[
                              { label: "Col 1 - Top (Orange Suit)", desc: "Aspect 3:4" },
                              { label: "Col 1 - Bottom (Kid)", desc: "Aspect 4:3" },
                              { label: "Col 2 (Green Coat Woman)", desc: "Aspect 1:2" },
                              { label: "Col 3 (Yellow Hat)", desc: "Aspect Square" },
                              { label: "Col 4 (White Cargo Suit)", desc: "Aspect 1:2" },
                              { label: "Col 5 - Top (Red Glasses)", desc: "Aspect 4:3" },
                              { label: "Col 5 - Bottom (Green Suit)", desc: "Aspect 4:3" },
                            ].map((slot, i) => {
                              const imgUrl = heroForm.images?.[i] ?? "";
                              const uploading = uploadingHeroImage === i;
                              return (
                                <label
                                  key={i}
                                  className="relative rounded-lg overflow-hidden cursor-pointer border-2 border-dashed border-gray-200 hover:border-indigo-400 transition-colors bg-white flex flex-col items-center justify-center p-2 text-center group min-h-[90px]"
                                >
                                  {imgUrl ? (
                                    <>
                                      <img
                                        src={imgUrl}
                                        alt=""
                                        className="absolute inset-0 w-full h-full object-cover"
                                      />
                                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                        <span className="text-white text-[9px] font-bold">
                                          Replace
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.preventDefault();
                                          removeHeroImage(i);
                                        }}
                                        className="absolute top-0.5 right-0.5 bg-red-500 text-white w-4 h-4 rounded-full text-[9px] flex items-center justify-center z-10 leading-none"
                                      >
                                        ×
                                      </button>
                                    </>
                                  ) : uploading ? (
                                    <div className="flex flex-col items-center justify-center gap-1">
                                      <svg className="animate-spin h-4 w-4 text-indigo-600" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                      </svg>
                                      <span className="text-[8px] text-indigo-600 font-bold tracking-wide">
                                        Uploading
                                      </span>
                                    </div>
                                  ) : (
                                    <div className="z-10">
                                      <PhotoIcon className="w-4 h-4 text-gray-300 mx-auto mb-1" />
                                      <span className="text-[9px] font-semibold text-gray-600 block leading-tight">
                                        {slot.label}
                                      </span>
                                      <span className="text-[8px] text-gray-400 block mt-0.5">
                                        {slot.desc}
                                      </span>
                                    </div>
                                  )}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) uploadHeroImage(f, i);
                                      e.target.value = "";
                                    }}
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {key === "6" && (
                        <div className="space-y-4">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-xs font-bold text-gray-700">
                                3 Editorial Columns &amp; Labels
                              </label>
                              <span className="text-[10px] text-gray-400">
                                3 Split Banners
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-400 mb-3">
                              Configure photo, title text link, destination URL, and bottom tag for each column.
                            </p>

                            <div className="space-y-3.5">
                              {[0, 1, 2].map((idx) => {
                                const imgUrl = heroForm.images?.[idx] ?? "";
                                const uploading = uploadingHeroImage === idx;
                                const colTitle = idx === 0 ? "Column 1 (Left)" : idx === 1 ? "Column 2 (Center)" : "Column 3 (Right)";

                                return (
                                  <div
                                    key={idx}
                                    className="p-3.5 bg-white rounded-xl border border-gray-200 shadow-xs space-y-3 transition-all hover:border-gray-300"
                                  >
                                    <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                                      <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 rounded-full bg-indigo-50 text-indigo-600 font-bold text-[11px] flex items-center justify-center border border-indigo-100">
                                          {idx + 1}
                                        </span>
                                        <span className="text-xs font-bold text-gray-800">
                                          {colTitle}
                                        </span>
                                      </div>
                                      {imgUrl ? (
                                        <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                                          Photo Loaded
                                        </span>
                                      ) : (
                                        <span className="text-[10px] text-gray-400 font-normal">
                                          Default Photo
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex flex-col sm:flex-row gap-3.5 items-start">
                                      {/* Image Upload Box */}
                                      <div className="w-full sm:w-28 flex-shrink-0">
                                        <label className="relative block aspect-[4/3] sm:aspect-square sm:w-28 sm:h-28 rounded-xl overflow-hidden cursor-pointer border-2 border-dashed border-gray-200 hover:border-indigo-400 transition-all bg-gray-50/80 hover:bg-indigo-50/20 flex items-center justify-center group shadow-xs">
                                          {imgUrl ? (
                                            <>
                                              <img
                                                src={imgUrl}
                                                alt=""
                                                className="w-full h-full object-cover"
                                              />
                                              <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                <span className="text-white text-[10px] font-bold px-2 py-1 rounded bg-black/60 backdrop-blur-xs">
                                                  Replace
                                                </span>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.preventDefault();
                                                  e.stopPropagation();
                                                  removeHeroImage(idx);
                                                }}
                                                className="absolute top-1.5 right-1.5 bg-red-500 hover:bg-red-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center z-10 leading-none shadow transition-transform hover:scale-110 cursor-pointer"
                                                title="Remove photo"
                                              >
                                                ×
                                              </button>
                                            </>
                                          ) : uploading ? (
                                            <div className="flex flex-col items-center justify-center gap-1.5 p-2 text-center">
                                              <svg className="animate-spin h-5 w-5 text-indigo-600" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                              </svg>
                                              <span className="text-[10px] text-indigo-600 font-bold">Uploading...</span>
                                            </div>
                                          ) : (
                                            <div className="text-center p-2">
                                              <HeroPhotoIcon className="w-5 h-5 text-gray-400 group-hover:text-indigo-500 mx-auto transition-colors" />
                                              <span className="text-[10px] font-semibold text-gray-500 group-hover:text-indigo-600 mt-1 block">
                                                Upload Photo
                                              </span>
                                              <span className="text-[8px] text-gray-400 block mt-0.5">JPG, PNG, WEBP</span>
                                            </div>
                                          )}
                                          <input
                                            type="file"
                                            accept="image/*"
                                            className="sr-only"
                                            onChange={(e) => {
                                              const f = e.target.files?.[0];
                                              if (f) uploadHeroImage(f, idx);
                                              e.target.value = "";
                                            }}
                                          />
                                        </label>
                                      </div>

                                      {/* Inputs Stack (Full Width, Spacious) */}
                                      <div className="flex-1 w-full space-y-2 min-w-0">
                                        {/* Title input */}
                                        <div>
                                          <label className="text-[11px] font-semibold text-gray-700 block mb-0.5">
                                            Title / Text Link
                                          </label>
                                          <input
                                            type="text"
                                            value={heroForm.imageTitles?.[idx] ?? ""}
                                            onChange={(e) => {
                                              const titles = [...(heroForm.imageTitles ?? ["", "", ""])];
                                              titles[idx] = e.target.value;
                                              setHeroForm((p) => ({ ...p, imageTitles: titles }));
                                            }}
                                            placeholder={idx === 0 ? "Shop Chains" : idx === 1 ? "Shop Rings" : "SS26 Campaign: Out Now"}
                                            className="w-full border border-gray-300 bg-white rounded-lg px-3 py-1.5 text-xs text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                                          />
                                        </div>

                                        {/* Link input */}
                                        <div>
                                          <label className="text-[11px] font-semibold text-gray-700 block mb-0.5">
                                            Destination Link
                                          </label>
                                          <input
                                            type="text"
                                            value={heroForm.imageLinks?.[idx] ?? ""}
                                            onChange={(e) => {
                                              const links = [...(heroForm.imageLinks ?? ["", "", ""])];
                                              links[idx] = e.target.value;
                                              setHeroForm((p) => ({ ...p, imageLinks: links }));
                                            }}
                                            placeholder="/products"
                                            className="w-full border border-gray-300 bg-white rounded-lg px-3 py-1.5 text-xs text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors font-mono text-[11px]"
                                          />
                                        </div>

                                        {/* Subtitle input */}
                                        <div>
                                          <label className="text-[11px] font-semibold text-gray-700 block mb-0.5">
                                            Bottom Tag / Caption
                                          </label>
                                          <input
                                            type="text"
                                            value={heroForm.imageSubtitles?.[idx] ?? ""}
                                            onChange={(e) => {
                                              const subs = [...(heroForm.imageSubtitles ?? ["", "", ""])];
                                              subs[idx] = e.target.value;
                                              setHeroForm((p) => ({ ...p, imageSubtitles: subs }));
                                            }}
                                            placeholder={idx === 2 ? "SOURCE MATERIAL" : "Optional (e.g. NEW DROP)"}
                                            className="w-full border border-gray-300 bg-white rounded-lg px-3 py-1.5 text-xs text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors"
                                          />
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                      {key === "7" && (
                        <div>
                          <label className="text-xs font-semibold text-gray-600">
                            Accent Label{" "}
                            <span className="font-normal text-gray-400">
                              (optional — small text above headline, leave blank to hide)
                            </span>
                          </label>
                          <input
                            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                            value={heroForm.accentText ?? ""}
                            onChange={(e) => setHeroForm((p) => ({ ...p, accentText: e.target.value }))}
                            placeholder="e.g. The Collection (leave blank to hide)"
                          />
                        </div>
                      )}
                      {key === "8" && (
                        <div className="space-y-3.5">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-xs font-bold text-gray-700">
                                Gallery Arc Images
                              </label>
                              <span className="text-[10px] text-gray-400">
                                7 Slots • 3D Curved Ribbon
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-400 mb-3">
                              Upload photos for the 7 arc positions. Slot 4 sits in the front center. Leave empty to use defaults.
                            </p>

                            <div className="grid grid-cols-2 gap-3">
                              {[0, 1, 2, 3, 4, 5, 6].map((i) => {
                                const imgUrl = heroForm.images?.[i] ?? "";
                                const uploading = uploadingHeroImage === i;
                                const isCenter = i === 3;
                                const slotLabels = [
                                  "Far Left",
                                  "Left",
                                  "Mid-Left",
                                  "Center (Hero)",
                                  "Mid-Right",
                                  "Right",
                                  "Far Right",
                                ];

                                return (
                                  <div
                                    key={i}
                                    className={`relative flex flex-col bg-white rounded-xl border p-2.5 shadow-xs transition-all ${
                                      isCenter
                                        ? "border-indigo-400 ring-2 ring-indigo-50 bg-indigo-50/20"
                                        : "border-gray-200 hover:border-gray-300"
                                    }`}
                                  >
                                    <div className="flex items-center justify-between mb-2">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span
                                          className={`w-4 h-4 rounded-full font-bold text-[10px] flex items-center justify-center shrink-0 ${
                                            isCenter
                                              ? "bg-indigo-600 text-white"
                                              : "bg-gray-100 text-gray-700"
                                          }`}
                                        >
                                          {i + 1}
                                        </span>
                                        <span
                                          className={`text-[11px] font-bold truncate ${
                                            isCenter ? "text-indigo-700" : "text-gray-800"
                                          }`}
                                        >
                                          {slotLabels[i]}
                                        </span>
                                      </div>
                                      {isCenter && (
                                        <span className="text-[8px] font-bold bg-indigo-600 text-white px-1.5 py-0.5 rounded-full shrink-0 uppercase tracking-wider">
                                          Center
                                        </span>
                                      )}
                                    </div>

                                    <label className="relative aspect-[3/4] w-full rounded-lg overflow-hidden cursor-pointer border-2 border-dashed border-gray-200 hover:border-indigo-400 transition-all bg-gray-50/80 hover:bg-indigo-50/20 flex items-center justify-center group shadow-2xs">
                                      {imgUrl ? (
                                        <>
                                          <img
                                            src={imgUrl}
                                            alt={slotLabels[i]}
                                            className="w-full h-full object-cover"
                                          />
                                          <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                            <span className="text-white text-[10px] font-bold px-2 py-1 rounded bg-black/60 backdrop-blur-xs">
                                              Replace
                                            </span>
                                          </div>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.preventDefault();
                                              e.stopPropagation();
                                              removeHeroImage(i);
                                            }}
                                            className="absolute top-1.5 right-1.5 bg-red-500 hover:bg-red-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center z-10 leading-none shadow transition-transform hover:scale-110 cursor-pointer"
                                            title="Remove photo"
                                          >
                                            ×
                                          </button>
                                        </>
                                      ) : uploading ? (
                                        <div className="flex flex-col items-center justify-center gap-1 p-2 text-center">
                                          <svg
                                            className="animate-spin h-5 w-5 text-indigo-600"
                                            fill="none"
                                            viewBox="0 0 24 24"
                                          >
                                            <circle
                                              className="opacity-25"
                                              cx="12"
                                              cy="12"
                                              r="10"
                                              stroke="currentColor"
                                              strokeWidth="4"
                                            />
                                            <path
                                              className="opacity-75"
                                              fill="currentColor"
                                              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                                            />
                                          </svg>
                                          <span className="text-[9px] text-indigo-600 font-bold">
                                            Uploading
                                          </span>
                                        </div>
                                      ) : (
                                        <div className="text-center p-2">
                                          <HeroPhotoIcon className="w-5 h-5 text-gray-400 group-hover:text-indigo-500 mx-auto transition-colors" />
                                          <span className="text-[10px] font-semibold text-gray-500 group-hover:text-indigo-600 mt-1 block">
                                            Upload
                                          </span>
                                        </div>
                                      )}
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="sr-only"
                                        onChange={(e) => {
                                          const f = e.target.files?.[0];
                                          if (f) uploadHeroImage(f, i);
                                          e.target.value = "";
                                        }}
                                      />
                                    </label>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Direct Image URL input dropdown */}
                          <details className="mt-2 text-xs text-gray-500">
                            <summary className="cursor-pointer hover:text-indigo-600 font-medium select-none text-[11px] py-1">
                              Or paste direct image URLs...
                            </summary>
                            <div className="grid grid-cols-1 gap-2 mt-2 pt-2 border-t border-gray-100">
                              {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                                <div key={idx} className="flex items-center gap-1.5">
                                  <span className="text-[10px] font-bold text-gray-400 w-14 shrink-0">
                                    Slot {idx + 1}:
                                  </span>
                                  <input
                                    type="text"
                                    value={heroForm.images?.[idx] ?? ""}
                                    onChange={(e) => {
                                      const imgs = [
                                        ...(heroForm.images ?? ["", "", "", "", "", "", ""]),
                                      ];
                                      imgs[idx] = e.target.value;
                                      setHeroForm((p) => ({ ...p, images: imgs }));
                                    }}
                                    placeholder="https://..."
                                    className="w-full border border-gray-200 rounded-lg px-2.5 py-1 text-[11px] text-gray-700 focus:outline-none focus:ring-1 focus:ring-indigo-400 bg-white"
                                  />
                                </div>
                              ))}
                            </div>
                          </details>
                        </div>
                      )}
                      {key === "9" && (
                        <div className="space-y-4">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-xs font-bold text-gray-700">
                                5 Carousel Banner Images
                              </label>
                              <span className="text-[10px] text-gray-400">
                                Auto-rotates (2s)
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-400 mb-3">
                              Upload or paste image URLs for your banner slides (up to 5). If you add 3, only 3 will be shown. If you add 1, only that 1 will be shown. Empty slots are not displayed.
                            </p>

                            {/* Recommended Dimensions Banner Card */}
                            <div className="mb-4 p-3.5 bg-indigo-50/70 border border-indigo-100 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-indigo-950">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">Recommended Dimensions</span>
                                  <span className="bg-indigo-600 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">2.65 : 1 Ratio</span>
                                </div>
                                <p className="text-xs text-indigo-800">
                                  <strong>1920 × 720 px</strong> (Desktop) • <strong>1280 × 580 px</strong> (Tablet) • <strong>800 × 450 px</strong> (Mobile 16:9)
                                </p>
                              </div>
                              <div className="text-[11px] font-medium text-indigo-600 bg-white px-2.5 py-1 rounded-lg border border-indigo-200 shrink-0 self-start sm:self-auto">
                                Auto Carousel (5s) • Rounded Widescreen
                              </div>
                            </div>

                            <div className="space-y-3.5">
                              {[0, 1, 2, 3, 4].map((idx) => {
                                const imgUrl = heroForm.images?.[idx] ?? "";
                                const uploading = uploadingHeroImage === idx;

                                return (
                                  <div
                                    key={idx}
                                    className="p-3.5 bg-white rounded-xl border border-gray-200 shadow-xs space-y-3 transition-all hover:border-gray-300"
                                  >
                                    <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                                      <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 rounded-full bg-indigo-50 text-indigo-600 font-bold text-[11px] flex items-center justify-center border border-indigo-100">
                                          {idx + 1}
                                        </span>
                                        <span className="text-xs font-bold text-gray-800">
                                          Banner Slide {idx + 1}
                                        </span>
                                      </div>
                                      {imgUrl ? (
                                        <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                                          Custom Photo
                                        </span>
                                      ) : (
                                        <span className="text-[10px] text-gray-400 font-normal">
                                          Empty (omitted)
                                        </span>
                                      )}
                                    </div>

                                    <div className="flex flex-col sm:flex-row gap-3.5 items-start">
                                      {/* Image Upload / Preview Box (Referral 2.65:1 Aspect Ratio) */}
                                      <div className="w-full sm:w-44 flex-shrink-0">
                                        <label className="relative block aspect-[2.65/1] sm:w-44 rounded-xl overflow-hidden cursor-pointer border-2 border-dashed border-gray-200 hover:border-indigo-400 transition-all bg-gray-50/80 hover:bg-indigo-50/20 flex items-center justify-center group shadow-xs">
                                          {imgUrl ? (
                                            <>
                                              <img
                                                src={imgUrl}
                                                alt={`Banner ${idx + 1}`}
                                                className="w-full h-full object-cover"
                                              />
                                              <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                <span className="text-white text-[10px] font-bold px-2 py-1 rounded bg-black/60 backdrop-blur-xs">
                                                  Replace
                                                </span>
                                              </div>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.preventDefault();
                                                  e.stopPropagation();
                                                  removeHeroImage(idx);
                                                }}
                                                className="absolute top-1.5 right-1.5 bg-red-500 hover:bg-red-600 text-white w-5 h-5 rounded-full text-xs flex items-center justify-center z-10 leading-none shadow transition-transform hover:scale-110 cursor-pointer"
                                                title="Remove banner"
                                              >
                                                ×
                                              </button>
                                            </>
                                          ) : uploading ? (
                                            <div className="flex flex-col items-center justify-center gap-1.5 p-2 text-center">
                                              <svg className="animate-spin h-5 w-5 text-indigo-600" fill="none" viewBox="0 0 24 24">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                              </svg>
                                              <span className="text-[10px] text-indigo-600 font-bold">Uploading...</span>
                                            </div>
                                          ) : (
                                            <div className="text-center p-2">
                                              <PhotoIcon className="w-5 h-5 text-gray-400 group-hover:text-indigo-500 mx-auto transition-colors" />
                                              <span className="text-[10px] font-semibold text-gray-500 group-hover:text-indigo-600 mt-1 block">
                                                Upload Banner
                                              </span>
                                              <span className="text-[8px] text-gray-400 block mt-0.5 font-medium">2.65:1 (1920 × 720 px)</span>
                                            </div>
                                          )}
                                          <input
                                            type="file"
                                            accept="image/*"
                                            className="sr-only"
                                            onChange={(e) => {
                                              const f = e.target.files?.[0];
                                              if (f) uploadHeroImage(f, idx);
                                              e.target.value = "";
                                            }}
                                          />
                                        </label>
                                      </div>

                                      {/* Direct Image URL & Optional Destination Link */}
                                      <div className="flex-1 w-full space-y-2 min-w-0">
                                        <div>
                                          <label className="text-[11px] font-semibold text-gray-700 block mb-1">
                                            Direct Image URL
                                          </label>
                                          <input
                                            type="text"
                                            value={heroForm.images?.[idx] ?? ""}
                                            onChange={(e) => {
                                              const imgs = [...(heroForm.images ?? ["", "", "", "", ""])];
                                              imgs[idx] = e.target.value;
                                              setHeroForm((p) => ({ ...p, images: imgs }));
                                            }}
                                            placeholder="https://... (or upload photo on the left)"
                                            className="w-full border border-gray-300 bg-white rounded-lg px-3 py-1.5 text-xs text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors font-mono text-[11px]"
                                          />
                                        </div>

                                        <div>
                                          <label className="text-[11px] font-semibold text-gray-700 block mb-1">
                                            Slide Destination Link (Optional)
                                          </label>
                                          <input
                                            type="text"
                                            value={heroForm.imageLinks?.[idx] ?? ""}
                                            onChange={(e) => {
                                              const links = [...(heroForm.imageLinks ?? ["", "", "", "", ""])];
                                              links[idx] = e.target.value;
                                              setHeroForm((p) => ({ ...p, imageLinks: links }));
                                            }}
                                            placeholder="/products or /categories/sarees or https://..."
                                            className="w-full border border-gray-300 bg-white rounded-lg px-3 py-1.5 text-xs text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-colors text-[11px]"
                                          />
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                      {key === "10" && (
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs font-semibold text-gray-600">
                                Main Headline (Serif Font)
                              </label>
                              <input
                                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                value={heroForm.title ?? ""}
                                onChange={(e) =>
                                  setHeroForm((p) => ({
                                    ...p,
                                    title: e.target.value,
                                  }))
                                }
                                placeholder="Festive"
                              />
                            </div>
                            <div>
                              <label className="text-xs font-semibold text-gray-600">
                                Script Accent Word (Cursive Font)
                              </label>
                              <input
                                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 font-serif italic"
                                value={heroForm.highlightText ?? ""}
                                onChange={(e) =>
                                  setHeroForm((p) => ({
                                    ...p,
                                    highlightText: e.target.value,
                                  }))
                                }
                                placeholder="Sale"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-xs font-semibold text-gray-600">
                              Offer Subtitle Lines{" "}
                              <span className="font-normal text-gray-400">
                                (press enter for new line)
                              </span>
                            </label>
                            <textarea
                              rows={2}
                              className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none font-serif"
                              value={heroForm.subtitle ?? ""}
                              onChange={(e) =>
                                setHeroForm((p) => ({
                                  ...p,
                                  subtitle: e.target.value,
                                }))
                              }
                              placeholder={"Flat 50% OFF +\nExtra Rs.1000/- OFF"}
                            />
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs font-semibold text-gray-600">
                                Button Text
                              </label>
                              <input
                                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 uppercase text-xs tracking-wider"
                                value={heroForm.ctaText ?? ""}
                                onChange={(e) =>
                                  setHeroForm((p) => ({
                                    ...p,
                                    ctaText: e.target.value,
                                  }))
                                }
                                placeholder="Explore More"
                              />
                            </div>
                            <div>
                              <label className="text-xs font-semibold text-gray-600">
                                Button Destination Link
                              </label>
                              <input
                                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                value={heroForm.ctaLink ?? ""}
                                onChange={(e) =>
                                  setHeroForm((p) => ({
                                    ...p,
                                    ctaLink: e.target.value,
                                  }))
                                }
                                placeholder="/products"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="text-xs font-semibold text-gray-600 block mb-1">
                              Background Banner Photo
                            </label>
                            <p className="text-[11px] text-gray-500 mb-2">
                              Upload a background image or paste an image URL. Recommended: <strong>1920 × 400 px</strong> (Half-Height Compact Banner).
                            </p>
                            <div className="flex gap-2">
                              <input
                                className="flex-1 min-w-0 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                value={heroForm.bgImage ?? ""}
                                onChange={(e) =>
                                  setHeroForm((p) => ({
                                    ...p,
                                    bgImage: e.target.value,
                                  }))
                                }
                                placeholder="https://..."
                              />
                              <label className="flex-none cursor-pointer flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 text-xs text-gray-600 hover:border-indigo-400 hover:text-indigo-600 transition-colors bg-white whitespace-nowrap">
                                {uploadingBgImage ? (
                                  <>
                                    <svg className="animate-spin h-3.5 w-3.5 text-indigo-600" fill="none" viewBox="0 0 24 24">
                                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                    </svg>
                                    <span>Uploading...</span>
                                  </>
                                ) : (
                                  <>
                                    <PhotoIcon className="w-3.5 h-3.5" />
                                    <span>Upload</span>
                                  </>
                                )}
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="sr-only"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) uploadHeroBgImage(f);
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            </div>

                            {heroForm.bgImage && (
                              <div className="mt-2 w-full rounded-xl overflow-hidden border border-gray-200 bg-neutral-950 relative group p-2 shadow-inner">
                                <img
                                  src={heroForm.bgImage}
                                  alt=""
                                  className="w-full h-auto max-h-64 object-contain rounded-lg"
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    removeHeroBgImage();
                                  }}
                                  className="absolute top-3 right-3 bg-red-500 hover:bg-red-600 text-white text-[11px] font-medium px-2.5 py-1 rounded-lg shadow-md flex items-center gap-1 transition-colors z-10 cursor-pointer"
                                  title="Remove image"
                                >
                                  <TrashIcon className="w-3 h-3" />
                                  Remove
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                  </div>

                  {/* Modal Footer */}
                  <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/80 flex items-center justify-end gap-2.5 sticky bottom-0 z-10">
                    <button
                      type="button"
                      onClick={() => setEditingHeroTemplate(null)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-xl transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => saveHeroTemplate()}
                      disabled={savingHero}
                      className="px-5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-xl shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      {savingHero ? (
                        <>
                          <svg className="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                          </svg>
                          <span>Saving...</span>
                        </>
                      ) : (
                        "Save Template"
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* -¢------¬-¢------¬ HEADER TAB -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬ */}
      {activeTab === "HEADER" && (
        <div className="space-y-6 animate-fadeIn">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <p className="text-sm text-slate-700 font-medium">
              Choose one of 6 Navbar designs paired directly with each Footer UI combination. Each navbar UI is crafted with unique aesthetics and butter-smooth transitions.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {(["1", "2", "3", "4", "5", "6"] as const).map((key) => {
              const label = NAVBAR_TEMPLATE_LABELS[key];
              const isActive = String(navbarConfig.activeTemplate) === key;
              const isEditing = editingNavbarTemplate === key;
              const customBg = navbarConfig.templates?.[key]?.bgColor;
              const customText = navbarConfig.templates?.[key]?.textColor;

              return (
                <div
                  key={key}
                  className={`border-2 rounded-xl overflow-hidden transition-all duration-300 flex flex-col ${
                    isActive
                      ? "border-indigo-500 shadow-lg shadow-indigo-100 bg-white"
                      : "border-gray-200 bg-white hover:border-gray-300 hover:shadow-md"
                  }`}
                >
                  {/* Visual Preview Strip */}
                  <div
                    className="h-28 flex flex-col justify-center px-4 relative overflow-hidden select-none border-b border-gray-100 transition-colors"
                    style={{
                      backgroundColor: customBg ? `${customBg}15` : undefined,
                    }}
                  >
                    {(customBg || customText) && (
                      <span className="absolute top-2 right-2 text-[9px] px-1.5 py-0.5 rounded font-semibold bg-black/40 text-white backdrop-blur-xs z-20">
                        Custom Colors
                      </span>
                    )}

                    {key === "1" && (
                      <div
                        className="w-full bg-[#0a0a0a] text-white rounded-lg p-2.5 border border-white/10 shadow-xs flex items-center justify-between h-20"
                        style={{
                          backgroundColor: customBg || undefined,
                          color: customText || undefined,
                          borderColor: customText ? `${customText}25` : undefined,
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <div className="w-4 h-4 rounded-md bg-[var(--theme-primary,#C9A227)] text-[8px] font-black text-[var(--theme-primary-ink,#0B0B0C)] flex items-center justify-center">
                            A
                          </div>
                          <div className="h-2 w-8 rounded-xs" style={{ backgroundColor: customText || "#ffffff" }} />
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="px-2 py-0.5 bg-[var(--theme-primary,#C9A227)] text-[8px] text-[var(--theme-primary-ink,#0B0B0C)] font-bold rounded-md shadow-xs">
                            Home
                          </span>
                          <span
                            className="px-1.5 py-0.5 text-[8px]"
                            style={{ color: customText || "rgb(161 161 170)" }}
                          >
                            Products
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <div
                            className="w-3.5 h-3.5 rounded-full border flex items-center justify-center"
                            style={{ borderColor: customText ? `${customText}40` : "rgba(255,255,255,0.2)" }}
                          />
                          <div className="w-3.5 h-3.5 rounded-full bg-[var(--theme-primary,#C9A227)] text-[var(--theme-primary-ink,#0B0B0C)]" />
                        </div>
                      </div>
                    )}

                    {key === "2" && (
                      <div
                        className="w-full bg-gray-50 rounded-lg p-2.5 border border-gray-200 shadow-xs flex items-center justify-between h-20 text-gray-900"
                        style={{
                          backgroundColor: customBg || undefined,
                          color: customText || undefined,
                          borderColor: customText ? `${customText}25` : undefined,
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <div
                            className="w-4 h-4 rounded-md text-[8px] font-bold flex items-center justify-center"
                            style={{
                              backgroundColor: customText || "#111827",
                              color: customBg || "#ffffff",
                            }}
                          >
                            A
                          </div>
                          <div className="h-2.5 w-10 rounded-xs" style={{ backgroundColor: customText || "#111827" }} />
                        </div>
                        <div className="flex items-center gap-2 text-[8px] uppercase tracking-wider font-semibold">
                          <div className="flex flex-col items-center">
                            <span className="font-bold" style={{ color: customText || undefined }}>
                              Home
                            </span>
                            <span className="w-2.5 h-[2px] bg-[var(--theme-primary,#C9A227)] rounded-full mt-0.5" />
                          </div>
                          <span style={{ color: customText ? `${customText}99` : "rgb(156 163 175)" }}>Shop</span>
                          <span style={{ color: customText ? `${customText}99` : "rgb(156 163 175)" }}>Story</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <div
                            className="w-4 h-4 border rounded-md"
                            style={{ borderColor: customText ? `${customText}40` : "rgb(209 213 219)" }}
                          />
                          <div className="px-2 py-0.5 bg-[var(--theme-primary,#C9A227)] text-[var(--theme-primary-ink,#0B0B0C)] text-[7px] font-bold rounded-md uppercase shadow-xs">
                            Sign In
                          </div>
                        </div>
                      </div>
                    )}

                    {key === "3" && (
                      <div
                        className="w-full bg-gradient-to-r from-indigo-950 via-slate-900 to-gray-950 text-white rounded-lg p-2.5 border border-indigo-500/30 shadow-xs flex items-center justify-between h-20"
                        style={{
                          backgroundColor: customBg || undefined,
                          color: customText || undefined,
                          borderColor: customText ? `${customText}25` : undefined,
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <div className="w-4 h-4 rounded-full bg-indigo-500 text-[8px] font-bold text-white flex items-center justify-center shadow-[0_0_8px_rgba(99,102,241,0.6)]">
                            A
                          </div>
                          <div className="h-2 w-8 rounded-xs" style={{ backgroundColor: customText || "#c7d2fe" }} />
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="px-2 py-0.5 bg-gradient-to-r from-indigo-600 to-indigo-500 text-[8px] text-white font-bold rounded-full shadow-[0_0_8px_rgba(99,102,241,0.4)]">
                            Home
                          </span>
                          <span
                            className="px-1.5 py-0.5 text-[8px]"
                            style={{ color: customText || "#a5b4fc" }}
                          >
                            Explore
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <div
                            className="h-3 w-8 border rounded-full"
                            style={{
                              backgroundColor: customText ? `${customText}15` : "rgba(255,255,255,0.1)",
                              borderColor: customText ? `${customText}30` : "rgba(255,255,255,0.2)",
                            }}
                          />
                          <div className="w-3.5 h-3.5 rounded-full bg-indigo-500/80" />
                        </div>
                      </div>
                    )}

                    {key === "4" && (
                      <div
                        className="w-full bg-white rounded-lg p-2.5 border border-gray-100 shadow-xs flex items-center justify-between h-20 text-gray-900"
                        style={{
                          backgroundColor: customBg || undefined,
                          color: customText || undefined,
                          borderColor: customText ? `${customText}25` : undefined,
                        }}
                      >
                        <div className="flex items-center gap-1.5 text-[7px] uppercase tracking-widest font-medium" style={{ color: customText ? `${customText}99` : "rgb(156 163 175)" }}>
                          <span className="font-bold" style={{ color: customText || "#000000" }}>Home</span>
                          <span>Shop</span>
                        </div>
                        <div className="text-center">
                          <div
                            className="text-[10px] font-black tracking-widest uppercase font-serif"
                            style={{ color: customText || "#111827" }}
                          >
                            AMORE
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: customText ? `${customText}25` : "#f3f4f6" }}
                          />
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: customText || "#000000" }}
                          />
                        </div>
                      </div>
                    )}

                    {key === "5" && (
                      <div
                        className="w-full bg-white text-gray-900 rounded-lg p-2.5 border border-gray-200 shadow-xs flex items-center justify-between h-20"
                        style={{
                          backgroundColor: customBg || undefined,
                          color: customText || undefined,
                          borderColor: customText ? `${customText}25` : undefined,
                        }}
                      >
                        <div className="flex items-center gap-1.5">
                          <div
                            className="w-4 h-4 rounded-xs text-[8px] font-black flex items-center justify-center"
                            style={{
                              backgroundColor: customText || "#000000",
                              color: customBg || "#ffffff",
                            }}
                          >
                            P
                          </div>
                          <div className="flex flex-col">
                            <span
                              className="text-[8px] font-black tracking-wider uppercase leading-none"
                              style={{ color: customText || "#111827" }}
                            >
                              PEARLS
                            </span>
                            <span
                              className="text-[5px] font-medium tracking-widest uppercase leading-none mt-0.5"
                              style={{ color: customText ? `${customText}99` : "rgb(156 163 175)" }}
                            >
                              COUTURE
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 text-[7px] font-semibold tracking-wider uppercase" style={{ color: customText || "#374151" }}>
                          <div className="flex flex-col items-center">
                            <span className="font-bold" style={{ color: customText || "#000000" }}>HOME</span>
                            <span
                              className="w-2.5 h-[1.5px] rounded-full mt-0.5"
                              style={{ backgroundColor: customText || "#000000" }}
                            />
                          </div>
                          <span style={{ color: customText ? `${customText}99` : "rgb(156 163 175)" }}>SHOP</span>
                          <span className="flex items-center gap-0.5" style={{ color: customText ? `${customText}99` : "rgb(156 163 175)" }}>
                            CAT <span className="text-[6px]">▾</span>
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <div
                            className="w-2.5 h-2.5 rounded-full border"
                            style={{ borderColor: customText ? `${customText}50` : "rgb(156 163 175)" }}
                          />
                          <div
                            className="w-2.5 h-2.5 rounded-full border"
                            style={{ borderColor: customText ? `${customText}50` : "rgb(156 163 175)" }}
                          />
                          <div
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: customText || "#000000" }}
                          />
                        </div>
                      </div>
                    )}

                    {key === "6" && (
                      <div
                        className="w-full bg-white rounded-lg p-2.5 border border-black/10 shadow-xs flex items-center justify-between h-20 text-gray-900"
                        style={{
                          backgroundColor: customBg || undefined,
                          color: customText || undefined,
                          borderColor: customText ? `${customText}25` : undefined,
                        }}
                      >
                        <div className="flex items-center gap-1">
                          <div
                            className="w-4 h-4 rounded-xl text-[8px] font-black flex items-center justify-center"
                            style={{
                              backgroundColor: customText || "#000000",
                              color: customBg || "#ffffff",
                            }}
                          >
                            A
                          </div>
                          <div
                            className="h-2.5 w-7 rounded-xs"
                            style={{ backgroundColor: customText || "#000000" }}
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <span
                            className="px-2 py-1 text-[7px] font-black rounded-xl"
                            style={{
                              backgroundColor: customText || "#000000",
                              color: customBg || "#ffffff",
                            }}
                          >
                            HOME
                          </span>
                          <span
                            className="px-1.5 py-1 text-[7px] font-bold rounded-xl"
                            style={{
                              backgroundColor: customText ? `${customText}15` : "#f3f4f6",
                              color: customText || "#374151",
                            }}
                          >
                            SHOP
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <div
                            className="w-4 h-4 rounded-xl"
                            style={{ backgroundColor: customText ? `${customText}15` : "#f3f4f6" }}
                          />
                          <div
                            className="w-4 h-4 rounded-xl"
                            style={{ backgroundColor: customText || "#000000" }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Card Content & Action */}
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <p className="text-xs font-bold text-gray-900">
                          {label.name}
                        </p>
                        <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-indigo-50 font-semibold text-indigo-700 whitespace-nowrap">
                          {label.tag}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mb-3 leading-snug">
                        {label.desc}
                      </p>
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isActive || savingNavbar}
                        onClick={() => handleNavbarTemplateSelect(Number(key))}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 flex items-center justify-center gap-1 cursor-pointer ${
                          isActive
                            ? "bg-indigo-100 text-indigo-700 cursor-default"
                            : "bg-gray-100 text-gray-700 hover:bg-indigo-50 hover:text-indigo-700"
                        }`}
                      >
                        {isActive ? (
                          <>
                            <CheckCircleIcon className="w-3.5 h-3.5 text-indigo-600" />
                            Active
                          </>
                        ) : (
                          "Set Active"
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isEditing
                            ? setEditingNavbarTemplate(null)
                            : openNavbarEdit(key)
                        }
                        className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-white border border-gray-300 text-gray-600 hover:border-indigo-400 hover:text-indigo-600 transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <PencilSquareIcon className="w-3.5 h-3.5" />
                        {isEditing ? "Cancel" : "Edit Colors"}
                      </button>
                    </div>
                  </div>

                  {/* Inline edit form for Header Colors */}
                  {isEditing && (
                    <div className="border-t border-gray-100 p-4 bg-gray-50 space-y-3.5">
                      {(() => {
                        const templateDef = NAVBAR_DEFAULT_COLORS[key] || {
                          bg: "#0a0a0a",
                          text: "#ffffff",
                          bgLabel: "Template default",
                          textLabel: "Template default",
                        };
                        const hasCustomBg = Boolean(navbarForm.bgColor && navbarForm.bgColor.trim());
                        const hasCustomText = Boolean(navbarForm.textColor && navbarForm.textColor.trim());
                        const hasAnyCustomColor = hasCustomBg || hasCustomText;

                        const effectiveBg = navbarForm.bgColor || templateDef.bg;
                        const effectiveText = navbarForm.textColor || templateDef.text;

                        return (
                          <div className="p-3.5 bg-white rounded-xl border border-gray-200 shadow-xs space-y-3.5">
                            {/* Section Header */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5">
                                <SwatchIcon className="w-4 h-4 text-indigo-600" />
                                <span className="text-xs font-bold text-gray-800">
                                  Navbar Color Palette
                                </span>
                              </div>
                              {hasAnyCustomColor && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setNavbarForm((p) => ({
                                      ...p,
                                      bgColor: undefined,
                                      textColor: undefined,
                                    }))
                                  }
                                  className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1 hover:underline cursor-pointer"
                                  title="Reset both background and text colors to the template original designer colors"
                                >
                                  <ArrowPathIcon className="w-3 h-3" />
                                  Reset to Defaults
                                </button>
                              )}
                            </div>

                            <p className="text-[11px] text-gray-500 leading-snug">
                              Customize background and text colors for Template {key}. Leave empty to use the original template theme.
                            </p>

                            {/* Background Color Control Card */}
                            <div className="bg-gray-50/80 border border-gray-200/90 rounded-lg p-2.5 space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-gray-700">
                                    Background Color
                                  </span>
                                  {hasCustomBg ? (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-indigo-50 text-indigo-600 border border-indigo-200">
                                      Custom
                                    </span>
                                  ) : (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-gray-200/70 text-gray-500">
                                      Default
                                    </span>
                                  )}
                                </div>
                                {hasCustomBg && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setNavbarForm((p) => ({ ...p, bgColor: undefined }))
                                    }
                                    className="text-[10px] font-medium text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                                  >
                                    ✕ Clear (Use Default)
                                  </button>
                                )}
                              </div>

                              {/* Input with color swatch */}
                              <div className="flex items-center gap-2 bg-white border border-gray-300 rounded-lg p-1.5 focus-within:ring-2 focus-within:ring-indigo-400 focus-within:border-indigo-400 shadow-2xs">
                                <label className="relative cursor-pointer shrink-0">
                                  <input
                                    type="color"
                                    value={
                                      hasCustomBg && navbarForm.bgColor?.startsWith("#")
                                        ? navbarForm.bgColor
                                        : templateDef.bg.startsWith("#")
                                          ? templateDef.bg
                                          : "#0a0a0a"
                                    }
                                    onChange={(e) =>
                                      setNavbarForm((p) => ({
                                        ...p,
                                        bgColor: e.target.value,
                                      }))
                                    }
                                    className="sr-only"
                                  />
                                  <span
                                    className="w-7 h-7 rounded-md border border-black/20 shadow-xs block transition-transform hover:scale-105"
                                    style={{ backgroundColor: effectiveBg }}
                                    title="Click to pick background color"
                                  />
                                </label>
                                <input
                                  type="text"
                                  value={navbarForm.bgColor ?? ""}
                                  onChange={(e) =>
                                    setNavbarForm((p) => ({
                                      ...p,
                                      bgColor: e.target.value,
                                    }))
                                  }
                                  placeholder={`${templateDef.bg} (Default)`}
                                  className="flex-1 font-mono text-xs text-gray-800 placeholder-gray-400 focus:outline-none bg-transparent"
                                />
                                <label className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 px-2 py-0.5 rounded bg-indigo-50/70 hover:bg-indigo-100/70 cursor-pointer select-none transition-colors">
                                  <input
                                    type="color"
                                    value={
                                      hasCustomBg && navbarForm.bgColor?.startsWith("#")
                                        ? navbarForm.bgColor
                                        : templateDef.bg.startsWith("#")
                                          ? templateDef.bg
                                          : "#0a0a0a"
                                    }
                                    onChange={(e) =>
                                      setNavbarForm((p) => ({
                                        ...p,
                                        bgColor: e.target.value,
                                      }))
                                    }
                                    className="sr-only"
                                  />
                                  Pick
                                </label>
                              </div>

                              {/* Quick Presets */}
                              <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                                <span className="text-[10px] text-gray-400 font-medium shrink-0">Presets:</span>
                                {[
                                  { hex: "#0a0a0a", label: "Dark" },
                                  { hex: "#ffffff", label: "White" },
                                  { hex: "#0f172a", label: "Navy" },
                                  { hex: "#f8fafc", label: "Slate-50" },
                                  { hex: "#4f46e5", label: "Indigo" },
                                ].map((chip) => (
                                  <button
                                    key={chip.hex}
                                    type="button"
                                    onClick={() =>
                                      setNavbarForm((p) => ({ ...p, bgColor: chip.hex }))
                                    }
                                    className={`h-5 px-1.5 rounded border text-[10px] font-medium flex items-center gap-1 transition-all cursor-pointer ${
                                      navbarForm.bgColor?.toLowerCase() === chip.hex.toLowerCase()
                                        ? "border-indigo-600 ring-1 ring-indigo-300 bg-white"
                                        : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                                    }`}
                                    title={`Set background to ${chip.label} (${chip.hex})`}
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                      style={{ backgroundColor: chip.hex }}
                                    />
                                    <span className="text-gray-700">{chip.label}</span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Text / Link Color Control Card */}
                            <div className="bg-gray-50/80 border border-gray-200/90 rounded-lg p-2.5 space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-gray-700">
                                    Text &amp; Icons Color
                                  </span>
                                  {hasCustomText ? (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-indigo-50 text-indigo-600 border border-indigo-200">
                                      Custom
                                    </span>
                                  ) : (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-gray-200/70 text-gray-500">
                                      Default
                                    </span>
                                  )}
                                </div>
                                {hasCustomText && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setNavbarForm((p) => ({ ...p, textColor: undefined }))
                                    }
                                    className="text-[10px] font-medium text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                                  >
                                    ✕ Clear (Use Default)
                                  </button>
                                )}
                              </div>

                              {/* Input with color swatch */}
                              <div className="flex items-center gap-2 bg-white border border-gray-300 rounded-lg p-1.5 focus-within:ring-2 focus-within:ring-indigo-400 focus-within:border-indigo-400 shadow-2xs">
                                <label className="relative cursor-pointer shrink-0">
                                  <input
                                    type="color"
                                    value={
                                      hasCustomText && navbarForm.textColor?.startsWith("#")
                                        ? navbarForm.textColor
                                        : templateDef.text.startsWith("#")
                                          ? templateDef.text
                                          : "#ffffff"
                                    }
                                    onChange={(e) =>
                                      setNavbarForm((p) => ({
                                        ...p,
                                        textColor: e.target.value,
                                      }))
                                    }
                                    className="sr-only"
                                  />
                                  <span
                                    className="w-7 h-7 rounded-md border border-black/20 shadow-xs block transition-transform hover:scale-105"
                                    style={{ backgroundColor: effectiveText }}
                                    title="Click to pick text color"
                                  />
                                </label>
                                <input
                                  type="text"
                                  value={navbarForm.textColor ?? ""}
                                  onChange={(e) =>
                                    setNavbarForm((p) => ({
                                      ...p,
                                      textColor: e.target.value,
                                    }))
                                  }
                                  placeholder={`${templateDef.text} (Default)`}
                                  className="flex-1 font-mono text-xs text-gray-800 placeholder-gray-400 focus:outline-none bg-transparent"
                                />
                                <label className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 px-2 py-0.5 rounded bg-indigo-50/70 hover:bg-indigo-100/70 cursor-pointer select-none transition-colors">
                                  <input
                                    type="color"
                                    value={
                                      hasCustomText && navbarForm.textColor?.startsWith("#")
                                        ? navbarForm.textColor
                                        : templateDef.text.startsWith("#")
                                          ? templateDef.text
                                          : "#ffffff"
                                    }
                                    onChange={(e) =>
                                      setNavbarForm((p) => ({
                                        ...p,
                                        textColor: e.target.value,
                                      }))
                                    }
                                    className="sr-only"
                                  />
                                  Pick
                                </label>
                              </div>

                              {/* Quick Presets */}
                              <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                                <span className="text-[10px] text-gray-400 font-medium shrink-0">Presets:</span>
                                {[
                                  { hex: "#ffffff", label: "White" },
                                  { hex: "#1f2937", label: "Slate-800" },
                                  { hex: "#000000", label: "Black" },
                                  { hex: "#64748b", label: "Slate-500" },
                                  { hex: "#f1f5f9", label: "Off-white" },
                                ].map((chip) => (
                                  <button
                                    key={chip.hex}
                                    type="button"
                                    onClick={() =>
                                      setNavbarForm((p) => ({ ...p, textColor: chip.hex }))
                                    }
                                    className={`h-5 px-1.5 rounded border text-[10px] font-medium flex items-center gap-1 transition-all cursor-pointer ${
                                      navbarForm.textColor?.toLowerCase() === chip.hex.toLowerCase()
                                        ? "border-indigo-600 ring-1 ring-indigo-300 bg-white"
                                        : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                                    }`}
                                    title={`Set text to ${chip.label} (${chip.hex})`}
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                      style={{ backgroundColor: chip.hex }}
                                    />
                                    <span className="text-gray-700">{chip.label}</span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Live mini preview swatch */}
                            <div
                              className="rounded-lg p-3 border text-center transition-all shadow-xs"
                              style={{
                                backgroundColor: effectiveBg,
                                color: effectiveText,
                                borderColor: hasCustomText
                                  ? `${navbarForm.textColor}33`
                                  : "rgba(128,128,128,0.2)",
                              }}
                            >
                              <div className="text-[11px] font-bold tracking-wider uppercase opacity-85">
                                Live Header Preview
                              </div>
                              <div className="flex items-center justify-between mt-2 px-2 py-1.5 rounded bg-black/5 border border-current/10 text-xs">
                                <span className="font-bold tracking-tight">BRAND</span>
                                <div className="flex items-center gap-2 text-[10px] opacity-80">
                                  <span className="font-semibold underline">Home</span>
                                  <span>Shop</span>
                                  <span>Story</span>
                                </div>
                                <div className="flex items-center gap-1.5 opacity-80">
                                  <span className="text-[10px]">🔍</span>
                                  <span className="text-[10px]">🛍️</span>
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => saveNavbarTemplate()}
                              disabled={savingNavbar}
                              className="w-full py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                              {savingNavbar ? "Saving..." : "Save Header Colors"}
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* -¢------¬-¢------¬ PRE-FOOTER BANNERS TAB -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬ */}
      {activeTab === "CATEGORIES" && (
        <CategoriesTabPanel
          draftCategoryShape={draftCategoryShape}
          setDraftCategoryShape={setDraftCategoryShape}
          categoryShape={categoryShape}
          savingCategoryShape={savingCategoryShape}
          handleSaveCategoryShape={handleSaveCategoryShape}
        />
      )}

{activeTab === "PRE_FOOTER" && (
        <div className="space-y-6 animate-fadeIn">
          {/* Header & Main Actions */}
          <div className="bg-white border border-gray-200/80 shadow-sm rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-gray-100">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
                  <h2 className="text-xl font-bold text-gray-900 tracking-tight">Full-Width Pre-Footer Banners</h2>
                </div>
                <p className="text-xs text-gray-500 mt-1 max-w-2xl leading-relaxed">
                  Manage up to 3 full-width banners that alternate with your Category Showcases down the homepage. Images are presented in a sleek widescreen editorial ratio (<strong className="text-gray-700">1920 × 700 px</strong> or <strong className="text-gray-700">1320 × 484 px</strong>, 2.73:1 aspect ratio), matching the referral design.
                </p>
              </div>

              <button
                type="button"
                onClick={savePreFooterConfig}
                disabled={savingPreFooter}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wide bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm hover:shadow-indigo-100"
              >
                {savingPreFooter ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <CheckCircleIcon className="w-4 h-4" />
                    Save Changes
                  </>
                )}
              </button>
            </div>

            {/* Global Controls & Status Pill */}
            <div className="pt-5 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              {/* Section Visibility Toggle */}
              <div className="flex items-center justify-between p-3.5 rounded-xl border border-gray-200 bg-gray-50/50">
                <div>
                  <span className="text-xs font-bold text-gray-800 block">Section Visibility</span>
                  <span className="text-[11px] text-gray-500">
                    {preFooterConfig.enabled ? "Visible on storefront" : "Hidden from storefront"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPreFooterConfig((p) => ({ ...p, enabled: !p.enabled }))}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    preFooterConfig.enabled ? "bg-indigo-600" : "bg-gray-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      preFooterConfig.enabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Status Mode Indicator */}
              <div className="p-3.5 rounded-xl border border-indigo-100 bg-indigo-50/40 text-left">
                <span className="text-xs font-bold text-indigo-950 block">Active Banners Stack</span>
                <span className="text-[11px] text-indigo-700 font-medium leading-tight block mt-0.5">
                  {!preFooterConfig.enabled
                    ? "🚫 Section is Disabled (Hidden from storefront)"
                    : (() => {
                        const count = (preFooterConfig.banners || []).filter(
                          (b) => b && b.isActive !== false && b.image && b.image.trim() !== ""
                        ).length;
                        if (count === 0) return "⚪ 0 active banners (Hidden from storefront)";
                        if (count === 1) return "⭐ 1 full-width banner active (100% natural size)";
                        return `📐 • ${count} full-width banner${count > 1 ? "s" : ""} active (stacked one by one)`;
                      })()}
                </span>
              </div>
            </div>
          </div>

          {/* Recommended Banner Size Box */}
          <div className="p-4 rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/70 via-indigo-50/40 to-white shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left">
            <div className="flex items-start gap-3">
              <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs text-base">
                📐
              </span>
              <div>
                <span className="text-xs font-bold text-indigo-950 block tracking-tight">
                  Recommended Pre-Footer Banner Size &amp; Aspect Ratio:
                </span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-indigo-900">
                  <span>
                    Banner Dimensions: <strong className="font-extrabold text-indigo-950">1920 × 700 px</strong> (or <strong className="font-extrabold text-indigo-950">1320 × 484 px</strong>)
                  </span>
                  <span className="text-indigo-400">&bull;</span>
                  <span>
                    Aspect Ratio: <strong className="font-extrabold text-indigo-950">2.73:1 (~16:6 Widescreen)</strong>
                  </span>
                </div>
                <p className="text-[11px] text-indigo-600/90 mt-1 leading-relaxed">
                  Matches the sleek, cinematic referral editorial proportion (<span className="font-semibold text-indigo-800">1319 × 483 px</span>). Images adapt responsively across all screens with zero distortion.
                </p>
              </div>
            </div>
            <div className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-indigo-200/80 text-indigo-900 text-xs font-bold shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Ratio: 2.73:1 (1319 × 483)
            </div>
          </div>

          {/* 3 Banner Slots */}
          <div className="space-y-4">
            {[0, 1, 2].map((slotIndex) => {
              const slot = preFooterConfig.banners?.[slotIndex];
              const hasImage = Boolean(slot?.image && slot.image.trim() !== "");
              const isUploading = uploadingPreFooterSlot === slotIndex;
              const isActive = slot?.isActive !== false;

              return (
                <div
                  key={slotIndex}
                  className={`bg-white border rounded-2xl shadow-sm transition-all overflow-hidden ${
                    hasImage && isActive
                      ? "border-gray-200"
                      : hasImage && !isActive
                      ? "border-amber-200 bg-amber-50/20"
                      : "border-gray-200/80"
                  }`}
                >
                  {/* Slot Header */}
                  <div className="px-5 py-3.5 bg-gray-50/70 border-b border-gray-100 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-gray-200 text-gray-700 font-bold text-xs flex items-center justify-center">
                        {slotIndex + 1}
                      </span>
                      <span className="text-xs font-bold text-gray-900">
                        Banner Slot {slotIndex + 1}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                        1920 × 700 px (2.73:1)
                      </span>
                      {slotIndex === 0 && (
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                          Primary
                        </span>
                      )}
                      {hasImage && !isActive && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          Paused
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {hasImage && (
                        <button
                          type="button"
                          onClick={() => updatePreFooterSlot(slotIndex, { isActive: !isActive })}
                          className={`text-xs px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                            isActive
                              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                          }`}
                        >
                          {isActive ? "Active" : "Paused"}
                        </button>
                      )}
                      {hasImage && (
                        <button
                          type="button"
                          onClick={() => removePreFooterSlotImage(slotIndex)}
                          title="Remove banner"
                          className="p-1 text-gray-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Slot Body */}
                  <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* Image Area (5 cols) */}
                    <div className="lg:col-span-5">
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 block">
                          Banner Image
                        </label>
                        <span className="text-[10px] font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                          1920 × 700 px (2.73:1)
                        </span>
                      </div>
                      {hasImage ? (
                        <div className="relative group rounded-xl overflow-hidden border border-gray-200 bg-neutral-950 aspect-[2.73/1] max-h-[220px] flex items-center justify-center">
                          <img
                            src={slot.image}
                            alt={slot.title || `Slot ${slotIndex + 1}`}
                            className="w-full h-full object-cover object-center block"
                          />
                          <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                            <label className="cursor-pointer px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-gray-900 hover:bg-gray-100 shadow transition-transform active:scale-95">
                              Replace Image
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={isUploading}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) uploadPreFooterSlotImage(file, slotIndex);
                                  e.target.value = "";
                                }}
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => removePreFooterSlotImage(slotIndex)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700 shadow transition-transform active:scale-95"
                            >
                              Remove
                            </button>
                          </div>
                          {isUploading && (
                            <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center gap-2 text-white text-xs">
                              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                              Uploading...
                            </div>
                          )}
                        </div>
                      ) : (
                        <label
                          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 hover:border-indigo-400 bg-gray-50/50 hover:bg-indigo-50/20 py-8 px-4 transition-all cursor-pointer text-center ${
                            isUploading ? "pointer-events-none opacity-60" : ""
                          }`}
                        >
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={isUploading}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) uploadPreFooterSlotImage(file, slotIndex);
                              e.target.value = "";
                            }}
                          />
                          {isUploading ? (
                            <div className="flex flex-col items-center gap-1.5 text-indigo-600">
                              <span className="w-5 h-5 border-2 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
                              <span className="text-xs font-semibold">Uploading...</span>
                            </div>
                          ) : (
                            <>
                              <PhotoIcon className="w-7 h-7 text-gray-400 mb-1" />
                              <span className="text-xs font-bold text-gray-700">Click to upload banner</span>
                              <span className="text-[11px] font-semibold text-indigo-900 mt-1">
                                Recommended: 1920 × 700 px (or 1320 × 484 px)
                              </span>
                              <span className="text-[10px] text-gray-500 mt-0.5">
                                Aspect Ratio: 2.73:1 (Widescreen) &bull; JPG, PNG, WEBP &bull; Max 1 MB
                              </span>
                            </>
                          )}
                        </label>
                      )}
                    </div>

                    {/* Controls Area (7 cols) */}
                    <div className="lg:col-span-7 space-y-3.5">
                      {/* Link input */}
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                            Banner Click Link <span className="text-gray-400 font-normal lowercase">(optional)</span>
                          </label>
                          {/* Quick suggestion pills */}
                          <div className="flex gap-1 text-[10px]">
                            <button
                              type="button"
                              onClick={() => updatePreFooterSlot(slotIndex, { link: "/products" })}
                              className="px-1.5 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors"
                            >
                              + All Products
                            </button>
                            <button
                              type="button"
                              onClick={() => updatePreFooterSlot(slotIndex, { link: "/about" })}
                              className="px-1.5 py-0.5 rounded bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors"
                            >
                              + About
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={slot?.link || ""}
                          onChange={(e) => updatePreFooterSlot(slotIndex, { link: e.target.value })}
                          placeholder="e.g. /products/handloom-saree or https://..."
                          className="w-full text-xs border border-gray-300 rounded-xl px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-mono"
                        />
                        <p className="text-[10px] text-gray-400 mt-1">
                          If provided, clicking this banner redirects customers here. If blank, banner is display-only.
                        </p>
                      </div>

                      {/* Title / Alt input */}
                      <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1 block">
                          Title / Alt Text <span className="text-gray-400 font-normal lowercase">(optional)</span>
                        </label>
                        <input
                          type="text"
                          value={slot?.title || ""}
                          onChange={(e) => updatePreFooterSlot(slotIndex, { title: e.target.value })}
                          placeholder="e.g. Exclusive Festive Collection 2026"
                          className="w-full text-xs border border-gray-300 rounded-xl px-3 py-2 text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                        />
                        <p className="text-[10px] text-gray-400 mt-1">
                          Accessibility description for screen readers and SEO alt attribute.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Save Bar */}
          <div className="sticky bottom-4 z-10 bg-white/95 backdrop-blur-md border border-gray-200 rounded-2xl p-4 shadow-lg flex items-center justify-between gap-4">
            <p className="text-xs text-gray-500">
              Make sure to save your changes to publish them to your storefront live preview.
            </p>
            <button
              type="button"
              onClick={savePreFooterConfig}
              disabled={savingPreFooter}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wide bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm hover:shadow-indigo-100"
            >
              {savingPreFooter ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <CheckCircleIcon className="w-4 h-4" />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* -¢------¬-¢------¬ FOOTER TAB -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬ */}
      {activeTab === "FOOTER" && (
        <div>
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6">
            <p className="text-sm text-slate-700 font-medium">
              Choose one of 6 footer templates. The active template renders on
              every page. Each template's content (tagline, etc.) can be edited
              independently.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {["1", "2", "3", "4", "5", "6"].map((key) => {
              const label = FOOTER_TEMPLATE_LABELS[key];
              const isActive = String(footerConfig.activeTemplate) === key;
              const isEditing = editingFooterTemplate === key;
              const isLightStrip = key === "2" || key === "4" || key === "6";
              return (
                <div
                  key={key}
                  className={`border-2 rounded-xl overflow-hidden transition-all ${isActive
                    ? "border-indigo-500 shadow-md shadow-indigo-100"
                    : "border-gray-200"
                    }`}
                >
                  {/* Preview strip */}
                  <div
                    className={`h-24 flex items-center justify-center ${
                      footerConfig.templates[key]?.bgColor
                        ? "border-b border-black/10"
                        : key === "1"
                          ? "bg-[#0a0a0a]"
                          : key === "2"
                            ? "bg-gray-50 border-b border-gray-200"
                            : key === "3"
                              ? "bg-gradient-to-br from-indigo-950 via-slate-900 to-gray-950"
                              : key === "4"
                                ? "bg-white border-b border-gray-100"
                                : key === "5"
                                  ? "bg-gradient-to-r from-[var(--theme-primary)] to-[var(--theme-accent)]"
                                  : "bg-gray-50 border-b border-gray-200"
                    }`}
                    style={{
                      backgroundColor: footerConfig.templates[key]?.bgColor || undefined,
                      color: footerConfig.templates[key]?.textColor || undefined,
                    }}
                  >
                    <div className="text-center">
                      <p
                        className={`text-base font-black tracking-tight mb-0.5 ${
                          footerConfig.templates[key]?.textColor
                            ? ""
                            : isLightStrip
                              ? "text-gray-900"
                              : "text-white"
                        }`}
                        style={
                          footerConfig.templates[key]?.textColor
                            ? { color: footerConfig.templates[key]?.textColor }
                            : undefined
                        }
                      >
                        {label.name}
                      </p>
                      <p
                        className={`text-[10px] ${
                          footerConfig.templates[key]?.textColor
                            ? "opacity-60"
                            : isLightStrip
                              ? "text-gray-400"
                              : "text-white/50"
                        }`}
                        style={
                          footerConfig.templates[key]?.textColor
                            ? { color: footerConfig.templates[key]?.textColor }
                            : undefined
                        }
                      >
                        Template {key}
                      </p>
                      {(footerConfig.templates[key]?.bgColor || footerConfig.templates[key]?.textColor) && (
                        <span className="mt-1 inline-block text-[9px] px-1.5 py-0.5 rounded font-semibold bg-black/20 text-current backdrop-blur-xs">
                          Custom Colors
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 bg-white">
                    <p className="text-xs text-gray-500 mb-3 leading-snug">
                      {label.desc}
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleFooterTemplateSelect(Number(key))}
                        className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${isActive
                          ? "bg-indigo-100 text-indigo-700 cursor-default"
                          : "bg-gray-100 text-gray-700 hover:bg-indigo-50 hover:text-indigo-700"
                          }`}
                      >
                        {isActive ? "Active" : "Set Active"}
                      </button>
                      <button
                        onClick={() =>
                          isEditing
                            ? setEditingFooterTemplate(null)
                            : openFooterEdit(key)
                        }
                        className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-white border border-gray-300 text-gray-600 hover:border-indigo-400 hover:text-indigo-600 transition-colors flex items-center justify-center gap-1"
                      >
                        <PencilSquareIcon className="w-3.5 h-3.5" />
                        {isEditing ? "Cancel" : "Edit"}
                      </button>
                    </div>
                  </div>

                  {/* Inline edit form */}
                  {isEditing && (
                    <div className="border-t border-gray-100 p-4 bg-gray-50 space-y-3">
                      {/* Display Company Name Toggle */}
                      <div className="flex items-center justify-between p-3.5 bg-white rounded-xl border border-gray-200 shadow-xs">
                        <div className="pr-4">
                          <label htmlFor="footerShowCompanyName" className="text-xs font-bold text-gray-800 cursor-pointer block">
                            Display Company Name Next to Logo
                          </label>
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            Show text brand name next to your logo. Turn OFF to hide the text if your logo image already contains your brand name.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          id="footerShowCompanyName"
                          checked={footerForm.showCompanyName !== false}
                          onChange={(e) =>
                            setFooterForm((p) => ({
                              ...p,
                              showCompanyName: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500 cursor-pointer shrink-0"
                        />
                      </div>

                      {/* Logo Background Style (White Badge vs Transparent Blend) */}
                      <div className="p-3.5 bg-white rounded-xl border border-gray-200 shadow-xs space-y-2.5">
                        <div>
                          <label className="text-xs font-bold text-gray-800 block">
                            Logo Container &amp; Background
                          </label>
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            Choose whether the logo sits in a white card badge or blends directly into the footer background color.
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          {/* Option 1: White Card Badge */}
                          <button
                            type="button"
                            onClick={() => setFooterForm((p) => ({ ...p, blendLogoWithBg: false }))}
                            className={`p-3 rounded-lg border text-left transition-all flex flex-col gap-2 cursor-pointer ${
                              !footerForm.blendLogoWithBg
                                ? "border-indigo-600 ring-2 ring-indigo-500/20 bg-indigo-50/30"
                                : "border-gray-200 hover:border-gray-300 bg-white"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-gray-800">White Card</span>
                              {!footerForm.blendLogoWithBg && (
                                <span className="w-2 h-2 rounded-full bg-indigo-600 ring-4 ring-indigo-100" />
                              )}
                            </div>
                            {/* Visual Preview */}
                            <div className="h-10 rounded bg-[#0a0a0a] flex items-center justify-center p-1.5">
                              <div className="bg-white rounded-md px-2 py-1 shadow-xs flex items-center gap-1.5">
                                <div className="w-3 h-3 rounded-full bg-indigo-600 shrink-0" />
                                <span className="text-[10px] font-black text-gray-900 tracking-tight">LOGO</span>
                              </div>
                            </div>
                            <p className="text-[10px] text-gray-500 leading-snug">
                              White rounded box. Best for dark logos on dark backgrounds.
                            </p>
                          </button>

                          {/* Option 2: Transparent / Blend */}
                          <button
                            type="button"
                            onClick={() => setFooterForm((p) => ({ ...p, blendLogoWithBg: true }))}
                            className={`p-3 rounded-lg border text-left transition-all flex flex-col gap-2 cursor-pointer ${
                              footerForm.blendLogoWithBg
                                ? "border-indigo-600 ring-2 ring-indigo-500/20 bg-indigo-50/30"
                                : "border-gray-200 hover:border-gray-300 bg-white"
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-gray-800">Blend with Color</span>
                              {footerForm.blendLogoWithBg && (
                                <span className="w-2 h-2 rounded-full bg-indigo-600 ring-4 ring-indigo-100" />
                              )}
                            </div>
                            {/* Visual Preview */}
                            <div className="h-10 rounded bg-[#0a0a0a] flex items-center justify-center p-1.5">
                              <div className="flex items-center gap-1.5 text-white">
                                <div className="w-3 h-3 rounded-full bg-indigo-400 shrink-0" />
                                <span className="text-[10px] font-black text-white tracking-tight">LOGO</span>
                              </div>
                            </div>
                            <p className="text-[10px] text-gray-500 leading-snug">
                              No white box. Transparent logo blends directly into the footer color.
                            </p>
                          </button>
                        </div>
                      </div>

                      {/* Footer Color Customization (Optional) */}
                      {(() => {
                        const templateDef = FOOTER_DEFAULT_COLORS[key] || {
                          bg: "#0a0a0a",
                          text: "#ffffff",
                          bgLabel: "Template default",
                          textLabel: "Template default",
                        };
                        const hasCustomBg = Boolean(footerForm.bgColor && footerForm.bgColor.trim());
                        const hasCustomText = Boolean(footerForm.textColor && footerForm.textColor.trim());
                        const hasAnyCustomColor = hasCustomBg || hasCustomText;

                        const effectiveBg = footerForm.bgColor || templateDef.bg;
                        const effectiveText = footerForm.textColor || templateDef.text;

                        return (
                          <div className="p-3.5 bg-white rounded-xl border border-gray-200 shadow-xs space-y-3.5">
                            {/* Section Header */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5">
                                <SwatchIcon className="w-4 h-4 text-indigo-600" />
                                <span className="text-xs font-bold text-gray-800">
                                  Footer Color Palette
                                </span>
                              </div>
                              {hasAnyCustomColor && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setFooterForm((p) => ({
                                      ...p,
                                      bgColor: undefined,
                                      textColor: undefined,
                                    }))
                                  }
                                  className="text-[11px] font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1 hover:underline cursor-pointer"
                                  title="Reset both background and text colors to the template original designer colors"
                                >
                                  <ArrowPathIcon className="w-3 h-3" />
                                  Reset to Defaults
                                </button>
                              )}
                            </div>

                            <p className="text-[11px] text-gray-500 leading-snug">
                              Customize background and text colors for Template {key}. Leave empty to use the original template theme.
                            </p>

                            {/* Background Color Control Card */}
                            <div className="bg-gray-50/80 border border-gray-200/90 rounded-lg p-2.5 space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-gray-700">
                                    Background Color
                                  </span>
                                  {hasCustomBg ? (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-indigo-50 text-indigo-600 border border-indigo-200">
                                      Custom
                                    </span>
                                  ) : (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-gray-200/70 text-gray-500">
                                      Default
                                    </span>
                                  )}
                                </div>
                                {hasCustomBg && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFooterForm((p) => ({ ...p, bgColor: undefined }))
                                    }
                                    className="text-[10px] font-medium text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                                  >
                                    ✕ Clear (Use Default)
                                  </button>
                                )}
                              </div>

                              {/* Input with color swatch */}
                              <div className="flex items-center gap-2 bg-white border border-gray-300 rounded-lg p-1.5 focus-within:ring-2 focus-within:ring-indigo-400 focus-within:border-indigo-400 shadow-2xs">
                                <label className="relative cursor-pointer shrink-0">
                                  <input
                                    type="color"
                                    value={
                                      hasCustomBg && footerForm.bgColor?.startsWith("#")
                                        ? footerForm.bgColor
                                        : templateDef.bg.startsWith("#")
                                          ? templateDef.bg
                                          : "#0a0a0a"
                                    }
                                    onChange={(e) =>
                                      setFooterForm((p) => ({
                                        ...p,
                                        bgColor: e.target.value,
                                      }))
                                    }
                                    className="sr-only"
                                  />
                                  <span
                                    className="w-7 h-7 rounded-md border border-black/20 shadow-xs block transition-transform hover:scale-105"
                                    style={{ backgroundColor: effectiveBg }}
                                    title="Click to pick background color"
                                  />
                                </label>
                                <input
                                  type="text"
                                  value={footerForm.bgColor ?? ""}
                                  onChange={(e) =>
                                    setFooterForm((p) => ({
                                      ...p,
                                      bgColor: e.target.value,
                                    }))
                                  }
                                  placeholder={`${templateDef.bg} (Default)`}
                                  className="flex-1 font-mono text-xs text-gray-800 placeholder-gray-400 focus:outline-none bg-transparent"
                                />
                                <label className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 px-2 py-0.5 rounded bg-indigo-50/70 hover:bg-indigo-100/70 cursor-pointer select-none transition-colors">
                                  <input
                                    type="color"
                                    value={
                                      hasCustomBg && footerForm.bgColor?.startsWith("#")
                                        ? footerForm.bgColor
                                        : templateDef.bg.startsWith("#")
                                          ? templateDef.bg
                                          : "#0a0a0a"
                                    }
                                    onChange={(e) =>
                                      setFooterForm((p) => ({
                                        ...p,
                                        bgColor: e.target.value,
                                      }))
                                    }
                                    className="sr-only"
                                  />
                                  Pick
                                </label>
                              </div>

                              {/* Quick Presets */}
                              <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                                <span className="text-[10px] text-gray-400 font-medium shrink-0">Presets:</span>
                                {[
                                  { hex: "#0a0a0a", label: "Dark" },
                                  { hex: "#ffffff", label: "White" },
                                  { hex: "#0f172a", label: "Navy" },
                                  { hex: "#f8fafc", label: "Slate-50" },
                                  { hex: "#4f46e5", label: "Indigo" },
                                ].map((chip) => (
                                  <button
                                    key={chip.hex}
                                    type="button"
                                    onClick={() =>
                                      setFooterForm((p) => ({ ...p, bgColor: chip.hex }))
                                    }
                                    className={`h-5 px-1.5 rounded border text-[10px] font-medium flex items-center gap-1 transition-all cursor-pointer ${
                                      footerForm.bgColor?.toLowerCase() === chip.hex.toLowerCase()
                                        ? "border-indigo-600 ring-1 ring-indigo-300 bg-white"
                                        : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                                    }`}
                                    title={`Set background to ${chip.label} (${chip.hex})`}
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                      style={{ backgroundColor: chip.hex }}
                                    />
                                    <span className="text-gray-700">{chip.label}</span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Text / Link Color Control Card */}
                            <div className="bg-gray-50/80 border border-gray-200/90 rounded-lg p-2.5 space-y-2">
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-gray-700">
                                    Text &amp; Links Color
                                  </span>
                                  {hasCustomText ? (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-indigo-50 text-indigo-600 border border-indigo-200">
                                      Custom
                                    </span>
                                  ) : (
                                    <span className="text-[10px] px-1.5 py-0.5 rounded font-medium bg-gray-200/70 text-gray-500">
                                      Default
                                    </span>
                                  )}
                                </div>
                                {hasCustomText && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setFooterForm((p) => ({ ...p, textColor: undefined }))
                                    }
                                    className="text-[10px] font-medium text-rose-600 hover:text-rose-700 hover:underline cursor-pointer"
                                  >
                                    ✕ Clear (Use Default)
                                  </button>
                                )}
                              </div>

                              {/* Input with color swatch */}
                              <div className="flex items-center gap-2 bg-white border border-gray-300 rounded-lg p-1.5 focus-within:ring-2 focus-within:ring-indigo-400 focus-within:border-indigo-400 shadow-2xs">
                                <label className="relative cursor-pointer shrink-0">
                                  <input
                                    type="color"
                                    value={
                                      hasCustomText && footerForm.textColor?.startsWith("#")
                                        ? footerForm.textColor
                                        : templateDef.text.startsWith("#")
                                          ? templateDef.text
                                          : "#ffffff"
                                    }
                                    onChange={(e) =>
                                      setFooterForm((p) => ({
                                        ...p,
                                        textColor: e.target.value,
                                      }))
                                    }
                                    className="sr-only"
                                  />
                                  <span
                                    className="w-7 h-7 rounded-md border border-black/20 shadow-xs block transition-transform hover:scale-105"
                                    style={{ backgroundColor: effectiveText }}
                                    title="Click to pick text color"
                                  />
                                </label>
                                <input
                                  type="text"
                                  value={footerForm.textColor ?? ""}
                                  onChange={(e) =>
                                    setFooterForm((p) => ({
                                      ...p,
                                      textColor: e.target.value,
                                    }))
                                  }
                                  placeholder={`${templateDef.text} (Default)`}
                                  className="flex-1 font-mono text-xs text-gray-800 placeholder-gray-400 focus:outline-none bg-transparent"
                                />
                                <label className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 px-2 py-0.5 rounded bg-indigo-50/70 hover:bg-indigo-100/70 cursor-pointer select-none transition-colors">
                                  <input
                                    type="color"
                                    value={
                                      hasCustomText && footerForm.textColor?.startsWith("#")
                                        ? footerForm.textColor
                                        : templateDef.text.startsWith("#")
                                          ? templateDef.text
                                          : "#ffffff"
                                    }
                                    onChange={(e) =>
                                      setFooterForm((p) => ({
                                        ...p,
                                        textColor: e.target.value,
                                      }))
                                    }
                                    className="sr-only"
                                  />
                                  Pick
                                </label>
                              </div>

                              {/* Quick Presets */}
                              <div className="flex items-center gap-1.5 pt-0.5 flex-wrap">
                                <span className="text-[10px] text-gray-400 font-medium shrink-0">Presets:</span>
                                {[
                                  { hex: "#ffffff", label: "White" },
                                  { hex: "#1f2937", label: "Slate-800" },
                                  { hex: "#000000", label: "Black" },
                                  { hex: "#64748b", label: "Slate-500" },
                                  { hex: "#f1f5f9", label: "Off-white" },
                                ].map((chip) => (
                                  <button
                                    key={chip.hex}
                                    type="button"
                                    onClick={() =>
                                      setFooterForm((p) => ({ ...p, textColor: chip.hex }))
                                    }
                                    className={`h-5 px-1.5 rounded border text-[10px] font-medium flex items-center gap-1 transition-all cursor-pointer ${
                                      footerForm.textColor?.toLowerCase() === chip.hex.toLowerCase()
                                        ? "border-indigo-600 ring-1 ring-indigo-300 bg-white"
                                        : "border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50"
                                    }`}
                                    title={`Set text to ${chip.label} (${chip.hex})`}
                                  >
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                      style={{ backgroundColor: chip.hex }}
                                    />
                                    <span className="text-gray-700">{chip.label}</span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            {/* Live mini preview swatch */}
                            <div
                              className="rounded-lg p-3 border text-center transition-all shadow-xs"
                              style={{
                                backgroundColor: effectiveBg,
                                color: effectiveText,
                                borderColor: hasCustomText
                                  ? `${footerForm.textColor}33`
                                  : "rgba(128,128,128,0.2)",
                              }}
                            >
                              <div className="text-[11px] font-bold tracking-wider uppercase opacity-85">
                                Live Contrast Sample
                              </div>
                              <p className="text-xs font-semibold mt-1">
                                Brand Headline &amp; Tagline Preview
                              </p>
                              <div className="text-[10px] opacity-75 mt-1 flex items-center justify-center gap-2 flex-wrap">
                                <span>Shop</span>
                                <span>•</span>
                                <span>Our Story</span>
                                <span>•</span>
                                <span>Contact Us</span>
                                <span>•</span>
                                <span>© 2026</span>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      <div>
                        <label className="text-xs font-semibold text-gray-600">
                          Tagline / Description
                        </label>
                        <textarea
                          rows={3}
                          className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-none"
                          value={footerForm.tagline}
                          onChange={(e) =>
                            setFooterForm((p) => ({
                              ...p,
                              tagline: e.target.value,
                            }))
                          }
                          placeholder="Short brand description shown in the footer"
                        />
                      </div>

                      {/* Social Media Links section */}
                      <div className="border-t border-gray-200 pt-3 mt-3 space-y-3">
                        <div>
                          <p className="text-xs font-black uppercase text-gray-400 tracking-wider">Social Links</p>
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            Leave any field blank to hide that icon from your footer.
                          </p>
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-gray-600">
                            Instagram Link
                          </label>
                          <input
                            type="url"
                            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                            value={footerForm.instagramLink ?? ""}
                            onChange={(e) =>
                              setFooterForm((p) => ({
                                ...p,
                                instagramLink: e.target.value,
                              }))
                            }
                            placeholder="https://instagram.com/yourbrand (leave empty to hide)"
                          />
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-gray-600">
                            Facebook Link
                          </label>
                          <input
                            type="url"
                            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                            value={footerForm.facebookLink ?? ""}
                            onChange={(e) =>
                              setFooterForm((p) => ({
                                ...p,
                                facebookLink: e.target.value,
                              }))
                            }
                            placeholder="https://facebook.com/yourbrand (leave empty to hide)"
                          />
                        </div>

                        <div>
                          <label className="text-xs font-semibold text-gray-600">
                            Contact Email / Gmail Link
                          </label>
                          <input
                            className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                            value={footerForm.mailLink ?? ""}
                            onChange={(e) =>
                              setFooterForm((p) => ({
                                ...p,
                                mailLink: e.target.value,
                              }))
                            }
                            placeholder="info@yourbrand.com (leave empty to hide)"
                          />
                        </div>
                      </div>

                      {/* Footer link grid — templates 1/2/3/5/6 render this 3-column
                          "Shop / Company / Support" block; Template 4 is deliberately a
                          single centered column with no link grid, so it's skipped here. */}
                      {key !== "4" && (
                        <div className="border-t border-gray-200 pt-3 mt-3 space-y-4">
                          <p className="text-xs font-black uppercase text-gray-400 tracking-wider">Footer Navigation Links</p>
                          {(footerForm.linkColumns ?? DEFAULT_LINK_COLUMNS).map((col, colIdx) => (
                            <div key={colIdx} className="border border-gray-200 rounded-lg p-3 space-y-2 bg-white">
                              <input
                                className="w-full border border-gray-300 rounded-lg px-3 py-1.5 text-xs font-bold uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                value={col.heading}
                                onChange={(e) => updateLinkColumnHeading(colIdx, e.target.value)}
                                placeholder="Column heading"
                              />
                              {col.links.map((link, linkIdx) => (
                                <div key={linkIdx} className="flex gap-2">
                                  <input
                                    className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                    value={link.label}
                                    onChange={(e) => updateLinkItem(colIdx, linkIdx, { label: e.target.value })}
                                    placeholder="Link text"
                                  />
                                  <input
                                    className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                    value={link.url}
                                    onChange={(e) => updateLinkItem(colIdx, linkIdx, { url: e.target.value })}
                                    placeholder="/page or https://…"
                                  />
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}

                      <button
                        onClick={() => saveFooterTemplate()}
                        disabled={savingFooter}
                        className="w-full py-2 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {savingFooter ? "Saving..." : "Save Template"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}


      {/* -¢------¬-¢------¬ THEME TAB -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬ */}
      {activeTab === "THEME" && (
        <ThemeTabPanel
          draftLayoutId={draftLayoutId}
          setDraftLayoutId={setDraftLayoutId}
          draftThemeId={draftThemeId}
          setDraftThemeId={setDraftThemeId}
          themeId={themeId}
          draftButtonBg={draftButtonBg}
          setDraftButtonBg={setDraftButtonBg}
          draftButtonText={draftButtonText}
          setDraftButtonText={setDraftButtonText}
          customButtonBg={customButtonBg}
          customButtonText={customButtonText}
          savingTheme={savingTheme}
          saveTheme={saveTheme}
        />
      )}

      {/* ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ BANNER TABS (DISCOUNT / CAROUSEL / PROMO) ---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬---¢-¢---¬Â-¢---¬ */}
      {(activeTab === "DISCOUNT_PANEL" ||
        activeTab === "CAROUSEL_ITEM" ||
        activeTab === "PROMO_BANNER") && (
          <>
            {/* Section header editor */}
            {(() => {
              const sectionKey: "DISCOUNT" | "CAROUSEL" | "PROMO" =
                activeTab === "DISCOUNT_PANEL"
                  ? "DISCOUNT"
                  : activeTab === "CAROUSEL_ITEM"
                    ? "CAROUSEL"
                    : "PROMO";
              const current =
                sectionKey === "DISCOUNT"
                  ? discountSection
                  : sectionKey === "CAROUSEL"
                    ? carouselSection
                    : promoSection;
              const isEditing = editingSection === sectionKey;
              return (
                <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4 mb-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      {isEditing ? (
                        <div className="space-y-2">
                          <div>
                            <label className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">
                              Section Title
                            </label>
                            <input
                              className="mt-1 w-full border border-indigo-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                              value={sectionForm.title}
                              onChange={(e) =>
                                setSectionForm((p) => ({
                                  ...p,
                                  title: e.target.value,
                                }))
                              }
                            />
                          </div>
                          {sectionKey !== "DISCOUNT" && (
                            <div>
                              <label className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">
                                Subtitle
                              </label>
                              <input
                                className="mt-1 w-full border border-indigo-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                value={sectionForm.subtitle}
                                onChange={(e) =>
                                  setSectionForm((p) => ({
                                    ...p,
                                    subtitle: e.target.value,
                                  }))
                                }
                              />
                            </div>
                          )}
                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => saveHeader()}
                              disabled={savingSection}
                              className="px-4 py-1.5 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
                            >
                              {savingSection ? "Saving..." : "Save"}
                            </button>
                            <button
                              onClick={() => setEditingSection(null)}
                              className="px-4 py-1.5 text-gray-600 rounded-lg text-sm hover:bg-gray-100"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="text-xs font-semibold text-indigo-500 uppercase tracking-wider mb-1">
                            Section Header
                          </p>
                          <p className="text-lg font-bold text-gray-900">
                            {current.title}
                          </p>
                          {sectionKey !== "DISCOUNT" && current.subtitle && (
                            <p className="text-sm text-gray-500">
                              {current.subtitle}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                    {!isEditing && (
                      <button
                        onClick={() => openHeaderEdit(sectionKey)}
                        className="flex items-center gap-1.5 text-sm text-indigo-600 hover:text-indigo-800 font-medium"
                      >
                        <PencilSquareIcon className="w-4 h-4" />
                        Edit Header
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Layout — Discount Panels and Banner Carousel have their own layout choice;
                Curated Carousel (CAROUSEL_ITEM) isn't part of this template library yet. */}
            {activeTab === "DISCOUNT_PANEL" && (
              <div className="mb-6">
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-3">Layout</h3>
                <SectionTemplatePicker
                  labels={DISCOUNT_TEMPLATE_LABELS}
                  activeTemplate={discountTemplate}
                  onSelect={handleDiscountTemplateSelect}
                  disabled={!canBannerEdit}
                />
                <div className="bg-indigo-50/80 border border-indigo-150 rounded-xl p-3 text-xs text-indigo-950 flex items-start gap-2.5">
                  <span className="text-base select-none">📐</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-indigo-950">
                      Recommended Banner Size for {DISCOUNT_TEMPLATE_LABELS[String(discountTemplate)]?.name || "Split Grid"}:
                    </p>
                    <p className="text-indigo-900 text-xs mt-1">
                      • <span className="font-semibold text-indigo-950">Banner Dimensions:</span> <span className="font-bold">{DISCOUNT_TEMPLATE_LABELS[String(discountTemplate)]?.sizeHint}</span> &bull; Ratio: <span className="font-bold">{DISCOUNT_TEMPLATE_LABELS[String(discountTemplate)]?.ratio}</span>
                    </p>
                    <p className="text-indigo-600 text-[11px] mt-1">
                      {DISCOUNT_TEMPLATE_LABELS[String(discountTemplate)]?.desc}
                    </p>
                  </div>
                </div>
              </div>
            )}
            {activeTab === "PROMO_BANNER" && (
              <div className="mb-6">
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-3">Layout</h3>
                <SectionTemplatePicker
                  labels={CAROUSEL_TEMPLATE_LABELS}
                  activeTemplate={carouselTemplate}
                  onSelect={handleCarouselTemplateSelect}
                  disabled={!canBannerEdit}
                />
              </div>
            )}

            {/* Action bar */}
            <div className="flex justify-between items-center mb-4">
              <p className="text-sm text-gray-600">
                {filtered.length} {filtered.length === 1 ? "item" : "items"}
                {filtered.filter((b) => !b.isActive).length > 0 && (
                  <span className="text-gray-400">
                    {" "}
                    ({filtered.filter((b) => !b.isActive).length} hidden)
                  </span>
                )}
              </p>
              <button
                onClick={openCreate}
                className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700"
              >
                <PlusIcon className="w-4 h-4" />
                Add{" "}
                {activeTab === "DISCOUNT_PANEL"
                  ? "Discount Panel"
                  : activeTab === "CAROUSEL_ITEM"
                    ? "Carousel Item"
                    : "Promo Banner"}
              </button>
            </div>

            {/* Grid */}
            {/* Grid */}
            {/* Grid */}
            {loading ? (
              <div className="text-center py-16 text-gray-400">Loading...</div>
            ) : filtered.length === 0 ? (
              <div className="text-center py-16 text-gray-400">
                No items yet. Click "Add" to create one.
              </div>
            ) : activeTab === "CAROUSEL_ITEM" ? (
              /* -¢------¬-¢------¬ NEW VERTICAL PRESENTATION FOR CURATED CAROUSEL -¢------¬-¢------¬ */
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
                {filtered.map((banner) => (
                  <div
                    key={banner.id}
                    className={`relative flex flex-col bg-white rounded-2xl border overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 ${banner.isActive ? "border-gray-200/80" : "border-gray-300 opacity-60"
                      }`}
                  >
                    {/* Tall Portrait Image Block */}
                    <div className="relative aspect-[3/4] w-full bg-slate-100 overflow-hidden group">
                      <img
                        src={banner.image}
                        alt={banner.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />

                      {/* Top Overlay Badges */}
                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
                        <span className="bg-black/70 backdrop-blur-md text-white text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                          <ArrowsUpDownIcon className="w-3 h-3 text-indigo-400" />
                          {banner.sortOrder}
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold uppercase tracking-wider ${banner.isActive ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"
                          }`}>
                          {banner.isActive ? "Active" : "Hidden"}
                        </span>
                      </div>
                    </div>

                    {/* Text Details Area */}
                    <div className="p-4 flex-1 flex flex-col justify-between bg-white min-w-0">
                      <div className="mb-3 min-w-0">
                        <h4 className="font-bold text-gray-950 text-sm tracking-tight truncate" title={banner.title}>
                          {banner.title || "(Graphic banner - no text)"}
                        </h4>
                        {banner.description && (
                          <p className="text-gray-500 text-[11px] leading-relaxed line-clamp-2 mt-0.5 break-words">
                            {banner.description}
                          </p>
                        )}
                        {banner.link && (
                          <p className="text-indigo-600 text-[10px] truncate mt-1 flex items-center gap-1 font-mono min-w-0" title={banner.link}>
                            <span className="text-gray-400 shrink-0">🔗</span>
                            <span className="truncate">{banner.link}</span>
                          </p>
                        )}
                      </div>

                      {/* Compact Operations Bar */}
                      <div className="flex items-center gap-1.5 pt-3 border-t border-gray-100 min-w-0 w-full">
                        <button
                          type="button"
                          onClick={() => handleToggle(banner)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold text-gray-600 hover:text-gray-900 bg-gray-50 hover:bg-gray-100 rounded-lg transition-colors shrink-0 cursor-pointer"
                        >
                          {banner.isActive ? "Hide" : "Show"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(banner)}
                          className="flex-1 py-1.5 text-[11px] font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors flex items-center justify-center gap-1 min-w-0 cursor-pointer"
                        >
                          <PencilSquareIcon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(banner)}
                          disabled={deletingId === banner.id}
                          className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors shrink-0 cursor-pointer"
                          title="Delete banner"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              /* -¢------¬-¢------¬ RESTORED PREMIUM WIDE LAYOUT FOR DISCOUNT PANELS & CAROUSEL BANNERS -¢------¬-¢------¬ */
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {filtered.map((banner) => (
                  <div
                    key={banner.id}
                    className={`relative flex flex-col sm:flex-row bg-white rounded-2xl border overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 min-w-0 ${banner.isActive
                      ? "border-gray-200/80"
                      : "border-gray-300 bg-gray-50/40 opacity-70"
                      }`}
                  >
                    {/* Aspect Filled Image Block */}
                    <div className="relative w-full sm:w-2/5 min-h-[175px] sm:min-h-full bg-slate-100 flex-shrink-0">
                      <img
                        src={banner.image}
                        alt={banner.title}
                        className="w-full h-full object-cover absolute inset-0"
                      />
                      <span className="absolute top-3 left-3 bg-black/70 backdrop-blur-md text-white text-[11px] font-semibold px-2.5 py-1 rounded-lg flex items-center gap-1.5 shadow-sm">
                        <ArrowsUpDownIcon className="w-3.5 h-3.5 text-indigo-400" />
                        {banner.sortOrder}
                      </span>
                    </div>

                    {/* Operational Controls & Info Canvas */}
                    <div className="flex-1 flex flex-col justify-between p-4 sm:p-4.5 min-w-0">
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span
                            className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider inline-flex items-center gap-1 ${banner.isActive
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-rose-50 text-rose-600 border border-rose-200"
                              }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${banner.isActive ? "bg-emerald-500" : "bg-rose-400"}`} />
                            {banner.isActive ? "Active" : "Hidden"}
                          </span>
                        </div>

                        <h4 className="font-bold text-gray-950 text-base tracking-tight truncate mb-1" title={banner.title}>
                          {banner.title || "(Graphic banner - no text)"}
                        </h4>

                        {banner.discount && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tracking-wide bg-indigo-50 text-indigo-700 border border-indigo-100/80 mb-2">
                            {formatDiscountBadge(banner.discount)}
                          </span>
                        )}

                        {banner.description && (
                          <p className="text-gray-500 text-xs leading-relaxed line-clamp-3 break-words">
                            {banner.description}
                          </p>
                        )}
                        {banner.link && (
                          <div className="flex items-center gap-1.5 text-xs text-indigo-600 mt-2 font-mono min-w-0" title={banner.link}>
                            <span className="shrink-0 text-gray-400">🔗</span>
                            <span className="truncate">{banner.link}</span>
                          </div>
                        )}
                      </div>

                      {/* Integrated Action Bar Baseline */}
                      <div className="flex items-center gap-2 pt-3 mt-3 border-t border-gray-100/70 w-full min-w-0">
                        <button
                          type="button"
                          onClick={() => handleToggle(banner)}
                          className="px-3 py-2 text-xs font-semibold text-gray-600 hover:text-gray-900 bg-gray-50 hover:bg-gray-100 rounded-xl transition-colors shrink-0 cursor-pointer"
                        >
                          {banner.isActive ? "Hide" : "Show"}
                        </button>

                        <button
                          type="button"
                          onClick={() => openEdit(banner)}
                          className="flex-1 py-2 text-xs font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-all flex items-center justify-center gap-1 min-w-0 cursor-pointer"
                        >
                          <PencilSquareIcon className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(banner)}
                          disabled={deletingId === banner.id}
                          className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition-all disabled:opacity-40 shrink-0 cursor-pointer"
                          title="Delete banner"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

      {/* -¢------¬-¢------¬ FEATURED TAB -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬ */}
    
    

    {activeTab === "FEATURED" && (
      <div className="space-y-6 w-full max-w-full overflow-hidden animate-fadeIn">
        {/* Featured Section 1 Layout (Curated / Handpicked Products) */}
        <div className="bg-white border border-gray-200/90 rounded-2xl p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white font-bold text-xs flex items-center justify-center">
                1
              </span>
              <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                Featured Section 1 Layout (Curated / Handpicked Products)
              </h3>
            </div>
            <span className="text-xs text-gray-500">
              Active: <strong className="text-indigo-600 font-semibold">{FEATURED_TEMPLATE_LABELS[String(featuredTemplate)]?.name || "Horizontal Scroll"}</strong>
            </span>
          </div>
          <SectionTemplatePicker
            labels={FEATURED_TEMPLATE_LABELS}
            activeTemplate={featuredTemplate}
            onSelect={handleFeaturedTemplateSelect}
            disabled={!canBannerEdit}
          />
        </div>

        {/* Section Header Card */}
        <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-4">
          <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
            <div className="flex-1 w-full">
              {editingSection === "FEATURED" ? (
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">
                      Section Title
                    </label>
                    <input
                      className="mt-1 w-full border border-indigo-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white"
                      value={sectionForm.title}
                      onChange={(e) =>
                        setSectionForm((p) => ({
                          ...p,
                          title: e.target.value,
                        }))
                      }
                      placeholder="e.g. Featured Collections"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-indigo-700 uppercase tracking-wide">
                      Subtitle
                    </label>
                    <input
                      className="mt-1 w-full border border-indigo-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white"
                      value={sectionForm.subtitle}
                      onChange={(e) =>
                        setSectionForm((p) => ({
                          ...p,
                          subtitle: e.target.value,
                        }))
                      }
                      placeholder="Optional subtitle for homepage"
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => saveHeader()}
                      disabled={savingSection}
                      className="px-4 py-1.5 bg-indigo-600 text-white rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {savingSection ? "Saving..." : "Save Header"}
                    </button>
                    <button
                      onClick={() => setEditingSection(null)}
                      className="px-4 py-1.5 text-gray-600 rounded-lg text-sm hover:bg-gray-100"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-xs font-semibold text-indigo-500 uppercase tracking-wider mb-1">
                    Section Header
                  </p>
                  <p className="text-base sm:text-lg font-bold text-gray-900 break-words">
                    {featuredSection.title || "Featured Collections"}
                  </p>
                  {featuredSection.subtitle && (
                    <p className="text-xs sm:text-sm text-gray-500 break-words">
                      {featuredSection.subtitle}
                    </p>
                  )}
                </>
              )}
            </div>
            {editingSection !== "FEATURED" && (
              <button
                onClick={() => openHeaderEdit("FEATURED")}
                className="flex items-center gap-1.5 text-sm text-indigo-600 hover:text-indigo-800 font-medium pt-1 sm:pt-0"
              >
                <PencilSquareIcon className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                <span className="whitespace-nowrap">Edit Header</span>
              </button>
            )}
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-white border border-gray-200/80 rounded-2xl p-4 shadow-sm space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            
            {/* Search Input */}
            <form onSubmit={handleFeaturedSearch} className="flex-1 flex gap-2">
              <div className="relative flex-1">
                <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={featuredSearch}
                  onChange={(e) => setFeaturedSearch(e.target.value)}
                  placeholder="Search products by title or code..."
                  className="w-full pl-10 pr-9 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                />
                {featuredSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setFeaturedSearch("");
                      setFeaturedPage(1);
                      fetchFeaturedProducts("", 1);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs uppercase tracking-wider transition-all shadow-sm whitespace-nowrap"
              >
                Search
              </button>
            </form>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setFeaturedFilter("ALL")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  featuredFilter === "ALL"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                All Products ({featuredProducts.length})
              </button>
              <button
                type="button"
                onClick={() => setFeaturedFilter("FEATURED_ONLY")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                  featuredFilter === "FEATURED_ONLY"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <StarSolidIcon className="w-3.5 h-3.5 text-amber-500" />
                Featured ({featuredProducts.filter((p) => p.isFeatured).length})
              </button>
              <button
                type="button"
                onClick={() => setFeaturedFilter("UNFEATURED_ONLY")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  featuredFilter === "UNFEATURED_ONLY"
                    ? "bg-white text-slate-800 shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                Disabled ({featuredProducts.filter((p) => !p.isFeatured).length})
              </button>
            </div>
          </div>
        </div>

        {/* Products Table Card */}
        {featuredLoading ? (
          <div className="bg-white border border-gray-200/80 rounded-2xl py-20 text-center shadow-sm">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 mb-3 animate-spin">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            </div>
            <p className="text-sm font-semibold text-gray-700">Loading catalog items...</p>
          </div>
        ) : featuredProducts.length === 0 ? (
          <div className="bg-white border border-gray-200/80 rounded-2xl py-16 text-center shadow-sm">
            <PhotoIcon className="w-12 h-12 text-gray-300 mx-auto mb-2" />
            <p className="text-base font-bold text-gray-800">No products found</p>
            <p className="text-xs text-gray-400 mt-1">Try adjusting your search query or clear the filter.</p>
          </div>
        ) : (
          <div className="bg-white border border-gray-200/80 rounded-2xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-5">Product Details</th>
                    <th className="py-3.5 px-4">Category</th>
                    <th className="py-3.5 px-4 text-right">Price</th>
                    <th className="py-3.5 px-6 text-center">Featured Status</th>
                    <th className="py-3.5 px-6 text-center">Display Order</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {(() => {
                    const activeFeaturedList = featuredProducts.filter((p) => p.isFeatured);

                    return featuredProducts
                      .filter((p) => {
                        if (featuredFilter === "FEATURED_ONLY") return p.isFeatured;
                        if (featuredFilter === "UNFEATURED_ONLY") return !p.isFeatured;
                        return true;
                      })
                      .map((product) => {
                        const isToggling = togglingId === product.id;
                        const isSavingOrder = orderSavingId === product.id;
                        const isEditingThisOrder = orderEditId === product.id;
                        const featuredRankIndex = product.isFeatured
                          ? activeFeaturedList.findIndex((p) => p.id === product.id)
                          : -1;
                        const displayRank = featuredRankIndex >= 0 ? featuredRankIndex + 1 : 0;

                        return (
                          <tr
                            key={product.id}
                            className={`hover:bg-slate-50/70 transition-colors ${
                              product.isFeatured ? "bg-amber-50/20" : ""
                            }`}
                          >
                            {/* Product details */}
                            <td className="py-3.5 px-5">
                              <div className="flex items-center gap-3.5">
                                {product.image ? (
                                  <img
                                    src={product.image}
                                    alt={product.name}
                                    className="w-11 h-11 rounded-xl object-cover border border-gray-200 shadow-sm shrink-0"
                                  />
                                ) : (
                                  <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                                    <PhotoIcon className="w-5 h-5 text-gray-300" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <p className="font-bold text-gray-900 truncate max-w-[220px]" title={product.name}>
                                    {product.name}
                                  </p>
                                  {product.code && (
                                    <span className="inline-block text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded mt-0.5">
                                      {product.code}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </td>

                            {/* Category */}
                            <td className="py-3.5 px-4">
                              {product.category?.name ? (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200/80">
                                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                                  {product.category.name}
                                </span>
                              ) : (
                                <span className="text-slate-400 text-xs italic">Uncategorized</span>
                              )}
                            </td>

                            {/* Price */}
                            <td className="py-3.5 px-4 text-right font-black text-gray-900 whitespace-nowrap">
                              ₹{product.price.toLocaleString("en-IN")}
                            </td>

                            {/* Featured Status Toggle Switch */}
                            <td className="py-3.5 px-6">
                              <div className="flex items-center justify-center gap-2.5">
                                {/* Clean Toggle Switch */}
                                <button
                                  type="button"
                                  disabled={isToggling}
                                  onClick={() => handleToggleFeatured(product)}
                                  title={product.isFeatured ? "Click to Disable" : "Click to Enable"}
                                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-emerald-500/20 disabled:opacity-50 ${
                                    product.isFeatured
                                      ? "bg-emerald-500 hover:bg-emerald-600"
                                      : "bg-slate-300 hover:bg-slate-400"
                                  }`}
                                >
                                  <span className="sr-only">Toggle Featured</span>
                                  <span
                                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out flex items-center justify-center ${
                                      product.isFeatured ? "translate-x-5" : "translate-x-0"
                                    }`}
                                  >
                                    {isToggling && (
                                      <svg className="w-3 h-3 animate-spin text-emerald-600" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                                      </svg>
                                    )}
                                  </span>
                                </button>

                                {/* Status Badge Pill */}
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                    product.isFeatured
                                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                      : "bg-slate-100 text-slate-500 border border-slate-200"
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      product.isFeatured ? "bg-emerald-500 animate-pulse" : "bg-slate-400"
                                    }`}
                                  />
                                  {product.isFeatured ? "Enabled" : "Disabled"}
                                </span>
                              </div>
                            </td>

                            {/* Display Order Position */}
                            <td className="py-3.5 px-6 text-center">
                              {product.isFeatured ? (
                                <div className="inline-flex items-center justify-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-1 shadow-sm">
                                  {/* Sequence Badge */}
                                  <span className="px-2 py-1 bg-indigo-600 text-white rounded-lg text-xs font-black min-w-[28px] text-center shadow-xs">
                                    #{displayRank}
                                  </span>

                                  {/* Move Up (-) Button */}
                                  <button
                                    type="button"
                                    disabled={isSavingOrder || featuredRankIndex <= 0}
                                    onClick={() => handleSwapFeaturedOrder(product, "UP")}
                                    title="Move Up (Show Earlier)"
                                    className="w-7 h-7 rounded-lg bg-white border border-gray-200 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-600 flex items-center justify-center text-gray-600 font-bold transition-all disabled:opacity-30 disabled:hover:bg-white"
                                  >
                                    -
                                  </button>

                                  {/* Move Down (+) Button */}
                                  <button
                                    type="button"
                                    disabled={isSavingOrder || featuredRankIndex >= activeFeaturedList.length - 1}
                                    onClick={() => handleSwapFeaturedOrder(product, "DOWN")}
                                    title="Move Down (Show Later)"
                                    className="w-7 h-7 rounded-lg bg-white border border-gray-200 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-600 flex items-center justify-center text-gray-600 font-bold transition-all disabled:opacity-30 disabled:hover:bg-white"
                                  >
                                    +
                                  </button>

                                  {/* Direct Edit Button or Direct Input Form */}
                                  {isEditingThisOrder ? (
                                    <div className="flex items-center gap-1 pl-1">
                                      <input
                                        type="number"
                                        min="1"
                                        className="w-14 bg-white border border-indigo-400 rounded-lg px-1.5 py-1 text-xs text-center font-bold text-indigo-900 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                                        value={orderInput}
                                        onChange={(e) => setOrderInput(e.target.value)}
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter") {
                                            handleSaveOrder(product);
                                          }
                                        }}
                                        autoFocus
                                      />
                                      <button
                                        type="button"
                                        disabled={isSavingOrder}
                                        onClick={() => handleSaveOrder(product)}
                                        className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition-all"
                                      >
                                        {isSavingOrder ? "..." : "Save"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setOrderEditId(null)}
                                        className="px-1 text-gray-400 hover:text-gray-600 text-xs font-bold"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOrderEditId(product.id);
                                        setOrderInput(String(displayRank));
                                      }}
                                      title="Set specific order position number"
                                      className="px-2 py-1 text-xs text-indigo-600 hover:text-indigo-800 font-bold hover:bg-indigo-50 rounded-lg transition-all ml-0.5"
                                    >
                                      Edit
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1">
                                  <span className="text-xs text-slate-400 italic">Enable to order</span>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Pagination */}
        {featuredTotalPages > 1 && (
          <div className="flex justify-between items-center bg-white border border-gray-200/80 rounded-2xl px-5 py-3 shadow-sm">
            <span className="text-xs font-medium text-gray-500">
              Showing page <span className="font-bold text-gray-900">{featuredPage}</span> of{" "}
              <span className="font-bold text-gray-900">{featuredTotalPages}</span>
            </span>
            <div className="flex gap-2">
              <button
                disabled={featuredPage <= 1}
                onClick={() => {
                  const p = featuredPage - 1;
                  setFeaturedPage(p);
                  fetchFeaturedProducts(featuredSearch, p);
                }}
                className="px-4 py-2 text-xs font-bold text-gray-700 bg-slate-50 border border-gray-200 rounded-xl hover:bg-slate-100 disabled:opacity-40 transition-all"
              >
                ← Previous
              </button>
              <button
                disabled={featuredPage >= featuredTotalPages}
                onClick={() => {
                  const p = featuredPage + 1;
                  setFeaturedPage(p);
                  fetchFeaturedProducts(featuredSearch, p);
                }}
                className="px-4 py-2 text-xs font-bold text-gray-700 bg-slate-50 border border-gray-200 rounded-xl hover:bg-slate-100 disabled:opacity-40 transition-all"
              >
                Next →
              </button>
            </div>
          </div>
        )}

        {/* -¢------¬-¢------¬ ADDITIONAL FEATURED SECTIONS (CATEGORY SHOWCASES) -¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬-¢------¬ */}
        <div className="pt-6 border-t-2 border-dashed border-gray-200 space-y-6">
          {/* Header Card with Explanatory alternating workflow */}
          <div className="bg-gradient-to-r from-indigo-50/70 via-purple-50/40 to-white border border-indigo-100/90 rounded-2xl p-5 sm:p-6 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-indigo-100 text-indigo-700 border border-indigo-200">
                  <SparklesIcon className="w-3.5 h-3.5" />
                  Homepage Interleaved Showcase
                </div>
                <h3 className="text-lg font-bold text-gray-900 tracking-tight">
                  Additional Featured Sections (Category Showcases 2 – 3)
                </h3>
                <p className="text-xs text-gray-600 leading-relaxed">
                  Configure up to 2 category showcases that alternate with your Pre-Footer Banners across the homepage. Products from each category are automatically fetched and presented with a dedicated <span className="font-semibold text-gray-800">"View All [Category] →"</span> button.
                </p>
              </div>

              <button
                type="button"
                onClick={saveFeaturedCategoriesConfig}
                disabled={savingFeaturedCategories}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wide bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm hover:shadow-indigo-100"
              >
                {savingFeaturedCategories ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <CheckCircleIcon className="w-4 h-4" />
                    Save Category Showcases
                  </>
                )}
              </button>
            </div>

            {/* Alternating Workflow Flow Diagram Pill */}
            <div className="mt-4 pt-4 border-t border-indigo-100/80">
              <div className="text-[11px] font-bold text-indigo-900 mb-2 flex items-center gap-1.5">
                <span>🔄 Alternating Showcase Layout:</span>
                <span className="text-[10px] font-normal text-indigo-700">
                  (Banners &amp; Sections alternate down the homepage; each section can have its own independent layout)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-gray-700">
                <span className="px-2 py-1 bg-white rounded-md border border-indigo-200 shadow-2xs">Banner 1</span>
                <span className="text-indigo-400">→</span>
                <span className="px-2 py-1 bg-amber-50 rounded-md border border-amber-200 text-amber-900 shadow-2xs">
                  Section 1: {FEATURED_TEMPLATE_LABELS[String(featuredTemplate)]?.name || "Scroll"}
                </span>
                <span className="text-indigo-400">→</span>
                <span className="px-2 py-1 bg-white rounded-md border border-indigo-200 shadow-2xs">Banner 2</span>
                <span className="text-indigo-400">→</span>
                <span className="px-2 py-1 bg-purple-50 rounded-md border border-purple-200 text-purple-900 shadow-2xs">
                  Section 2: {FEATURED_TEMPLATE_LABELS[String(featuredCatConfig.slots?.[0]?.template || 1)]?.name || "Scroll"}
                </span>
                <span className="text-indigo-400">→</span>
                <span className="px-2 py-1 bg-white rounded-md border border-indigo-200 shadow-2xs">Banner 3</span>
                <span className="text-indigo-400">→</span>
                <span className="px-2 py-1 bg-purple-50 rounded-md border border-purple-200 text-purple-900 shadow-2xs">
                  Section 3: {FEATURED_TEMPLATE_LABELS[String(featuredCatConfig.slots?.[1]?.template || 1)]?.name || "Scroll"}
                </span>
              </div>
            </div>
          </div>

          {/* 2 Category Slots */}
          <div className="grid grid-cols-1 gap-5">
            {[0, 1].map((slotIdx) => {
              const slot = (featuredCatConfig.slots || DEFAULT_FEATURED_CATEGORIES_CONFIG.slots)[slotIdx] || {
                id: `slot-${slotIdx + 1}`,
                categoryId: "",
                customTitle: "",
                customSubtitle: "",
                limit: 8,
                isActive: true,
                template: 1,
              };

              const isActive = slot.isActive !== false;
              const hasCategory = Boolean(slot.categoryId && slot.categoryId.trim() !== "");
              const selectedCat = allCategoriesList.find((c) => c.id === slot.categoryId);
              const selectedCatName = selectedCat?.name.replace(/^—\s*/, "") || "";

              return (
                <div
                  key={slotIdx}
                  className={`bg-white border rounded-2xl shadow-sm transition-all ${
                    hasCategory && isActive
                      ? "border-gray-200"
                      : hasCategory && !isActive
                      ? "border-amber-200 bg-amber-50/15"
                      : "border-gray-200/80"
                  }`}
                >
                  {/* Card Header */}
                  <div className="px-5 py-3.5 bg-gray-50/80 border-b border-gray-100 flex items-center justify-between gap-3 rounded-t-2xl">
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-lg bg-indigo-600 text-white font-bold text-xs flex items-center justify-center shadow-2xs">
                        {slotIdx + 2}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-gray-900">
                            Featured Section {slotIdx + 2}
                          </span>
                          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                            Slot {slotIdx + 1}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500">
                          {selectedCatName ? `Category: ${selectedCatName}` : "No category selected"}
                        </p>
                      </div>
                    </div>

                    {/* Enable Toggle Switch */}
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-gray-500 hidden sm:inline">
                        {isActive ? "Enabled" : "Disabled"}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateFeaturedCategorySlot(slotIdx, { isActive: !isActive })}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                          isActive ? "bg-indigo-600" : "bg-gray-300"
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                            isActive ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Card Inputs */}
                  <div className="p-5 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Target Category Select */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                          Target Category <span className="text-indigo-600 font-semibold">*</span>
                        </label>
                        <CustomDropdownSelect
                          value={slot.categoryId || ""}
                          onChange={(val) => updateFeaturedCategorySlot(slotIdx, { categoryId: String(val) })}
                          options={[
                            { value: "", label: "-- Select a Category --" },
                            ...allCategoriesList.map((cat) => ({
                              value: cat.id,
                              label: cat.name,
                            })),
                          ]}
                          placeholder="-- Select a Category --"
                          searchable={allCategoriesList.length > 5}
                        />
                        <p className="text-[11px] text-gray-500 mt-1">
                          Products from this category will automatically be fetched.
                        </p>
                      </div>

                      {/* Display Limit Select */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                          Max Products to Display
                        </label>
                        <CustomDropdownSelect
                          value={slot.limit || 8}
                          onChange={(val) => updateFeaturedCategorySlot(slotIdx, { limit: Number(val) })}
                          options={[
                            { value: 4, label: "4 Products" },
                            { value: 8, label: "8 Products", badge: "Default" },
                            { value: 12, label: "12 Products" },
                            { value: 16, label: "16 Products" },
                          ]}
                        />
                        <p className="text-[11px] text-gray-500 mt-1">
                          How many products to show in this section before "View All".
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Custom Title Input */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                          Custom Section Title <span className="text-gray-400 font-normal">(Optional)</span>
                        </label>
                        <input
                          type="text"
                          value={slot.customTitle || ""}
                          onChange={(e) => updateFeaturedCategorySlot(slotIdx, { customTitle: e.target.value })}
                          placeholder={selectedCatName ? `Default: ${selectedCatName}` : "e.g. Best in Sarees"}
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs sm:text-sm font-medium text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                        />
                      </div>

                      {/* Custom Subtitle Input */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide mb-1.5">
                          Subtitle <span className="text-gray-400 font-normal">(Optional)</span>
                        </label>
                        <input
                          type="text"
                          value={slot.customSubtitle || ""}
                          onChange={(e) => updateFeaturedCategorySlot(slotIdx, { customSubtitle: e.target.value })}
                          placeholder="e.g. Handcrafted styles curated especially for you"
                          className="w-full px-3.5 py-2.5 bg-slate-50 border border-gray-200 rounded-xl text-xs sm:text-sm font-medium text-gray-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                        />
                      </div>
                    </div>

                    {/* Section Layout Selection */}
                    <div className="pt-2 border-t border-gray-100">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2">
                        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wide">
                          Featured Section {slotIdx + 2} Layout
                        </label>
                        <span className="text-xs text-gray-500">
                          Active: <strong className="text-indigo-600 font-semibold">{FEATURED_TEMPLATE_LABELS[String(slot.template || 1)]?.name || "Horizontal Scroll"}</strong>
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {Object.entries(FEATURED_TEMPLATE_LABELS).map(([key, label]) => {
                          const isSelected = String(slot.template || 1) === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => handleSlotTemplateSelect(slotIdx, Number(key))}
                              className={`text-left border-2 rounded-xl p-3.5 transition-all flex flex-col justify-between cursor-pointer ${
                                isSelected
                                  ? "border-indigo-600 bg-indigo-50/80 shadow-xs ring-1 ring-indigo-500/20"
                                  : "border-gray-200 bg-slate-50/60 hover:border-indigo-200 hover:bg-white"
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between mb-1">
                                  <span className="text-xs font-bold text-gray-900">{label.name}</span>
                                  {isSelected && (
                                    <span className="text-[9px] font-bold uppercase tracking-wider text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded-full">
                                      Active
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-gray-500 line-clamp-2 leading-snug">{label.desc}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Status Pill Indicator */}
                    <div className="pt-2">
                      {!isActive ? (
                        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-gray-50 border border-gray-200 text-[11px] text-gray-500 font-medium">
                          <span>⚪</span>
                          <span>Slot is disabled and will be omitted from the homepage.</span>
                        </div>
                      ) : !hasCategory ? (
                        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-medium">
                          <span>⚠️</span>
                          <span>No category selected. This slot is currently idle and will be skipped on the storefront.</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-800 font-medium">
                          <span>✅</span>
                          <span>
                            Active: Will showcase up to <strong className="font-bold">{slot.limit || 8}</strong> products from{" "}
                            <strong className="font-bold text-emerald-900">"{selectedCatName}"</strong> with a dedicated{" "}
                            <strong className="font-bold">"View All {selectedCatName} →"</strong> button.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Save Action Bar */}
          <div className="flex items-center justify-end pt-3">
            <button
              type="button"
              onClick={saveFeaturedCategoriesConfig}
              disabled={savingFeaturedCategories}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wide bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-sm hover:shadow-indigo-100"
            >
              {savingFeaturedCategories ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Saving Category Showcases...
                </>
              ) : (
                <>
                  <CheckCircleIcon className="w-4 h-4" />
                  Save Category Showcases
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    )}

              </div>
            </div>
          </div>
        </div>
      )}

      <BannerModals
        showModal={showModal}
        setShowModal={setShowModal}
        editBanner={editBanner}
        form={form}
        setForm={setForm}
        imagePreview={imagePreview}
        fileInputRef={fileInputRef}
        handleImageChange={handleImageChange}
        handleSubmit={handleSubmit}
        saving={saving}
        discountTemplate={discountTemplate}
        carouselTemplate={carouselTemplate}
        bannerToDelete={bannerToDelete}
        setBannerToDelete={setBannerToDelete}
        deletingId={deletingId}
        handleConfirmDelete={handleConfirmDelete}
      />
    </div>
  );
}
