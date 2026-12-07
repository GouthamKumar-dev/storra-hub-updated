import React, { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, DialogPanel, DialogTitle, Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import toast from "react-hot-toast";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  CircleHelp,
  Download,
  Eye,
  FileText,
  Globe,
  History,
  House,
  Image as ImageIcon,
  LayoutGrid,
  Layers,
  Lock,
  Megaphone,
  Monitor,
  MoreHorizontal,
  MousePointer2,
  Palette,
  PanelRight,
  PanelBottom,
  PanelLeft,
  PanelTop,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  ShoppingBag,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
  UploadCloud,
} from "lucide-react";
import api from "../utils/api";
import { useStaffPermissions } from "../context/StaffPermissionContext";
import {
  createStudioBlock,
  createStudioElement,
  getDefaultStudioBlocks,
  getSafeInkForBg,
  hasLowContrast,
  STUDIO_COLOR_SWATCHES,
  STUDIO_FONT_OPTIONS,
  StudioButtonStyle,
  StudioCardStyle,
  StudioColumnSplit,
  StudioElement,
  StudioElementType,
  type CustomBannerContent,
} from "../types/homepageStudio";
import {
  createDefaultUiUxDocument,
  getHomeBannerEdit,
  orderHomeSections,
  UI_UX_PAGES,
  UiUxGlobalTokens,
  UiUxPageId,
  UiUxSnapshot,
  UiUxStudioDocument,
} from "../types/uiUxStudio";
import { OCCASION_PRESETS } from "../utils/occasionPresets";
import { getThemeById } from "../utils/themes";
import { listThemeLayouts } from "../themes/registry";
import type { AnnouncementBarPublicConfig } from "../utils/publicSettings";
import { canvasSectionLabels, homepageBlockEditors, readHomepageCanvasBlocks, readHomepageCanvasSelection, resolveUiUxPageId, type HomepageCanvasBlock, type HomepageCanvasSelection } from "../utils/uiUxHomepageCanvas";
import { FOOTER_TEMPLATE_LABELS, HERO_TEMPLATE_LABELS, NAVBAR_TEMPLATE_LABELS } from "./homepage/homepageShared";
import HomepageSettingsPanel, { type HomepageSettings } from "./studio/HomepageSettingsPanel";
import StudioGuide from "./studio/StudioGuide";
import ThemeBannerEditor from "./studio/ThemeBannerEditor";
import VisiblePromoEditor from "./studio/VisiblePromoEditor";
import StudioHomeOrder from "./studio/StudioHomeOrder";
import "./studio/uiUxStudio.css";

const editorTools = {
  CONTENT: { label: "Add or edit content", icon: Plus, savesLive: false },
  PAGE: { label: "Page layout", icon: LayoutGrid, savesLive: false },
  GLOBAL: { label: "Colors & fonts", icon: Palette, savesLive: false },
  STORE: { label: "Storefront settings", icon: PanelTop, savesLive: true },
  ARCHETYPE: { label: "Storefront archetype", icon: Layers, savesLive: true },
  HOMEPAGE: { label: "Sections", icon: House, savesLive: true },
} as const;

type EditorTool = keyof typeof editorTools;
type CanvasSection = HomepageCanvasSelection["section"];

const sectionEditorTools = {
  hero: "STORE",
  navbar: "STORE",
  footer: "STORE",
  announcement: "HOMEPAGE",
  carousel: "HOMEPAGE",
  discounts: "HOMEPAGE",
  featured: "HOMEPAGE",
  "pre-footer": "HOMEPAGE",
  "featured-categories": "HOMEPAGE",
  "store-promo": "HOMEPAGE",
  "theme-banner": "HOMEPAGE",
  "theme-block": "HOMEPAGE",
  "page-promo": "CONTENT",
  "page-section": "CONTENT",
  "page-element": "CONTENT",
} as const satisfies Record<CanvasSection, EditorTool>;

const homeActions = [
  { section: "store-promo", icon: Megaphone },
  { section: "hero", icon: ImageIcon },
  { section: "announcement", icon: Megaphone },
  { section: "navbar", icon: PanelTop },
  { section: "footer", icon: PanelBottom },
  { section: "carousel", icon: LayoutGrid },
  { section: "discounts", icon: ShoppingBag },
  { section: "featured", icon: LayoutGrid },
  { section: "pre-footer", icon: ImageIcon },
  { section: "featured-categories", icon: LayoutGrid },
] as const;

const viewportOptions = [
  { id: "desktop", label: "Desktop", icon: Monitor, width: 1024 },
  { id: "tablet", label: "Tablet", icon: Tablet, width: 768 },
  { id: "mobile", label: "Mobile", icon: Smartphone, width: 390 },
] as const;

type Viewport = (typeof viewportOptions)[number]["id"];
const defaultSnapshot = JSON.stringify(createDefaultUiUxDocument());
const archetypes = listThemeLayouts().map(({ id, name, description }) => ({
  id, name: name.split(" (")[0], description,
}));

export default function UiUxStudioManager() {
  const { hasPermission } = useStaffPermissions();
  const canEdit = hasPermission("BANNER_EDIT");
  const canEditPromo = hasPermission("EXTENSIONS_MANAGE");
  const canViewPromo = canEditPromo || hasPermission("EXTENSIONS_VIEW");

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [betaEnabled, setBetaEnabled] = useState(false);
  const [doc, setDoc] = useState<UiUxStudioDocument>(createDefaultUiUxDocument);
  const [publishedSnapshot, setPublishedSnapshot] = useState<string | null>(null);
  const [savedDraftSnapshot, setSavedDraftSnapshot] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<UiUxStudioDocument[]>([]);
  const [redoStack, setRedoStack] = useState<UiUxStudioDocument[]>([]);
  const [history, setHistory] = useState<UiUxSnapshot[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);

  const [activePage, setActivePage] = useState<UiUxPageId>("home");
  const [activeTool, setActiveTool] = useState<EditorTool>("HOMEPAGE");
  const [compactView, setCompactView] = useState<"components" | "preview" | "edit">("preview");
  const [viewportChoice, setViewportChoice] = useState<Viewport | null>(null);
  const [canvasWidth, setCanvasWidth] = useState<number | null>(null);
  const [sampleProductId, setSampleProductId] = useState<string>("");
  const [catalogProducts, setCatalogProducts] = useState<Array<{ id: string; name: string }>>([]);
  const [catalogCategories, setCatalogCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedColBySection, setSelectedColBySection] = useState<Record<string, number>>({});
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);
  const [canvasSelection, setCanvasSelection] = useState<HomepageCanvasSelection | null>(null);
  const [homeSectionsInPreview, setHomeSectionsInPreview] = useState<CanvasSection[]>([]);
  const [homeBlocksInPreview, setHomeBlocksInPreview] = useState<HomepageCanvasBlock[]>([]);
  const [promoPreview, setPromoPreview] = useState<AnnouncementBarPublicConfig | null>(null);
  const [uploadingElId, setUploadingElId] = useState<string | null>(null);
  const [heroConfig, setHeroConfig] = useState<any>(null);
  const [navbarConfig, setNavbarConfig] = useState<any>({ activeTemplate: 1 });
  const [footerConfig, setFooterConfig] = useState<any>(null);
  const [savedSectionConfigs, setSavedSectionConfigs] = useState<Partial<Record<"hero" | "navbar" | "footer", string>>>({});
  const [homepageSettings, setHomepageSettings] = useState<HomepageSettings | null>(null);
  const [archetypePreviewId, setArchetypePreviewId] = useState<string | null>(null);
  const [savingArchetype, setSavingArchetype] = useState(false);
  const [activeOccasionId, setActiveOccasionId] = useState<string | null>(null);
  const [announcementRevision, setAnnouncementRevision] = useState(0);
  const [savingStoreCfg, setSavingStoreCfg] = useState<string | null>(null);
  const [previewNonce, setPreviewNonce] = useState(0);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [inspectMode, setInspectMode] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const inspectButtonRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const inspectorRef = useRef<HTMLDivElement>(null);
  const componentsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      api.get("/admin/ui-ux-studio"),
      api.get("/user/shop/products?limit=12"),
      api.get("/category/list"),
      api.get<HomepageSettings & { heroConfig?: unknown; navbarConfig?: unknown; footerConfig?: unknown; activeOccasionId?: string }>("/admin/homepage-config"),
    ])
      .then(([studioRes, prodRes, catRes, homeCfgRes]) => {
        if (cancelled) return;
        if (studioRes.status === "fulfilled") {
          setBetaEnabled(Boolean(studioRes.value.data?.betaEnabled));
          const initial =
            studioRes.value.data?.draft ||
            studioRes.value.data?.published ||
            createDefaultUiUxDocument();
          setDoc(initial);
          setPublishedSnapshot(studioRes.value.data?.published ? JSON.stringify(studioRes.value.data.published) : null);
          setSavedDraftSnapshot(studioRes.value.data?.draft ? JSON.stringify(studioRes.value.data.draft) : null);
          setHistory(Array.isArray(studioRes.value.data?.history) ? studioRes.value.data.history : []);
        } else {
          setLoadFailed(true);
        }
        if (prodRes.status === "fulfilled") {
          const list = prodRes.value.data?.products ?? prodRes.value.data;
          if (Array.isArray(list)) {
            const mapped = list
              .map((p: any) => ({ id: String(p.id || p._id || ""), name: String(p.name || p.title || "Product") }))
              .filter((p: { id: string }) => Boolean(p.id));
            setCatalogProducts(mapped);
            if (mapped[0]) setSampleProductId(mapped[0].id);
          }
        }
        if (catRes.status === "fulfilled") {
          const cats =
            catRes.value.data?.list ?? catRes.value.data?.categories ?? catRes.value.data;
          if (Array.isArray(cats)) {
            setCatalogCategories(
              cats
                .filter((c: any) => c.status !== "inactive" && c.isActive !== false)
                .map((c: any) => ({ id: String(c.id || c._id || ""), name: String(c.name || "Category") }))
                .filter((c: { id: string }) => Boolean(c.id))
            );
          }
        }
        if (homeCfgRes.status === "fulfilled" && homeCfgRes.value.data) {
          setHomepageSettings(homeCfgRes.value.data);
          if (homeCfgRes.value.data.heroConfig) setHeroConfig(homeCfgRes.value.data.heroConfig);
          if (homeCfgRes.value.data.navbarConfig) setNavbarConfig(homeCfgRes.value.data.navbarConfig);
          if (homeCfgRes.value.data.footerConfig) setFooterConfig(homeCfgRes.value.data.footerConfig);
          setSavedSectionConfigs({
            hero: JSON.stringify(homeCfgRes.value.data.heroConfig),
            navbar: JSON.stringify(homeCfgRes.value.data.navbarConfig),
            footer: JSON.stringify(homeCfgRes.value.data.footerConfig),
          });
          setActiveOccasionId(homeCfgRes.value.data.activeOccasionId || null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.floor(entry.contentRect.width);
      if (width > 2) setCanvasWidth(width);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [loading, loadFailed]);

  const activePageMeta = UI_UX_PAGES.find((p) => p.id === activePage) || UI_UX_PAGES[0];
  const activePageCfg = doc.pages[activePage] || createDefaultUiUxDocument().pages[activePage];
  const inspectActive = inspectMode && !archetypePreviewId;

  const previewUrl = (() => {
    const base =
      activePage === "pdp" && sampleProductId
        ? `/products/${sampleProductId}`
        : activePageMeta.route;
    const search = new URLSearchParams({ preview: "1", uiux: "1", v: String(previewNonce) });
    if (archetypePreviewId) search.set("previewThemeLayout", archetypePreviewId);
    else if (homepageSettings?.themeLayoutId) search.set("themeLayout", homepageSettings.themeLayoutId);
    return `${base}?${search}`;
  })();

  const postPreviewDoc = (nextDoc: UiUxStudioDocument) => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: "STORRA_UIUX_PREVIEW_STATE", doc: nextDoc },
      window.location.origin
    );
  };

  const postSectionPreview = useCallback(() => {
    iframeRef.current?.contentWindow?.postMessage({
      type: "STORRA_UIUX_SECTION_PREVIEW",
      sections: { hero: heroConfig, navbar: navbarConfig, footer: footerConfig, promo: promoPreview },
    }, window.location.origin);
  }, [heroConfig, navbarConfig, footerConfig, promoPreview]);

  const postInspectMode = useCallback(() => {
    iframeRef.current?.contentWindow?.postMessage({
      type: "STORRA_UIUX_INSPECT_MODE",
      enabled: inspectActive,
      pageId: activePage,
    }, window.location.origin);
  }, [activePage, inspectActive]);

  useEffect(() => {
    if (frameLoaded) postPreviewDoc(doc);
  }, [frameLoaded, doc]);

  useEffect(() => {
    if (frameLoaded) postSectionPreview();
  }, [frameLoaded, postSectionPreview]);

  useEffect(() => {
    if (frameLoaded) postInspectMode();
  }, [frameLoaded, postInspectMode]);

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const frame = iframeRef.current?.contentWindow;
      if (!frame || e.source !== frame || e.origin !== window.location.origin) return;
      if (e.data?.type === "STORRA_UIUX_READY") {
        setFrameLoaded(true);
        postPreviewDoc(doc);
        postSectionPreview();
      } else if (e.data?.type === "STORRA_UIUX_REQUEST_SECTION_PREVIEW") {
        postSectionPreview();
      } else if (e.data?.type === "STORRA_UIUX_CANVAS_READY") {
        postInspectMode();
      } else if (e.data?.type === "STORRA_UIUX_INSPECT_EXIT") {
        setInspectMode(false);
        inspectButtonRef.current?.focus({ preventScroll: true });
      } else if (e.data?.type === "STORRA_UIUX_HOMEPAGE_SECTIONS" && activePage === "home" && Array.isArray(e.data.sections)) {
        setHomeSectionsInPreview(e.data.sections.flatMap((section: unknown) => {
          const selection = readHomepageCanvasSelection({ section });
          return selection ? [selection.section] : [];
        }));
        setHomeBlocksInPreview(readHomepageCanvasBlocks(e.data.blocks));
      } else if (e.data?.type === "STORRA_UIUX_CANVAS_SELECT" && inspectActive && e.data.pageId === activePage) {
        const selection = readHomepageCanvasSelection(e.data.selection);
        if (!selection) return;

        if (selection.section === "page-element") {
          const block = activePageCfg.customSections.find((section) => section.id === selection.sectionId);
          const columns = block?.freeform?.columns ?? [];
          const colIdx = columns.findIndex((column) => column.id === selection.columnId);
          if (!columns[colIdx]?.elements.some((element) => element.id === selection.elementId)) return;
          setOpenSectionId(selection.sectionId);
          setSelectedColBySection((previous) => ({ ...previous, [selection.sectionId]: colIdx }));
          setSelectedElementId(selection.elementId);
        } else if (selection.section === "page-section") {
          if (!activePageCfg.customSections.some((block) => block.id === selection.sectionId)) return;
          setOpenSectionId(selection.sectionId);
          setSelectedElementId(null);
        }

        setActiveTool(sectionEditorTools[selection.section]);
        setCompactView("edit");
        setCanvasSelection(selection);
        if (inspectorRef.current) inspectorRef.current.scrollTop = 0;
      } else if (e.data?.type === "STORRA_STUDIO_SELECT_ELEMENT" && e.data.elementId) {
        setSelectedElementId(String(e.data.elementId));
        if (e.data.sectionId && e.data.columnId) {
          const sec = activePageCfg.customSections.find((s) => s.id === e.data.sectionId);
          const colIdx = sec?.freeform?.columns.findIndex((c) => c.id === e.data.columnId) ?? -1;
          if (colIdx >= 0) {
            setSelectedColBySection((prev) => ({ ...prev, [String(e.data.sectionId)]: colIdx }));
          }
        }
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [doc, activePage, activePageCfg.customSections, inspectActive, postInspectMode, postSectionPreview]);

  useEffect(() => {
    const inspector = inspectorRef.current;
    if (!canvasSelection || !inspector) return;
    const { section } = canvasSelection;
    const itemId = canvasSelection.section === "page-element"
      ? canvasSelection.elementId
      : "sectionId" in canvasSelection ? canvasSelection.sectionId
        : "itemId" in canvasSelection ? canvasSelection.itemId : undefined;
    const sections = Array.from(inspector.querySelectorAll<HTMLElement>("[data-uiux-settings]"))
      .filter((element) => element.dataset.uiuxSettings === section && !element.closest("[hidden]"));
    const selected = sections.find((element) => element.dataset.uiuxSettingsItem === itemId) ?? sections[0];
    if (!selected) {
      document.getElementById("studio-inspector-title")?.focus({ preventScroll: true });
      return;
    }

    const details = selected.closest("details");
    if (details) details.open = true;
    const focusTarget = section === "page-promo"
      ? selected.querySelector("input") ?? selected.querySelector("summary")
      : selected instanceof HTMLDetailsElement ? selected.querySelector("summary") : selected;
    const control = (focusTarget ?? selected).getBoundingClientRect();
    const viewport = inspector.getBoundingClientRect();
    const offsetTop = control.top - viewport.top;
    const offset = offsetTop < 0 || control.height > viewport.height
      ? offsetTop
      : Math.max(0, control.bottom - viewport.bottom);
    if (offset) inspector.scrollBy({ top: offset, behavior: "smooth" });
    focusTarget?.focus({ preventScroll: true });
  }, [canvasSelection]);

  const commitChange = (updater: (prev: UiUxStudioDocument) => UiUxStudioDocument) => {
    setDoc((prev) => {
      const next = updater(prev);
      setUndoStack((u) => [...u.slice(-19), prev]);
      setRedoStack([]);
      return next;
    });
  };

  const updateGlobal = (patch: Partial<UiUxGlobalTokens>) => {
    commitChange((prev) => ({
      ...prev,
      globalTokens: { ...prev.globalTokens, ...patch },
    }));
  };

  const updatePageCfg = (patch: Partial<typeof activePageCfg>) => {
    commitChange((prev) => ({
      ...prev,
      pages: {
        ...prev.pages,
        [activePage]: { ...prev.pages[activePage], ...patch },
      },
    }));
  };

  const handleToggleBeta = async () => {
    if (!canEdit || saving || !publishedSnapshot) return;
    const next = !betaEnabled;
    try {
      setSaving(true);
      await api.put("/admin/ui-ux-studio", { betaEnabled: next });
      setBetaEnabled(next);
      toast.success(next ? "Published design is live" : "Studio design is in preview only");
    } catch {
      toast.error("Couldn’t change storefront visibility");
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (publishNow: boolean) => {
    if (!canEdit || saving) return;
    try {
      setSaving(true);
      const submitted = JSON.stringify(doc);
      const res = await api.put("/admin/ui-ux-studio", {
        draft: doc,
        publishNow,
        ...(publishNow ? { betaEnabled: true } : {}),
      });
      if (publishNow) {
        setPublishedSnapshot(submitted);
        setBetaEnabled(true);
      }
      if (Array.isArray(res.data?.history)) setHistory(res.data.history);
      setSavedDraftSnapshot(submitted);
      setReviewOpen(false);
      toast.success(publishNow ? "Design published" : "Draft saved");
    } catch {
      toast.error("Failed to save UI/UX Studio changes");
    } finally {
      setSaving(false);
    }
  };

  const handleImportClassicTheme = async () => {
    if (!canEdit) return toast.error("No edit permission.");
    try {
      const res = await api.get("/admin/homepage-config");
      const config = res.data?.themeConfig;
      if (!config) return toast.error("Storefront theme is unavailable");
      const theme = getThemeById(config.themeId);
      const primaryColor = config.customButtonBg || theme.primary;
      updateGlobal({
        primaryColor,
        primaryInk: config.customButtonBg ? config.customButtonText || getSafeInkForBg(primaryColor) : theme.primaryInk,
        accentColor: theme.accent,
        surfaceColor: theme.surface,
        surfaceAltColor: theme.surfaceAlt,
        inkColor: theme.ink,
        mutedInkColor: theme.body,
        headingFont: theme.fontHeading,
        bodyFont: theme.fontBody,
        borderRadiusPx: Number.parseFloat(theme.radius),
      });
      toast.success("Storefront theme copied into this draft");
    } catch {
      toast.error("Failed to import classic theme");
    }
  };

  const refreshStorefrontPreview = () => {
    setFrameLoaded(false);
    setHomeSectionsInPreview([]);
    setHomeBlocksInPreview([]);
    setPreviewNonce((n) => n + 1);
  };

  const applyArchetype = async () => {
    if (!canEdit || !archetypePreviewId || savingArchetype) return;
    try {
      setSavingArchetype(true);
      const { data } = await api.put<Pick<HomepageSettings, "themeLayoutId" | "studioConfig">>(
        "/admin/homepage-config/theme-layout", { themeLayoutId: archetypePreviewId },
      );
      setHomepageSettings((previous) => previous && {
        ...previous,
        themeLayoutId: data.themeLayoutId,
        studioConfig: data.studioConfig,
      });
      setArchetypePreviewId(null);
      refreshStorefrontPreview();
      toast.success("Storefront archetype updated");
    } catch {
      toast.error("Couldn’t change the storefront archetype. Try again.");
    } finally {
      setSavingArchetype(false);
    }
  };

  const handleSaveStoreSection = async (
    kind: "hero" | "navbar" | "footer" | "occasion",
    payload: unknown,
    successMsg: string
  ) => {
    if (!canEdit) return toast.error("No edit permission.");
    try {
      setSavingStoreCfg(kind);
      await api.put(`/admin/homepage-config/${kind}`, payload);
      if (kind === "occasion") {
        setAnnouncementRevision((revision) => revision + 1);
        refreshStorefrontPreview();
      } else {
        setSavedSectionConfigs((previous) => ({ ...previous, [kind]: JSON.stringify(payload) }));
      }
      toast.success(successMsg);
    } catch {
      toast.error(`Failed to save ${kind} settings`);
    } finally {
      setSavingStoreCfg(null);
    }
  };

  const handleUploadElementImage = async (
    file: File,
    onDone: (url: string) => void,
    elId: string
  ) => {
    if (!canEdit) return toast.error("No edit permission.");
    try {
      setUploadingElId(elId);
      const fd = new FormData();
      fd.append("image", file);
      fd.append("folder", "uiux-studio");
      const { data } = await api.post("/admin/upload-image", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      if (data?.url) {
        onDone(String(data.url));
        toast.success("Image uploaded");
      }
    } catch {
      toast.error("Image upload failed");
    } finally {
      setUploadingElId(null);
    }
  };

  const handleRollback = async (snapshotId: string) => {
    if (!canEdit) return toast.error("No edit permission.");
    try {
      setSaving(true);
      const res = await api.put("/admin/ui-ux-studio", { rollbackSnapshotId: snapshotId });
      if (res.data?.draft) {
        setDoc(res.data.draft);
        setSavedDraftSnapshot(JSON.stringify(res.data.draft));
        setPublishedSnapshot(JSON.stringify(res.data.published || res.data.draft));
      }
      setUndoStack([]);
      setRedoStack([]);
      setHistoryOpen(false);
      toast.success(res.data?.message || "Restored snapshot!");
    } catch {
      toast.error("Failed to restore snapshot");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!canEdit) return toast.error("No edit permission.");
    try {
      setSaving(true);
      await api.put("/admin/ui-ux-studio", { reset: true });
      const fresh = createDefaultUiUxDocument();
      setDoc(fresh);
      setPublishedSnapshot(null);
      setSavedDraftSnapshot(null);
      setUndoStack([]);
      setRedoStack([]);
      setResetOpen(false);
      toast.success("Design reset to defaults");
    } catch {
      toast.error("Failed to reset");
    } finally {
      setSaving(false);
    }
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, doc]);
    setUndoStack((u) => u.slice(0, -1));
    setDoc(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, doc]);
    setRedoStack((r) => r.slice(0, -1));
    setDoc(next);
  };

  if (loading || loadFailed) {
    return (
      <div className="mx-4 my-5 rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
        <h1 className="text-lg font-semibold text-slate-900">UI/UX Manager</h1>
        <p role={loadFailed ? "alert" : "status"} className="mt-2 text-sm text-slate-600">
          {loadFailed ? "Your design couldn’t be loaded." : "Loading your storefront design…"}
        </p>
        {loadFailed && (
          <button type="button" onClick={() => window.location.reload()} className="studio-button studio-button-secondary mt-4">
            Try again
          </button>
        )}
      </div>
    );
  }

  const g = doc.globalTokens;
  const availableWidth = canvasWidth === null ? null : canvasWidth - 2;
  const viewport = viewportChoice ?? (availableWidth !== null && availableWidth < 455 ? "mobile" : "desktop");
  const deviceWidth = viewportOptions.find((option) => option.id === viewport)?.width ?? 1024;
  const previewWidth = viewport === "desktop" ? Math.max(deviceWidth, availableWidth ?? 0) : deviceWidth;
  const previewScale = availableWidth === null ? 1 : Math.min(1, availableWidth / previewWidth);
  const currentSnapshot = JSON.stringify(doc);
  const hasUnsavedChanges = currentSnapshot !== (savedDraftSnapshot ?? publishedSnapshot ?? defaultSnapshot);
  const liveDesign = betaEnabled && publishedSnapshot !== null;
  const pendingDesign = hasUnsavedChanges || (savedDraftSnapshot !== null && currentSnapshot !== publishedSnapshot);
  const draftStatus = hasUnsavedChanges ? "Unsaved design draft"
    : pendingDesign ? "Draft saved"
    : liveDesign ? "Design is live" : "Design preview";
  const focusedSection = canvasSelection?.section;
  const focusedLabel = focusedSection ? canvasSectionLabels[focusedSection] : null;
  const themeLayoutId = homepageSettings?.themeLayoutId || "classic";
  const liveArchetype = archetypes.find(({ id }) => id === themeLayoutId);
  const previewArchetype = archetypes.find(({ id }) => id === archetypePreviewId);
  const legacyBlocks = homepageSettings?.studioConfig?.published?.blocks;
  const themeBlocks = legacyBlocks?.length ? legacyBlocks : getDefaultStudioBlocks(themeLayoutId);
  const focusedBanner = canvasSelection?.section === "theme-banner"
    ? themeBlocks.find((block) => block.type === "custom-banner" && block.id === canvasSelection.itemId)
    : undefined;
  const focusedBannerContent = focusedBanner?.customBanner
    ? { ...focusedBanner.customBanner, ...getHomeBannerEdit(doc, themeLayoutId, focusedBanner.id) }
    : null;
  const showInspectorEmpty = activeTool === "HOMEPAGE" && !focusedSection;
  const usesDraft = focusedSection === "theme-banner" || !editorTools[activeTool].savesLive;
  const reviewInEditor = !showInspectorEmpty && usesDraft;
  const editableInspector = focusedSection === "store-promo" ? canEditPromo : canEdit;
  const matchingActions = homeActions.filter(({ section }) =>
      (section !== "hero" || heroConfig) && (section !== "footer" || footerConfig)
    ).map((action) => ({ ...action, label: canvasSectionLabels[action.section] }));
  const fixedHomeActions = homeSectionsInPreview.flatMap((section) =>
    section === "navbar" || section === "announcement" || section === "store-promo"
      ? matchingActions.filter((action) => action.section === section)
      : []
  );
  const previewBlocksById = new Map(homeBlocksInPreview.map((block) => [block.id, block]));
  const knownBlockIds = new Set(themeBlocks.map((block) => block.id));
  const visibleBlocksInBaseOrder = [
    ...themeBlocks.flatMap((block) => previewBlocksById.get(block.id) ?? []),
    ...homeBlocksInPreview.filter((block) => !knownBlockIds.has(block.id)),
  ];
  const homeOrder = doc.homeSectionOrders?.[themeLayoutId];
  const homeOrderBlocks = orderHomeSections(visibleBlocksInBaseOrder, homeOrder);
  const canReorderHome = canEdit && !saving && homeOrderBlocks.length > 1;
  const focusedBlock = canvasSelection && "itemId" in canvasSelection
    ? previewBlocksById.get(canvasSelection.itemId ?? "")
    : undefined;
  const focusedCustomId = canvasSelection && "sectionId" in canvasSelection ? canvasSelection.sectionId : undefined;
  const getCustomSectionLabel = (block: { label: string }, index: number) => {
    const defaultLabel = `${activePageMeta.label} section`;
    return block.label && block.label !== defaultLabel ? block.label : `${defaultLabel} ${index + 1}`;
  };
  const focusedCustomIndex = activePageCfg.customSections.findIndex((block) => block.id === focusedCustomId);
  const focusedCustomLabel = focusedCustomIndex >= 0
    ? getCustomSectionLabel(activePageCfg.customSections[focusedCustomIndex], focusedCustomIndex)
    : undefined;
  const showPreviewItems = focusedBlock &&
    (focusedSection === "theme-block" || focusedSection === "carousel" || focusedSection === "featured" || focusedSection === "discounts");
  const additionalHomeActions = themeLayoutId === "classic" && homepageSettings
    ? matchingActions.filter(({ section }) =>
      section === "pre-footer" || section === "featured-categories" ||
      (section === "featured" && !homeOrderBlocks.some((block) => block.type === "featured"))
    )
    : [];
  const focusedStoreSection = focusedSection === "hero" || focusedSection === "navbar" || focusedSection === "footer"
    ? focusedSection
    : null;
  const storeSectionChanges = {
    hero: heroConfig !== null && JSON.stringify(heroConfig) !== savedSectionConfigs.hero,
    navbar: savedSectionConfigs.navbar !== undefined && JSON.stringify(navbarConfig) !== savedSectionConfigs.navbar,
    footer: footerConfig !== null && JSON.stringify(footerConfig) !== savedSectionConfigs.footer,
  };
  const hasStoreSectionChanges = Object.values(storeSectionChanges).some(Boolean);

  const switchPage = (page: UiUxPageId) => {
    if (page === activePage) return;
    setFrameLoaded(false);
    setActivePage(page);
    setHomeSectionsInPreview([]);
    setHomeBlocksInPreview([]);
    if (activeTool !== "ARCHETYPE") setActiveTool("HOMEPAGE");
    setCanvasSelection(null);
    setSelectedElementId(null);
    setOpenSectionId(null);
    setCompactView("preview");
    if (inspectorRef.current) inspectorRef.current.scrollTop = 0;
    if (componentsRef.current) componentsRef.current.scrollTop = 0;
  };

  const openTool = (tool: EditorTool) => {
    if (tool !== "ARCHETYPE" && archetypePreviewId) {
      setArchetypePreviewId(null);
      refreshStorefrontPreview();
    }
    setActiveTool(tool);
    setCanvasSelection(null);
    setCompactView("edit");
    if (inspectorRef.current) inspectorRef.current.scrollTop = 0;
    iframeRef.current?.contentWindow?.postMessage(
      { type: "STORRA_UIUX_FOCUS_SECTION", selection: null },
      window.location.origin
    );
    window.requestAnimationFrame(() => document.getElementById("studio-inspector-title")?.focus({ preventScroll: true }));
  };

  const openSelection = (selection: HomepageCanvasSelection) => {
    if (archetypePreviewId) {
      setArchetypePreviewId(null);
      refreshStorefrontPreview();
    }
    if (selection.section === "page-section") {
      setOpenSectionId(selection.sectionId);
      setSelectedElementId(null);
    }
    setActiveTool(sectionEditorTools[selection.section]);
    setCanvasSelection(selection);
    setCompactView("edit");
    if (inspectorRef.current) inspectorRef.current.scrollTop = 0;
    iframeRef.current?.contentWindow?.postMessage(
      { type: "STORRA_UIUX_FOCUS_SECTION", selection },
      window.location.origin
    );
  };

  const openSectionEditor = (section: CanvasSection, itemId?: string) => {
    const selection = readHomepageCanvasSelection({ section, itemId });
    if (selection) openSelection(selection);
  };

  const updateThemeBanner = (blockId: string, fields: Partial<CustomBannerContent>) => {
    commitChange((previous) => {
      const edits = Array.isArray(previous.homeBannerEdits) ? previous.homeBannerEdits : [];
      return {
        ...previous,
        homeBannerEdits: [
          ...edits.filter((entry) => entry.layoutId !== themeLayoutId || entry.blockId !== blockId),
          { layoutId: themeLayoutId, blockId, content: { ...getHomeBannerEdit(previous, themeLayoutId, blockId), ...fields } },
        ],
      };
    });
  };

  const showCompactPreview = () => {
    setCompactView("preview");
    if (canvasSelection) {
      window.requestAnimationFrame(() => iframeRef.current?.contentWindow?.postMessage(
        { type: "STORRA_UIUX_FOCUS_SECTION", selection: canvasSelection },
        window.location.origin
      ));
    }
  };

  const toggleInspect = () => {
    setInspectMode(!inspectActive);
    if (inspectActive) return;
    const pathname = iframeRef.current?.contentDocument?.location.pathname;
    const previewPage = pathname === undefined ? null : resolveUiUxPageId(pathname);
    const editorPage = activePage === "pdp" && !sampleProductId ? "catalog" : activePage;
    if (previewPage !== editorPage) {
      refreshStorefrontPreview();
      setCompactView("preview");
      return;
    }
    showCompactPreview();
  };

  const renderSectionLinks = (actions: typeof matchingActions, fixed = false) => actions.map(({ section, icon: Icon, label }) => (
    <button className="studio-section-link" key={section} type="button" aria-pressed={focusedSection === section} onClick={() => openSectionEditor(section)}>
      <Icon size={18} aria-hidden="true" />
      <span><strong>{label}</strong></span>
      {fixed ? <Lock size={15} aria-label="Fixed at the top" role="img" /> : <ChevronRight size={15} aria-hidden="true" />}
    </button>
  ));

  const moveHomeSection = (id: string, target: number) => {
    if (!canReorderHome) return;
    const visibleOrder = homeOrderBlocks.map((block) => block.id);
    const source = visibleOrder.indexOf(id);
    if (source < 0 || source === target || target < 0 || target >= visibleOrder.length) return;
    visibleOrder.splice(source, 1);
    visibleOrder.splice(target, 0, id);

    commitChange((previous) => {
      const previousOrder = previous.homeSectionOrders?.[themeLayoutId];
      const baseOrder = [...themeBlocks, ...homeBlocksInPreview.filter((block) => !knownBlockIds.has(block.id))];
      const order = orderHomeSections(orderHomeSections(baseOrder, previousOrder), visibleOrder).map((block) => block.id);
      const homeSectionOrders = { ...previous.homeSectionOrders };
      if (order.every((blockId, index) => blockId === baseOrder[index].id)) delete homeSectionOrders[themeLayoutId];
      else homeSectionOrders[themeLayoutId] = order;
      const next: UiUxStudioDocument = { ...previous, homeSectionOrders };
      if (!Object.keys(homeSectionOrders).length) delete next.homeSectionOrders;
      return next;
    });
  };

  const orderRows = homeOrderBlocks.map(({ id, type, label: blockLabel }) => {
    const editor = homepageBlockEditors[type];
    const action = matchingActions.find((entry) => entry.section === editor);
    const banner = editor === "theme-banner" ? themeBlocks.find((block) => block.id === id)?.customBanner : undefined;
    const section = action || banner ? editor ?? "theme-block" : "theme-block";
    const label = action?.label ?? (blockLabel || "Home section");
    const Icon = action?.icon ?? (banner ? ImageIcon : Layers);
    return {
      id, label,
      content: (
        <button
          className="studio-section-link studio-order-content"
          type="button"
          aria-pressed={focusedBlock?.id === id}
          onClick={() => openSectionEditor(section, id)}
        >
          <Icon size={18} aria-hidden="true" />
          <span><strong>{label}</strong></span>
        </button>
      ),
    };
  });

  return (
    <div className="studio-shell" onKeyDown={(event) => {
      if (event.key === "Escape" && inspectActive && !event.defaultPrevented &&
        !(event.target instanceof Element && event.target.closest('[role="dialog"]'))) {
        event.preventDefault();
        setInspectMode(false);
      }
    }}>
      <div className="studio-workspace">
        <header className="studio-topbar">
          <div className="studio-title">
            <span className="studio-mark"><Layers size={20} aria-hidden="true" /></span>
            <div>
              <h1>UI/UX Manager</h1>
              <p role="status" className="studio-status">
                <span className={pendingDesign || hasStoreSectionChanges ? "studio-status-dirty" : liveDesign ? "studio-status-live" : ""}>
                  {saving ? "Saving…" : !pendingDesign && hasStoreSectionChanges ? "Unsaved section edits" : draftStatus}
                </span>
              </p>
            </div>
            <button
              type="button"
              className="studio-guide-trigger"
              aria-label="How to use the editor"
              onClick={() => setGuideOpen(true)}
            >
              <CircleHelp size={16} aria-hidden="true" />
              Help
            </button>
          </div>

          <div className="studio-actions">
            {canEdit && pendingDesign && (
              <button type="button" className={`studio-button studio-button-primary ${reviewInEditor ? "studio-review-in-editor" : ""} ${reviewInEditor && compactView === "edit" ? "studio-review-in-compact-editor" : ""}`} disabled={saving} onClick={() => setReviewOpen(true)}>
                Review draft
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
            <Menu>
              <MenuButton className="studio-icon-button studio-more" aria-label="Studio options" title="Studio options">
                <MoreHorizontal size={21} aria-hidden="true" />
              </MenuButton>
              <MenuItems anchor="bottom end" className="studio-options z-[100] [--anchor-gap:0.5rem]">
                {canEdit && !pendingDesign && !liveDesign && (
                  <MenuItem>
                    <button type="button" onClick={() => setReviewOpen(true)}>
                      <UploadCloud size={16} aria-hidden="true" />
                      Review design
                    </button>
                  </MenuItem>
                )}
                <MenuItem>
                  <button type="button" onClick={() => setHistoryOpen(true)}>
                    <History size={16} aria-hidden="true" />
                    Version history
                  </button>
                </MenuItem>
                {canEdit && publishedSnapshot && (
                  <MenuItem disabled={saving}>
                    <button type="button" disabled={saving} onClick={() => void handleToggleBeta()}>
                      <Globe size={16} aria-hidden="true" />
                      {liveDesign ? "Switch to preview only" : "Show published design"}
                    </button>
                  </MenuItem>
                )}
                {canEdit && (
                  <MenuItem disabled={saving}>
                    <button type="button" disabled={saving} onClick={() => setResetOpen(true)} className="studio-option-danger">
                      <RotateCcw size={16} aria-hidden="true" />
                      Reset design…
                    </button>
                  </MenuItem>
                )}
              </MenuItems>
            </Menu>
          </div>
        </header>

        <div className="studio-grid">
          <div className="studio-page-bar">
            <div className="studio-page-controls">
              <label className="studio-page-select">
                <span>Page</span>
                <select aria-label="Storefront page" value={activePage} onChange={(event) => switchPage(event.target.value as UiUxPageId)}>
                  {UI_UX_PAGES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <button
                type="button"
                className="studio-button studio-button-secondary studio-archetype-trigger"
                aria-controls="studio-inspector"
                aria-pressed={activeTool === "ARCHETYPE"}
                onClick={() => openTool("ARCHETYPE")}
              >
                <Layers size={16} aria-hidden="true" />
                {editorTools.ARCHETYPE.label}
              </button>
            </div>
            {activePage === "pdp" && catalogProducts.length > 0 && (
              <select
                aria-label="Preview product"
                className="studio-preview-product"
                value={sampleProductId}
                onChange={(event) => {
                  setFrameLoaded(false);
                  setSampleProductId(event.target.value);
                }}
              >
                {catalogProducts.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
              </select>
            )}
            {previewArchetype && <p className="studio-archetype-preview-label" role="status">Previewing {previewArchetype.name}</p>}
            <div className="studio-canvas-controls">
              {(undoStack.length > 0 || redoStack.length > 0) && <div className="studio-segment" role="group" aria-label="Edit history">
                <button type="button" className="studio-icon-button" aria-label="Undo" title="Undo" disabled={!canEdit || saving || undoStack.length === 0} onClick={handleUndo}>
                  <Undo2 size={17} aria-hidden="true" />
                </button>
                <button type="button" className="studio-icon-button" aria-label="Redo" title="Redo" disabled={!canEdit || saving || redoStack.length === 0} onClick={handleRedo}>
                  <Redo2 size={17} aria-hidden="true" />
                </button>
              </div>}
              <button
                ref={inspectButtonRef}
                type="button"
                className="studio-button studio-button-secondary studio-inspect-trigger"
                aria-controls="studio-preview"
                aria-pressed={inspectActive}
                disabled={!frameLoaded || Boolean(archetypePreviewId)}
                title={archetypePreviewId ? "Close the archetype preview to inspect the storefront" : "Inspect storefront elements (Esc to exit)"}
                onClick={toggleInspect}
              >
                <MousePointer2 size={16} aria-hidden="true" />
                Inspect
              </button>
              <div className="studio-segment" role="group" aria-label="Preview device">
                {viewportOptions.map(({ id, label, icon: Icon }) => (
                  <button key={id} type="button" className="studio-icon-button" aria-label={`${label} preview`} title={label} aria-pressed={viewport === id} onClick={() => setViewportChoice(id)}>
                    <Icon size={17} aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="studio-compact-switch" role="group" aria-label="Workspace view">
            <button type="button" aria-pressed={compactView === "components"} aria-controls="studio-components" onClick={() => setCompactView("components")}>
              <PanelLeft size={16} aria-hidden="true" />
              Components
            </button>
            <button type="button" aria-pressed={compactView === "preview"} aria-controls="studio-preview" onClick={showCompactPreview}>
              <Eye size={16} aria-hidden="true" />
              Preview
            </button>
            <button type="button" aria-pressed={compactView === "edit"} aria-controls="studio-inspector" onClick={() => setCompactView("edit")}>
              <PanelRight size={16} aria-hidden="true" />
              Content
            </button>
          </div>

          <aside id="studio-components" aria-labelledby="studio-components-title" className={`studio-components ${compactView !== "components" ? "studio-compact-hidden" : ""}`}>
            <div className="studio-inspector-header studio-components-header">
              <h2 id="studio-components-title" tabIndex={-1}>Components</h2>
              <button
                type="button"
                className="studio-button studio-button-secondary studio-add-content"
                aria-label={canEdit ? "Add content" : undefined}
                aria-pressed={activeTool === "CONTENT" && !focusedSection}
                onClick={() => openTool("CONTENT")}
              >
                {canEdit && <Plus size={15} aria-hidden="true" />}
                {canEdit ? "Add" : "Content"}
              </button>
            </div>
            <div ref={componentsRef} className="studio-components-body">
              <div className="studio-section-index">
                {activePage === "home" && orderRows.length === 0 && !frameLoaded && (
                  <p role="status" className="studio-section-instruction">Loading sections…</p>
                )}
                {fixedHomeActions.length > 0 && (
                  <section className="studio-component-group" aria-labelledby="studio-pinned-title">
                    <h3 id="studio-pinned-title">Pinned at top</h3>
                    <div className="studio-home-section-list">{renderSectionLinks(fixedHomeActions, true)}</div>
                  </section>
                )}
                {orderRows.length > 0 && (
                  <section className="studio-component-group" aria-labelledby="studio-home-sections-title">
                    <h3 id="studio-home-sections-title">Homepage sections</h3>
                    {canReorderHome && <p className="studio-section-instruction">Drag handles to reorder.</p>}
                    <StudioHomeOrder rows={orderRows} canReorder={canReorderHome} onMove={moveHomeSection} />
                  </section>
                )}
                {(activePageCfg.promoBannerText || activePageCfg.customSections.length > 0) && (
                  <section className="studio-component-group" aria-labelledby="studio-custom-content-title">
                    <h3 id="studio-custom-content-title">Custom content</h3>
                    <div className="studio-home-section-list">
                      {activePageCfg.promoBannerText && (
                        <button type="button" className="studio-section-link" aria-pressed={focusedSection === "page-promo"} onClick={() => openSectionEditor("page-promo")}>
                          <Megaphone size={18} aria-hidden="true" />
                          <span><strong>Page promo strip</strong></span>
                          <ChevronRight size={15} aria-hidden="true" />
                        </button>
                      )}
                      {activePageCfg.customSections.map((block, index) => (
                        <button
                          key={block.id}
                          type="button"
                          className="studio-section-link"
                          aria-pressed={focusedCustomId === block.id}
                          onClick={() => openSelection({ section: "page-section", sectionId: block.id })}
                        >
                          <Layers size={18} aria-hidden="true" />
                          <span><strong>{getCustomSectionLabel(block, index)}</strong></span>
                          <ChevronRight size={15} aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </section>
                )}
                <section className="studio-component-group" aria-labelledby="studio-design-tools-title">
                  <h3 id="studio-design-tools-title">Design tools</h3>
                  <button className="studio-section-link" type="button" aria-pressed={activeTool === "GLOBAL"} onClick={() => openTool("GLOBAL")}>
                    <Palette size={18} aria-hidden="true" />
                    <span><strong>{editorTools.GLOBAL.label}</strong></span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                  <details className="studio-more-settings">
                    <summary>More settings</summary>
                    {(["PAGE", "STORE"] as const).map((tool) => {
                      const { label, icon: Icon } = editorTools[tool];
                      return <button key={tool} className="studio-section-link" type="button" aria-pressed={activeTool === tool} onClick={() => openTool(tool)}>
                        <Icon size={18} aria-hidden="true" />
                        <span>
                          <strong>{label}</strong>
                          {tool === "PAGE" && <small>Saved preset for this page</small>}
                        </span>
                        <ChevronRight size={15} aria-hidden="true" />
                      </button>;
                    })}
                    {activePage === "home" && renderSectionLinks(additionalHomeActions)}
                  </details>
                </section>
              </div>
            </div>
          </aside>

          <section id="studio-preview" aria-label="Storefront preview" className={`studio-canvas ${compactView !== "preview" ? "studio-compact-hidden" : ""}`}>
            <div ref={canvasRef} className="studio-canvas-surface">
              <div className="studio-frame" data-inspecting={inspectActive || undefined} style={{ maxWidth: viewport === "desktop" ? undefined : previewWidth + 2 }} aria-busy={!frameLoaded}>
                <iframe
                  ref={iframeRef}
                  key={previewUrl}
                  src={previewUrl}
                  title={`Storefront preview for ${activePageMeta.label}`}
                  onLoad={() => setFrameLoaded(true)}
                  style={availableWidth === null ? undefined : {
                    width: previewWidth,
                    height: `${100 / previewScale}%`,
                    transform: `scale(${previewScale})`,
                  }}
                />
              </div>
            </div>
          </section>

          <aside id="studio-inspector" aria-labelledby="studio-inspector-title" className={`studio-inspector ${compactView !== "edit" ? "studio-compact-hidden" : ""}`}>
            <div className="studio-inspector-header">
              <h2 id="studio-inspector-title" tabIndex={-1}>{showInspectorEmpty
                ? "Content & settings"
                : focusedCustomLabel ?? focusedBanner?.label ?? (focusedSection === "theme-block" ? focusedBlock?.label : undefined) ?? focusedLabel ?? editorTools[activeTool].label}</h2>
              {!showInspectorEmpty && !editableInspector && focusedSection !== "theme-block" && <p>View-only access</p>}
            </div>
            <div ref={inspectorRef} className="studio-inspector-body">
              {showInspectorEmpty ? (
                <p className="studio-empty">Choose a component from the list or use Inspect to pick it in the preview.</p>
              ) : activeTool !== "ARCHETYPE" && focusedSection !== "theme-block" ? (
                <p className={`studio-edit-note ${usesDraft ? "studio-edit-note-draft" : "studio-edit-note-live"}`}>
                  {activeTool === "PAGE"
                    ? "You can save this preset with your design draft. The page still uses the layout from your storefront archetype."
                    : usesDraft
                    ? "Changes appear in the preview. Open Review draft to save or publish them."
                    : focusedSection === "store-promo"
                      ? "Save promo bar updates every page that shows this offer."
                      : focusedStoreSection
                        ? "Save this section to update the storefront."
                        : activeTool === "STORE"
                          ? "Use the Save button in each section. Occasion presets apply when selected."
                          : "Changes here update the storefront directly."}
                </p>
              ) : null}
              {showPreviewItems && (
                <section className="studio-preview-items" aria-label="Preview items">
                  <h3>Items in preview</h3>
                  {focusedBlock.heading && <p>{focusedBlock.heading}</p>}
                  {focusedBlock.items.length > 0 ? (
                    <ul>{focusedBlock.items.map((item) => <li key={item}>{item}</li>)}</ul>
                  ) : !focusedBlock.heading && <p>No named items are visible in the preview.</p>}
                </section>
              )}
              {activeTool === "ARCHETYPE" && (
                homepageSettings ? (
                  <div className="studio-archetype-editor">
                    <p className="studio-section-instruction">Choose an archetype to preview the layout across your store.</p>
                    <p className="studio-archetype-current">
                      <span>Live now</span>
                      <strong>{liveArchetype?.name ?? themeLayoutId}</strong>
                    </p>
                    <label>
                      <span>Archetype to preview</span>
                      <select
                        disabled={!canEdit || savingArchetype}
                        value={archetypePreviewId ?? themeLayoutId}
                        onChange={(event) => {
                          const nextLayout = event.target.value;
                          setArchetypePreviewId(nextLayout === themeLayoutId ? null : nextLayout);
                          refreshStorefrontPreview();
                        }}
                      >
                        {archetypes.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                      </select>
                    </label>
                    <p className="studio-section-instruction">{(previewArchetype ?? liveArchetype)?.description}</p>
                    {canEdit && (
                      <p className="studio-edit-note studio-edit-note-live">
                        Applying an archetype updates the live storefront for shoppers.
                      </p>
                    )}
                  </div>
                ) : <p role="alert" className="studio-section-instruction">Couldn’t load the active archetype. Reload the editor to try again.</p>
              )}
              <fieldset disabled={!canEdit || saving} className="studio-settings-group">
                <div hidden={activeTool !== "CONTENT"} className="space-y-4">
                  <div hidden={focusedSection === "page-promo"} className="space-y-3">
                    <div hidden={Boolean(focusedCustomId)} className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        Custom sections
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const block = createStudioBlock("freeform-section", {
                            label: `${activePageMeta.label} section`,
                          });
                          updatePageCfg({
                            customSections: [...activePageCfg.customSections, block],
                          });
                          setOpenSectionId(block.id);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add section</span>
                      </button>
                    </div>
                    {activePageCfg.customSections.length === 0 ? (
                      <p className="studio-empty">
                        Add a section to place text, images, buttons, or a countdown below this page’s existing content.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {activePageCfg.customSections.map((sec, idx) => {
                          const ff = sec.freeform;
                          const updateSection = (updater: (item: typeof sec) => typeof sec) => {
                            updatePageCfg({
                              customSections: activePageCfg.customSections.map((item) =>
                                item.id === sec.id ? updater(item) : item
                              ),
                            });
                          };

                          return (
                            <details
                              key={sec.id}
                              hidden={Boolean(focusedCustomId && focusedCustomId !== sec.id)}
                              data-uiux-settings="page-section"
                              data-uiux-settings-item={sec.id}
                              className="studio-section-card"
                              open={openSectionId === sec.id}
                              onToggle={(event) => {
                                const isOpen = event.currentTarget.open;
                                setOpenSectionId((previous) => isOpen ? sec.id : previous === sec.id ? null : previous);
                              }}
                            >
                              <summary>{getCustomSectionLabel(sec, idx)}</summary>
                              <div className="studio-section-card-body space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-1.5">
                                    <label htmlFor={`studio-section-background-${sec.id}`} className="text-xs text-slate-700">Background</label>
                                    <input
                                      id={`studio-section-background-${sec.id}`}
                                      type="color"
                                      value={sec.style.backgroundColor || "#ffffff"}
                                      onChange={(e) =>
                                        updateSection((item) => ({
                                          ...item,
                                          style: {
                                            ...item.style,
                                            backgroundColor: e.target.value,
                                            textColor: getSafeInkForBg(e.target.value),
                                          },
                                        }))
                                      }
                                      className="w-5 h-5 rounded border-0 cursor-pointer"
                                    />
                                  </div>
                                    <button
                                      type="button"
                                      aria-label={`Remove section ${idx + 1}`}
                                      onClick={() =>
                                        updatePageCfg({
                                          customSections: activePageCfg.customSections.filter(
                                            (s) => s.id !== sec.id
                                          ),
                                        })
                                      }
                                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>

                                {ff && (
                                  <>
                                    <div className="text-xs font-medium text-slate-700">Section columns</div>
                                    <div className="grid grid-cols-4 gap-1" role="group" aria-label="Section columns">
                                      {(
                                        [
                                          { id: "1-col", label: "1 Col" },
                                          { id: "2-col-equal", label: "50/50" },
                                          { id: "2-col-40-60", label: "40/60" },
                                          { id: "3-col", label: "3 Col" },
                                        ] as const
                                      ).map((opt) => (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          aria-pressed={ff.columnLayout === opt.id}
                                          onClick={() => {
                                            const needed =
                                              opt.id === "1-col" ? 1 : opt.id === "3-col" ? 3 : 2;
                                            const cols = [...ff.columns];
                                            while (cols.length < needed) {
                                              cols.push({ id: `col-${cols.length + 1}`, elements: [] });
                                            }
                                            if (cols.length > needed) {
                                              const overflow = cols.slice(needed).flatMap((c) => c.elements);
                                              cols.length = needed;
                                              cols[needed - 1] = {
                                                ...cols[needed - 1],
                                                elements: [...cols[needed - 1].elements, ...overflow],
                                              };
                                            }
                                            updateSection((item) => ({
                                              ...item,
                                              freeform: {
                                                ...ff,
                                                columnLayout: opt.id as StudioColumnSplit,
                                                columns: cols,
                                              },
                                            }));
                                          }}
                                          className={`py-1 rounded border text-[10px] font-bold cursor-pointer ${
                                            ff.columnLayout === opt.id
                                              ? "border-indigo-600 bg-indigo-50 text-indigo-800"
                                              : "border-slate-200 bg-white text-slate-600"
                                          }`}
                                        >
                                          {opt.label}
                                        </button>
                                      ))}
                                    </div>

                                    <div className="flex items-center justify-between gap-1 pt-1">
                                      <div className="flex gap-1">
                                        {ff.columns.map((col, colIdx) => {
                                          const activeColIdx = Math.min(
                                            selectedColBySection[sec.id] ?? 0,
                                            ff.columns.length - 1
                                          );
                                          return (
                                            <button
                                              key={col.id}
                                              type="button"
                                              onClick={() =>
                                                setSelectedColBySection((prev) => ({
                                                  ...prev,
                                                  [sec.id]: colIdx,
                                                }))
                                              }
                                              className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                                                activeColIdx === colIdx
                                                  ? "bg-slate-900 text-white"
                                                  : "bg-white border border-slate-200 text-slate-600"
                                              }`}
                                            >
                                              Col {colIdx + 1} ({col.elements.length})
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>

                                    {(() => {
                                      const activeColIdx = Math.min(
                                        selectedColBySection[sec.id] ?? 0,
                                        ff.columns.length - 1
                                      );
                                      const activeCol = ff.columns[activeColIdx];
                                      const updateColElements = (
                                        updater: (els: StudioElement[]) => StudioElement[]
                                      ) => {
                                        updateSection((item) => {
                                          if (!item.freeform) return item;
                                          const cols = item.freeform.columns.map((c, idx) =>
                                            idx === activeColIdx ? { ...c, elements: updater(c.elements) } : c
                                          );
                                          return { ...item, freeform: { ...item.freeform, columns: cols } };
                                        });
                                      };

                                      return (
                                        <div className="space-y-2 pt-1">
                                          {activeCol?.elements.length === 0 && (
                                            <p className="text-xs leading-relaxed text-slate-600">
                                              Choose an element to add it to this column.
                                            </p>
                                          )}
                                          <div className="flex flex-wrap gap-1">
                                            {(
                                              [
                                                { type: "heading", label: "+Heading" },
                                                { type: "text", label: "+Text" },
                                                { type: "image", label: "+Image" },
                                                { type: "button", label: "+Button" },
                                                { type: "timer", label: "+Timer" },
                                              ] as const
                                            ).map((elBtn) => (
                                              <button
                                                key={elBtn.type}
                                                type="button"
                                                onClick={() => {
                                                  const el = createStudioElement(elBtn.type as StudioElementType);
                                                  updateColElements((els) => [...els, el]);
                                                  setSelectedElementId(el.id);
                                                }}
                                                className="px-1.5 py-0.5 rounded bg-white border border-slate-200 hover:border-indigo-400 text-[10px] font-semibold text-slate-700 cursor-pointer"
                                              >
                                                {elBtn.label}
                                              </button>
                                            ))}
                                          </div>

                                          {activeCol && activeCol.elements.length > 0 && (
                                            <div className="space-y-1.5">
                                              {activeCol.elements.map((el, elIdx) => {
                                                const isExpanded = selectedElementId === el.id;
                                                const patchEl = (patch: Partial<StudioElement>) => {
                                                  updateColElements((els) =>
                                                    els.map((item) =>
                                                      item.id === el.id ? { ...item, ...patch } : item
                                                    )
                                                  );
                                                };

                                                return (
                                                  <div
                                                    key={el.id}
                                                    data-uiux-settings="page-element"
                                                    data-uiux-settings-item={el.id}
                                                    tabIndex={-1}
                                                    className={`rounded-lg border bg-white p-2 space-y-2 ${
                                                      isExpanded ? "border-indigo-500 ring-1 ring-indigo-200" : "border-slate-200"
                                                    }`}
                                                  >
                                                    <div className="flex items-center justify-between gap-1">
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          setSelectedElementId(isExpanded ? null : el.id)
                                                        }
                                                        className="text-left flex-1 text-[11px] font-bold text-slate-800 truncate cursor-pointer"
                                                      >
                                                        <span className="uppercase text-[9px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 mr-1.5">
                                                          {el.type}
                                                        </span>
                                                        {el.text || el.alt || (el.type === "image" ? "Image" : el.type)}
                                                      </button>
                                                      <div className="flex items-center gap-0.5 shrink-0">
                                                        <button
                                                          type="button"
                                                          disabled={elIdx === 0}
                                                          onClick={() =>
                                                            updateColElements((els) => {
                                                              const copy = [...els];
                                                              [copy[elIdx - 1], copy[elIdx]] = [copy[elIdx], copy[elIdx - 1]];
                                                              return copy;
                                                            })
                                                          }
                                                          className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                                        >
                                                          <ArrowUp className="w-3 h-3" />
                                                        </button>
                                                        <button
                                                          type="button"
                                                          disabled={elIdx === activeCol.elements.length - 1}
                                                          onClick={() =>
                                                            updateColElements((els) => {
                                                              const copy = [...els];
                                                              [copy[elIdx + 1], copy[elIdx]] = [copy[elIdx], copy[elIdx + 1]];
                                                              return copy;
                                                            })
                                                          }
                                                          className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                                        >
                                                          <ArrowDown className="w-3 h-3" />
                                                        </button>
                                                        <button
                                                          type="button"
                                                          onClick={() =>
                                                            updateColElements((els) =>
                                                              els.filter((item) => item.id !== el.id)
                                                            )
                                                          }
                                                          className="p-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                                                        >
                                                          <Trash2 className="w-3 h-3" />
                                                        </button>
                                                      </div>
                                                    </div>

                                                    {isExpanded && (
                                                      <div className="space-y-2 pt-1 border-t border-slate-100">
                                                        {(el.type === "heading" || el.type === "text" || el.type === "badge") && (
                                                          <>
                                                            {el.type === "text" ? (
                                                              <textarea
                                                                rows={2}
                                                                value={el.text || ""}
                                                                onChange={(e) => patchEl({ text: e.target.value })}
                                                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                                                              />
                                                            ) : (
                                                              <input
                                                                type="text"
                                                                value={el.text || ""}
                                                                onChange={(e) => patchEl({ text: e.target.value })}
                                                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                                                              />
                                                            )}
                                                            <div className="flex items-center justify-between gap-2">
                                                              <div className="flex gap-1">
                                                                {(["left", "center", "right"] as const).map((al) => (
                                                                  <button
                                                                    key={al}
                                                                    type="button"
                                                                    onClick={() =>
                                                                      patchEl({ style: { ...el.style, textAlign: al } })
                                                                    }
                                                                    className={`px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase cursor-pointer ${
                                                                      (el.style?.textAlign || "left") === al
                                                                        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                                                                        : "border-slate-200 text-slate-500"
                                                                    }`}
                                                                  >
                                                                    {al[0]}
                                                                  </button>
                                                                ))}
                                                              </div>
                                                              <input
                                                                type="color"
                                                                title="Element text color"
                                                                value={el.style?.color || g.inkColor}
                                                                onChange={(e) =>
                                                                  patchEl({ style: { ...el.style, color: e.target.value } })
                                                                }
                                                                className="w-5 h-5 border-0 rounded cursor-pointer"
                                                              />
                                                            </div>
                                                          </>
                                                        )}

                                                        {el.type === "image" && (
                                                          <div className="space-y-1.5">
                                                            <label className="inline-flex items-center justify-center gap-1.5 w-full px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer">
                                                              <ImageIcon className="w-3.5 h-3.5" />
                                                              <span>
                                                                {uploadingElId === el.id ? "Uploading..." : "Upload Image"}
                                                              </span>
                                                              <input
                                                                type="file"
                                                                accept="image/*"
                                                                className="hidden"
                                                                disabled={uploadingElId === el.id}
                                                                onChange={(e) => {
                                                                  const file = e.target.files?.[0];
                                                                  if (file) {
                                                                    void handleUploadElementImage(
                                                                      file,
                                                                      (url) => patchEl({ url }),
                                                                      el.id
                                                                    );
                                                                  }
                                                                  e.currentTarget.value = "";
                                                                }}
                                                              />
                                                            </label>
                                                            <input
                                                              type="url"
                                                              value={el.url || ""}
                                                              onChange={(e) => patchEl({ url: e.target.value })}
                                                              placeholder="https://... image URL"
                                                              className="w-full rounded border border-slate-200 px-2 py-1 text-[11px]"
                                                            />
                                                            <div className="grid grid-cols-2 gap-1.5">
                                                              <select
                                                                value={el.aspectRatio || "16/9"}
                                                                onChange={(e) =>
                                                                  patchEl({ aspectRatio: e.target.value as StudioElement["aspectRatio"] })
                                                                }
                                                                className="rounded border border-slate-200 px-1.5 py-1 text-[11px] bg-white"
                                                              >
                                                                <option value="auto">Auto</option>
                                                                <option value="16/9">16:9 Wide</option>
                                                                <option value="4/3">4:3 Classic</option>
                                                                <option value="1/1">1:1 Square</option>
                                                                <option value="3/4">3:4 Portrait</option>
                                                              </select>
                                                              <input
                                                                type="text"
                                                                value={el.alt || ""}
                                                                onChange={(e) => patchEl({ alt: e.target.value })}
                                                                placeholder="Alt text"
                                                                className="rounded border border-slate-200 px-1.5 py-1 text-[11px]"
                                                              />
                                                            </div>
                                                          </div>
                                                        )}

                                                        {el.type === "button" && (
                                                          <div className="space-y-1.5">
                                                            <input
                                                              type="text"
                                                              value={el.text || ""}
                                                              onChange={(e) => patchEl({ text: e.target.value })}
                                                              placeholder="Button label"
                                                              className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                                                            />
                                                            <select
                                                              value={el.href || "/products"}
                                                              onChange={(e) => patchEl({ href: e.target.value })}
                                                              className="w-full rounded border border-slate-200 px-2 py-1 text-[11px] bg-white"
                                                            >
                                                              <optgroup label="Storefront Pages">
                                                                <option value="/products">All Products (/products)</option>
                                                                <option value="/discounts">Discounts & Deals (/discounts)</option>
                                                                <option value="/about">About Us (/about)</option>
                                                                <option value="/myorders">My Orders (/myorders)</option>
                                                              </optgroup>
                                                              {catalogCategories.length > 0 && (
                                                                <optgroup label="Categories">
                                                                  {catalogCategories.map((c) => (
                                                                    <option key={c.id} value={`/categories/${c.id}`}>
                                                                      Category: {c.name}
                                                                    </option>
                                                                  ))}
                                                                </optgroup>
                                                              )}
                                                              {catalogProducts.length > 0 && (
                                                                <optgroup label="Products">
                                                                  {catalogProducts.map((p) => (
                                                                    <option key={p.id} value={`/products/${p.id}`}>
                                                                      Product: {p.name}
                                                                    </option>
                                                                  ))}
                                                                </optgroup>
                                                              )}
                                                            </select>
                                                            <input
                                                              type="text"
                                                              value={el.href || ""}
                                                              onChange={(e) => patchEl({ href: e.target.value })}
                                                              placeholder="Or custom route / URL"
                                                              className="w-full rounded border border-slate-200 px-2 py-1 text-[11px]"
                                                            />
                                                          </div>
                                                        )}

                                                        {el.type === "timer" && (
                                                          <div className="space-y-1.5">
                                                            <input
                                                              type="text"
                                                              value={el.text || ""}
                                                              onChange={(e) => patchEl({ text: e.target.value })}
                                                              placeholder="Countdown label (e.g. Sale Ends In)"
                                                              className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                                                            />
                                                            <input
                                                              type="datetime-local"
                                                              value={
                                                                el.endDateIso
                                                                  ? new Date(el.endDateIso).toISOString().slice(0, 16)
                                                                  : ""
                                                              }
                                                              onChange={(e) => {
                                                                if (e.target.value) {
                                                                  patchEl({ endDateIso: new Date(e.target.value).toISOString() });
                                                                }
                                                              }}
                                                              className="w-full rounded border border-slate-200 px-2 py-1 text-[11px]"
                                                            />
                                                          </div>
                                                        )}
                                                      </div>
                                                    )}
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })()}
                                  </>
                                )}
                              </div>
                            </details>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <details hidden={Boolean(focusedCustomId)} data-uiux-settings="page-promo" className="studio-section-card">
                    <summary>Promo strip</summary>
                    <div className="studio-section-card-body space-y-2.5">
                      <label htmlFor="studio-promo-message" className="block text-xs font-medium text-slate-700">Message</label>
                      <p id="studio-promo-help" className="text-xs leading-relaxed text-slate-600">
                        Appears above this page’s content. Clear the message to hide the strip.
                      </p>
                      <input
                        id="studio-promo-message"
                        aria-describedby="studio-promo-help"
                        type="text"
                        value={activePageCfg.promoBannerText || ""}
                        onChange={(e) => updatePageCfg({ promoBannerText: e.target.value })}
                        placeholder="Free shipping this weekend"
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <div className="flex flex-wrap gap-1 flex-1">
                          {STUDIO_COLOR_SWATCHES.slice(0, 7).map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() =>
                                updatePageCfg({
                                  promoBannerBg: hex,
                                  promoBannerInk: getSafeInkForBg(hex),
                                })
                              }
                              aria-label={`Promo background ${hex}`}
                              style={{ backgroundColor: hex }}
                              className="w-4 h-4 rounded-full border border-slate-300 cursor-pointer"
                            />
                          ))}
                        </div>
                        <input
                          type="color"
                          aria-label="Custom promo background"
                          value={activePageCfg.promoBannerBg || g.primaryColor}
                          onChange={(e) =>
                            updatePageCfg({
                              promoBannerBg: e.target.value,
                              promoBannerInk: getSafeInkForBg(e.target.value),
                            })
                          }
                          className="w-6 h-5 rounded border-0 cursor-pointer"
                        />
                      </div>
                    </div>
                  </details>
                </div>
                {activeTool === "GLOBAL" ? (
                  <>
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                        <Palette className="w-3.5 h-3.5" />
                        <span>Global Color Palette</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { key: "primaryColor" as const, label: "Primary" },
                          { key: "primaryInk" as const, label: "CTA Ink" },
                          { key: "accentColor" as const, label: "Accent" },
                          { key: "surfaceColor" as const, label: "Surface" },
                          { key: "inkColor" as const, label: "Text" },
                          { key: "mutedInkColor" as const, label: "Muted" },
                        ].map((item) => (
                          <label
                            key={item.key}
                            className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                          >
                            <span className="font-medium text-slate-700">{item.label}</span>
                            <input
                              type="color"
                              value={g[item.key]}
                              onChange={(e) => updateGlobal({ [item.key]: e.target.value })}
                              className="w-6 h-5 border-0 rounded cursor-pointer"
                            />
                          </label>
                        ))}
                      </div>

                      {hasLowContrast(g.inkColor, g.surfaceColor) && (
                        <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-amber-900">
                            Low global text contrast
                          </span>
                          <button
                            type="button"
                            onClick={() => updateGlobal({ inkColor: getSafeInkForBg(g.surfaceColor) })}
                            className="px-2 py-0.5 rounded bg-amber-900 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Auto-Fix
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 pt-3 border-t border-slate-100">
                      <label className="block text-xs font-semibold text-slate-700">Heading Font</label>
                      <select
                        value={g.headingFont}
                        onChange={(e) => updateGlobal({ headingFont: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                      >
                        {g.headingFont && !STUDIO_FONT_OPTIONS.some((font) => font.cssFamily === g.headingFont) && (
                          <option value={g.headingFont}>{g.headingFont.split(",")[0].replace(/['"]/g, "")}</option>
                        )}
                        {STUDIO_FONT_OPTIONS.filter((f) => f.cssFamily).map((f) => (
                          <option key={f.label} value={f.cssFamily}>
                            {f.label}
                          </option>
                        ))}
                      </select>

                      <label className="block text-xs font-semibold text-slate-700 pt-1">Body Font</label>
                      <select
                        value={g.bodyFont}
                        onChange={(e) => updateGlobal({ bodyFont: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                      >
                        {g.bodyFont && !STUDIO_FONT_OPTIONS.some((font) => font.cssFamily === g.bodyFont) && (
                          <option value={g.bodyFont}>{g.bodyFont.split(",")[0].replace(/['"]/g, "")}</option>
                        )}
                        {STUDIO_FONT_OPTIONS.filter((f) => f.cssFamily).map((f) => (
                          <option key={f.label} value={f.cssFamily}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-3 pt-3 border-t border-slate-100">
                      <div>
                        <div className="flex justify-between text-xs font-semibold text-slate-700 mb-1">
                          <span>Global Corner Radius</span>
                          <span className="font-mono text-slate-500">{g.borderRadiusPx}px</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={24}
                          value={g.borderRadiusPx}
                          onChange={(e) => updateGlobal({ borderRadiusPx: Number(e.target.value) })}
                          className="w-full accent-indigo-600 cursor-pointer"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Card Surface</label>
                          <select
                            value={g.cardStyle}
                            onChange={(e) => updateGlobal({ cardStyle: e.target.value as StudioCardStyle })}
                            className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
                          >
                            <option value="default">Default</option>
                            <option value="bordered">Bordered</option>
                            <option value="elevated">Elevated</option>
                            <option value="glass">Glass</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Button Style</label>
                          <select
                            value={g.buttonStyle}
                            onChange={(e) => updateGlobal({ buttonStyle: e.target.value as StudioButtonStyle })}
                            className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
                          >
                            <option value="solid">Solid</option>
                            <option value="outline">Outline</option>
                            <option value="pill">Pill</option>
                          </select>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => void handleImportClassicTheme()}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Copy storefront theme</span>
                        </button>
                      </div>
                    </div>
                  </>
                ) : activeTool === "PAGE" ? (
                  <div className="space-y-4">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                        {activePageMeta.label} preset
                      </p>
                      <div className="space-y-1.5">
                        {activePageMeta.variants.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            aria-pressed={activePageCfg.layoutVariant === v.id}
                            onClick={() => updatePageCfg({ layoutVariant: v.id })}
                            className={`w-full text-left px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                              activePageCfg.layoutVariant === v.id
                                ? "border-indigo-600 bg-indigo-50 text-indigo-900"
                                : "border-slate-200 hover:bg-slate-50 text-slate-700"
                            }`}
                          >
                            {v.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {activePageMeta.lockedCoreWidgets.length > 0 && (
                      <div className="pt-3 border-t border-slate-100">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-700 mb-2">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Protected controls</span>
                        </div>
                        <p className="text-[11px] text-slate-500 mb-2 leading-snug">
                          These controls are part of the page’s shopping flow.
                        </p>
                        <ul className="space-y-1">
                          {activePageMeta.lockedCoreWidgets.map((w) => (
                            <li
                              key={w}
                              className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5"
                            >
                              <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{w}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : activeTool === "STORE" ? (
                  <div className="space-y-5">
                    {/* Festive Occasion Presets */}
                    <div hidden={Boolean(focusedStoreSection)} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Occasion Presets
                        </span>
                        {activeOccasionId && (
                          <button
                            type="button"
                            disabled={savingStoreCfg === "occasion"}
                            onClick={() => {
                              setActiveOccasionId(null);
                              void handleSaveStoreSection("occasion", { occasionId: null }, "Occasion cleared");
                            }}
                            className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <select
                        value={activeOccasionId || ""}
                        disabled={savingStoreCfg === "occasion"}
                        onChange={(e) => {
                          const nextId = e.target.value || null;
                          setActiveOccasionId(nextId);
                          void handleSaveStoreSection(
                            "occasion",
                            { occasionId: nextId },
                            nextId ? "Occasion preset activated!" : "Occasion cleared"
                          );
                        }}
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                      >
                        <option value="">None (Everyday Storefront)</option>
                        {OCCASION_PRESETS.map((occ) => (
                          <option key={occ.id} value={occ.id}>
                            {occ.emoji} {occ.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Hero Section & Template */}
                    {heroConfig && (
                      <div hidden={Boolean(focusedStoreSection && focusedStoreSection !== "hero")} data-uiux-settings="hero" tabIndex={-1} className="pt-3 border-t border-slate-100 space-y-2">
                        {frameLoaded && activePage === "home" && !homeSectionsInPreview.includes("hero") && (
                          <p className="text-xs leading-relaxed text-slate-600">
                            These settings apply when the storefront layout includes a Hero banner.
                          </p>
                        )}
                        <label className="block space-y-1.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Hero Banner
                          </span>
                          <select
                            value={heroConfig.activeTemplate || 1}
                            onChange={(e) =>
                              setHeroConfig((prev: any) => ({
                                ...prev,
                                activeTemplate: Number(e.target.value),
                              }))
                            }
                            className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white"
                          >
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                              <option key={n} value={n}>
                                {HERO_TEMPLATE_LABELS[n]?.name ?? `Template ${n}`}
                              </option>
                            ))}
                          </select>
                        </label>

                        {(() => {
                          const key = String(heroConfig.activeTemplate || 1);
                          const tpl = heroConfig.templates?.[key] || {};
                          const patchHeroTpl = (patch: Record<string, string>) => {
                            setHeroConfig((prev: any) => ({
                              ...prev,
                              templates: {
                                ...(prev?.templates || {}),
                                [key]: { ...(prev?.templates?.[key] || {}), ...patch },
                              },
                            }));
                          };
                          return (
                            <div className="space-y-1.5">
                              <input
                                type="text"
                                value={tpl.title || ""}
                                onChange={(e) => patchHeroTpl({ title: e.target.value })}
                                placeholder="Hero headline"
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              />
                              <textarea
                                rows={2}
                                value={tpl.subtitle || ""}
                                onChange={(e) => patchHeroTpl({ subtitle: e.target.value })}
                                placeholder="Hero subtitle"
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              />
                              <div className="grid grid-cols-2 gap-1.5">
                                <input
                                  type="text"
                                  value={tpl.ctaText || ""}
                                  onChange={(e) => patchHeroTpl({ ctaText: e.target.value })}
                                  placeholder="CTA Label"
                                  className="rounded border border-slate-200 px-2 py-1 text-xs"
                                />
                                <input
                                  type="text"
                                  value={tpl.ctaLink || "/products"}
                                  onChange={(e) => patchHeroTpl({ ctaLink: e.target.value })}
                                  placeholder="/products"
                                  className="rounded border border-slate-200 px-2 py-1 text-xs"
                                />
                              </div>
                              <label className="inline-flex items-center justify-center gap-1.5 w-full px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold cursor-pointer">
                                <ImageIcon className="w-3.5 h-3.5" />
                                <span>
                                  {uploadingElId === "hero-bg" ? "Uploading..." : "Upload Hero Image"}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  disabled={uploadingElId === "hero-bg"}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      void handleUploadElementImage(
                                        file,
                                        (url) => patchHeroTpl({ bgImage: url }),
                                        "hero-bg"
                                      );
                                    }
                                    e.currentTarget.value = "";
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                disabled={savingStoreCfg !== null || uploadingElId === "hero-bg" || !storeSectionChanges.hero}
                                onClick={() =>
                                  void handleSaveStoreSection("hero", heroConfig, "Hero banner updated!")
                                }
                                className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                {savingStoreCfg === "hero" ? "Saving..." : "Save hero to storefront"}
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {/* Header / Navbar Template */}
                    <div hidden={Boolean(focusedStoreSection && focusedStoreSection !== "navbar")} data-uiux-settings="navbar" tabIndex={-1} className="pt-3 border-t border-slate-100 space-y-2">
                      {homepageSettings?.themeLayoutId && homepageSettings.themeLayoutId !== "classic" && (
                        <p className="text-xs leading-relaxed text-slate-600">These header templates are used by the Classic theme.</p>
                      )}
                      <label className="block space-y-1.5">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Header / Navbar
                        </span>
                        <select
                          value={navbarConfig?.activeTemplate || 1}
                          onChange={(e) =>
                            setNavbarConfig((prev: any) => ({
                              ...prev,
                              activeTemplate: Number(e.target.value),
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white"
                        >
                          {[1, 2, 3, 4, 5, 6].map((n) => (
                            <option key={n} value={n}>
                              {NAVBAR_TEMPLATE_LABELS[n]?.name ?? `Layout ${n}`}
                            </option>
                          ))}
                        </select>
                      </label>
                      <button
                        type="button"
                        disabled={savingStoreCfg !== null || !storeSectionChanges.navbar}
                        onClick={() =>
                          void handleSaveStoreSection("navbar", navbarConfig, "Header layout updated!")
                        }
                        className="w-full py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {savingStoreCfg === "navbar" ? "Saving..." : "Save header to storefront"}
                      </button>
                    </div>

                    {/* Footer Template & Info */}
                    {footerConfig && (
                      <div hidden={Boolean(focusedStoreSection && focusedStoreSection !== "footer")} data-uiux-settings="footer" tabIndex={-1} className="pt-3 border-t border-slate-100 space-y-2">
                        <label className="block space-y-1.5">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Footer
                          </span>
                          <select
                            value={footerConfig.activeTemplate || 1}
                            onChange={(e) =>
                              setFooterConfig((prev: any) => ({
                                ...prev,
                                activeTemplate: Number(e.target.value),
                              }))
                            }
                            className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white"
                          >
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <option key={n} value={n}>
                                {FOOTER_TEMPLATE_LABELS[n]?.name ?? `Layout ${n}`}
                              </option>
                            ))}
                          </select>
                        </label>
                        {(() => {
                          const key = String(footerConfig.activeTemplate || 1);
                          const ftpl = footerConfig.templates?.[key] || {};
                          const patchFooterTpl = (patch: Record<string, string>) => {
                            setFooterConfig((prev: any) => ({
                              ...prev,
                              templates: {
                                ...(prev?.templates || {}),
                                [key]: { ...(prev?.templates?.[key] || {}), ...patch },
                              },
                            }));
                          };
                          return (
                            <div className="space-y-1.5">
                              <textarea
                                rows={2}
                                value={ftpl.tagline || ""}
                                onChange={(e) => patchFooterTpl({ tagline: e.target.value })}
                                placeholder="Footer tagline"
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              />
                              <input
                                type="email"
                                value={ftpl.mailLink || ""}
                                onChange={(e) => patchFooterTpl({ mailLink: e.target.value })}
                                placeholder="Contact email"
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              />
                              <input
                                type="url"
                                value={ftpl.instagramLink || ""}
                                onChange={(e) => patchFooterTpl({ instagramLink: e.target.value })}
                                placeholder="Instagram URL"
                                className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                              />
                              <button
                                type="button"
                                disabled={savingStoreCfg !== null || !storeSectionChanges.footer}
                                onClick={() =>
                                  void handleSaveStoreSection("footer", footerConfig, "Footer updated!")
                                }
                                className="w-full py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                              >
                                {savingStoreCfg === "footer" ? "Saving..." : "Save footer to storefront"}
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                ) : null}
                <div hidden={activeTool !== "HOMEPAGE"}>
                  {focusedBanner && focusedBannerContent && (
                    <ThemeBannerEditor
                      blockId={focusedBanner.id}
                      content={focusedBannerContent}
                      onChange={(fields) => updateThemeBanner(focusedBanner.id, fields)}
                      uploading={uploadingElId === focusedBanner.id}
                      onUpload={(file) => void handleUploadElementImage(file, (url) => updateThemeBanner(focusedBanner.id, { imageUrl: url }), focusedBanner.id)}
                    />
                  )}
                  {focusedSection === "theme-banner" && !focusedBanner && (
                    <p role="status" className="text-xs text-slate-600">Choose a banner from the section list.</p>
                  )}
                  <div hidden={!focusedSection || focusedSection === "theme-banner" || focusedSection === "store-promo" || focusedSection === "theme-block"}>
                  {homepageSettings ? (
                    <HomepageSettingsPanel
                      initialSettings={homepageSettings}
                      categories={catalogCategories}
                      canEdit={canEdit}
                      focusedSection={activeTool === "HOMEPAGE" ? focusedSection : undefined}
                      announcementRevision={announcementRevision}
                      onSaved={refreshStorefrontPreview}
                    />
                  ) : (
                    <p role="alert" className="text-xs text-rose-700">
                      Homepage settings couldn’t be loaded. Reload the studio to try again.
                    </p>
                  )}
                  </div>
                </div>
              </fieldset>
              <VisiblePromoEditor
                active={focusedSection === "store-promo" && activeTool === "HOMEPAGE"}
                canView={canViewPromo}
                canEdit={canEditPromo}
                onPreview={setPromoPreview}
              />
            </div>
            {activeTool === "ARCHETYPE" && canEdit && homepageSettings && (
              <div className="studio-editor-footer">
                <button type="button" className="studio-button studio-button-primary" disabled={!archetypePreviewId || savingArchetype} onClick={() => void applyArchetype()}>
                  {savingArchetype ? "Applying…" : "Apply to storefront"}
                </button>
              </div>
            )}
            {canEdit && pendingDesign && reviewInEditor && (
              <div className="studio-editor-footer">
                <button type="button" className="studio-button studio-button-primary" disabled={saving} onClick={() => setReviewOpen(true)}>
                  Review draft
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            )}
          </aside>
        </div>
      </div>

      <StudioGuide
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
      />

      <Dialog open={reviewOpen} onClose={() => { if (!saving) setReviewOpen(false); }} className="relative z-[100]">
        <div className="studio-dialog-backdrop" aria-hidden="true" />
        <div className="studio-dialog-layout">
          <DialogPanel className="studio-dialog">
            <header>
              <DialogTitle>Review design draft</DialogTitle>
              <button type="button" className="studio-button studio-button-secondary" disabled={saving} onClick={() => setReviewOpen(false)}>Back to editing</button>
            </header>
            <div className="studio-dialog-content studio-review-content">
              <div>
                <strong>Save draft</strong>
                <p>Keep your work to continue editing later.</p>
              </div>
              <div>
                <strong>Publish design</strong>
                <p>Make the whole design draft visible to shoppers.</p>
              </div>
              <div className="studio-dialog-actions">
                <button type="button" className="studio-button studio-button-secondary" disabled={!canEdit || saving || !hasUnsavedChanges} onClick={() => void handleSave(false)}>
                  <Save size={16} aria-hidden="true" /> Save draft
                </button>
                <button type="button" className="studio-button studio-button-primary" disabled={!canEdit || saving || (liveDesign && currentSnapshot === publishedSnapshot)} onClick={() => void handleSave(true)}>
                  <UploadCloud size={16} aria-hidden="true" /> Publish design
                </button>
              </div>
            </div>
          </DialogPanel>
        </div>
      </Dialog>

      <Dialog open={historyOpen} onClose={() => setHistoryOpen(false)} className="relative z-[100]">
        <div className="studio-dialog-backdrop" aria-hidden="true" />
        <div className="studio-dialog-layout">
          <DialogPanel className="studio-dialog">
            <header>
              <DialogTitle>Version history</DialogTitle>
              <button type="button" className="studio-button studio-button-secondary" onClick={() => setHistoryOpen(false)}>Close</button>
            </header>
            <div className="studio-dialog-content">
              {history.length === 0 ? (
                <p>Previous versions will appear here after you publish a new design.</p>
              ) : (
                <ul className="space-y-2">
                  {history.map((snapshot) => (
                    <li key={snapshot.id} className="studio-version">
                      <span>{snapshot.label}</span>
                      {canEdit && (
                        <button type="button" disabled={saving} onClick={() => void handleRollback(snapshot.id)} className="studio-button studio-button-secondary">
                          Restore
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </DialogPanel>
        </div>
      </Dialog>

      <Dialog open={resetOpen} onClose={() => setResetOpen(false)} className="relative z-[100]">
        <div className="studio-dialog-backdrop" aria-hidden="true" />
        <div className="studio-dialog-layout">
          <DialogPanel className="studio-dialog">
            <header><DialogTitle>Reset storefront design?</DialogTitle></header>
            <div className="studio-dialog-content">
              <p>This clears the current draft and published design. Your storefront returns to its default design.</p>
              <div className="studio-dialog-actions">
                <button type="button" className="studio-button studio-button-secondary" onClick={() => setResetOpen(false)}>Cancel</button>
                <button type="button" className="studio-button studio-button-danger" disabled={saving || !canEdit} onClick={() => void handleReset()}>Reset design</button>
              </div>
            </div>
          </DialogPanel>
        </div>
      </Dialog>
    </div>
  );
}
