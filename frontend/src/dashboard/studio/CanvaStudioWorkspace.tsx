// frontend/src/dashboard/studio/CanvaStudioWorkspace.tsx
// Full 3-Pane Canva-Style Visual Storefront Studio:
// Left Rail (Layers, Add Blocks, Design Templates) | Center Live Interactive Canvas | Right Design & Content Inspector

import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  GripVertical,
  Layers,
  LayoutTemplate,
  Megaphone,
  Monitor,
  Palette,
  PanelTop,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Tablet,
  Undo2,
  UploadCloud,
} from "lucide-react";
import api from "../../utils/api";
import { listThemeLayouts } from "../../themes/registry";
import StorefrontPreviewFrame from "../components/StorefrontPreviewFrame";
import SectionStyleInspector from "./SectionStyleInspector";
import {
  createStudioBlock,
  createStudioElement,
  getDefaultStudioBlocks,
  HomepageStudioDocument,
  SectionStyleTokens,
  STUDIO_DESIGN_PRESETS,
  StudioElementType,
  StudioSectionBlock,
  StudioSectionType,
} from "../../types/homepageStudio";

export type StudioDrawerTarget = StudioSectionType | "THEME" | "HEADER" | "ANNOUNCEMENT" | "OCCASIONS";

interface CanvaStudioWorkspaceProps {
  canEdit: boolean;
  reloadToken?: number | string;
  previewThemeId?: string;
  previewButtonBg?: string | null;
  previewButtonText?: string | null;
  previewCategoryShape?: "square" | "circle";
  onOpenContentDrawer?: (target: StudioDrawerTarget) => void;
  onLayoutChanged?: (layoutId: string) => void;
}

const ALL_ADDABLE_BLOCKS: Array<{
  type: StudioSectionType;
  title: string;
  description: string;
  /** Which layouts support rendering this block. If omitted, supported everywhere. */
  layouts?: string[];
}> = [
  { type: "freeform-section", title: "Modular Row Section (Canva)", description: "1–4 responsive columns with headings, images, timers & buttons" },
  { type: "custom-banner", title: "Custom Promo Section", description: "Rich hero/banner block with full colors, fonts & CTA" },
  { type: "trust-strip", title: "Trust & Value Strip", description: "4-column badge strip for shipping, GST & support highlights" },
  { type: "hero", title: "Main Hero Banner", description: "Storefront primary hero slider / editorial cover", layouts: ["classic", "luxury-atelier", "electronics-hub", "marketplace-mega", "artisan-craft"] },
  { type: "categories", title: "Categories Strip", description: "Scrollable category tiles & quick navigation", layouts: ["classic", "quick-grocery", "luxury-atelier", "electronics-hub", "marketplace-mega", "artisan-craft"] },
  { type: "promo-banners", title: "Promo Carousel", description: "Multi-slide campaign carousel" },
  { type: "coupons", title: "Coupon Showcase", description: "Interactive copyable discount vouchers" },
  { type: "discounts", title: "Discount Deals", description: "Highlighted markdown products grid", layouts: ["classic", "quick-grocery", "luxury-atelier", "electronics-hub", "marketplace-mega", "artisan-craft"] },
  { type: "featured", title: "Featured Collection", description: "Handpicked products showcase" },
  { type: "curated-looks", title: "Curated Looks Gallery", description: "Editorial lookbook grid", layouts: ["classic", "luxury-atelier", "electronics-hub", "marketplace-mega", "artisan-craft"] },
  { type: "grocery-essentials", title: "Quick Picks Grid", description: "Express delivery essentials grid", layouts: ["quick-grocery"] },
  { type: "b2b-catalog", title: "B2B Product Catalog", description: "Wholesale catalog with tier pricing", layouts: ["b2b-wholesale"] },
  { type: "footer", title: "Storefront Footer", description: "Brand info, links & social footer" },
];

/** Return only the blocks the current layout can actually render. */
const getAddableBlocks = (layoutId: string) =>
  ALL_ADDABLE_BLOCKS.filter((b) => !b.layouts || b.layouts.includes(layoutId));

const STUDIO_LAYOUT_CACHE_KEY = "storra_studio_layout_docs_cache_v1";

function readStudioLayoutCache(): Record<string, HomepageStudioDocument> {
  try {
    const raw = localStorage.getItem(STUDIO_LAYOUT_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export const CanvaStudioWorkspace: React.FC<CanvaStudioWorkspaceProps> = ({
  canEdit,
  reloadToken,
  previewThemeId,
  previewButtonBg,
  previewButtonText,
  previewCategoryShape,
  onOpenContentDrawer,
  onLayoutChanged,
}) => {
  const layouts = listThemeLayouts();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [themeLayoutId, setThemeLayoutId] = useState("classic");
  const [layoutDocsCache, setLayoutDocsCache] = useState<Record<string, HomepageStudioDocument>>(readStudioLayoutCache);
  const [doc, setDoc] = useState<HomepageStudioDocument>({
    version: 1,
    blocks: getDefaultStudioBlocks("classic"),
  });
  const [publishedSnapshot, setPublishedSnapshot] = useState<string>("");
  const [draftDirty, setDraftDirty] = useState(false);

  const [undoStack, setUndoStack] = useState<HomepageStudioDocument[]>([]);
  const [redoStack, setRedoStack] = useState<HomepageStudioDocument[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedElement, setSelectedElement] = useState<{
    sectionId: string;
    columnId: string;
    elementId: string;
  } | null>(null);
  const [leftTab, setLeftTab] = useState<"LAYERS" | "ADD" | "TEMPLATES">("LAYERS");
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/admin/homepage-config")
      .then((res) => {
        if (cancelled) return;
        const resolvedLayout = res.data?.themeLayoutId || "classic";
        setThemeLayoutId(resolvedLayout);
        onLayoutChanged?.(resolvedLayout);
        const studioCfg = res.data?.studioConfig;
        const initialDoc: HomepageStudioDocument =
          studioCfg?.draft?.blocks?.length > 0
            ? studioCfg.draft
            : studioCfg?.published?.blocks?.length > 0
              ? studioCfg.published
              : { version: 1, blocks: getDefaultStudioBlocks(resolvedLayout) };
        setDoc(initialDoc);
        setLayoutDocsCache((prev) => {
          const merged = { ...prev, [resolvedLayout]: initialDoc };
          try {
            localStorage.setItem(STUDIO_LAYOUT_CACHE_KEY, JSON.stringify(merged));
          } catch {}
          return merged;
        });
        setSelectedId(initialDoc.blocks[0]?.id || null);
        setPublishedSnapshot(JSON.stringify(studioCfg?.published || null));
      })
      .catch(() => {
        toast.error("Failed to load Storefront Studio configuration");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const commitDocChange = useCallback(
    (updater: (prev: HomepageStudioDocument) => HomepageStudioDocument) => {
      setDoc((prev) => {
        const next = updater(prev);
        setUndoStack((u) => [...u.slice(-24), prev]);
        setRedoStack([]);
        setDraftDirty(true);
        return next;
      });
    },
    []
  );

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, doc]);
    setDoc(prev);
    setDraftDirty(true);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, doc]);
    setDoc(next);
    setDraftDirty(true);
  };

  const handleUpdateStyle = (sectionId: string, patch: Partial<SectionStyleTokens>) => {
    if (!canEdit) return toast.error("You don't have permission to edit homepage design.");
    commitDocChange((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === sectionId ? { ...b, style: { ...b.style, ...patch } } : b
      ),
    }));
  };

  const handleUpdateBlock = (sectionId: string, patch: Partial<StudioSectionBlock>) => {
    if (!canEdit) return toast.error("You don't have permission to edit homepage content.");
    commitDocChange((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === sectionId ? { ...b, ...patch } : b)),
    }));
  };

  const handleMoveBlock = (sectionId: string, direction: -1 | 1) => {
    commitDocChange((prev) => {
      const idx = prev.blocks.findIndex((b) => b.id === sectionId);
      const target = idx + direction;
      if (idx === -1 || target < 0 || target >= prev.blocks.length) return prev;
      const copy = [...prev.blocks];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return { ...prev, blocks: copy };
    });
  };

  const handleDropReorder = (dropIndex: number) => {
    if (dragIndex === null || dragIndex === dropIndex) {
      setDragIndex(null);
      return;
    }
    commitDocChange((prev) => {
      const copy = [...prev.blocks];
      const [moved] = copy.splice(dragIndex, 1);
      copy.splice(dropIndex, 0, moved);
      return { ...prev, blocks: copy };
    });
    setDragIndex(null);
  };

  const handleAddBlock = (type: StudioSectionType) => {
    if (!canEdit) return toast.error("No edit permission.");
    const newBlock = createStudioBlock(type);
    commitDocChange((prev) => {
      const footerIdx = prev.blocks.findIndex((b) => b.type === "footer");
      const copy = [...prev.blocks];
      if (footerIdx >= 0 && type !== "footer") {
        copy.splice(footerIdx, 0, newBlock);
      } else {
        copy.push(newBlock);
      }
      return { ...prev, blocks: copy };
    });
    setSelectedId(newBlock.id);
    setLeftTab("LAYERS");
    toast.success(`Added ${newBlock.label}`);
  };

  const handleDuplicateBlock = (sectionId: string) => {
    const src = doc.blocks.find((b) => b.id === sectionId);
    if (!src) return;
    const dup = createStudioBlock(src.type, {
      ...JSON.parse(JSON.stringify(src)),
      id: `${src.type}-${Date.now().toString(36)}`,
      label: `${src.label} (Copy)`,
    });
    commitDocChange((prev) => {
      const idx = prev.blocks.findIndex((b) => b.id === sectionId);
      const copy = [...prev.blocks];
      copy.splice(idx + 1, 0, dup);
      return { ...prev, blocks: copy };
    });
    setSelectedId(dup.id);
  };

  const handleDeleteBlock = (sectionId: string) => {
    if (doc.blocks.length <= 1) return;
    commitDocChange((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== sectionId),
    }));
    if (selectedId === sectionId) {
      const remaining = doc.blocks.filter((b) => b.id !== sectionId);
      setSelectedId(remaining[0]?.id || null);
    }
  };

  const handleResetSectionStyle = (sectionId: string) => {
    const target = doc.blocks.find((b) => b.id === sectionId);
    if (!target) return;
    const fresh = createStudioBlock(target.type);
    handleUpdateBlock(sectionId, { style: fresh.style });
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = STUDIO_DESIGN_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    commitDocChange((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b, idx) => ({
        ...b,
        style: { ...b.style, ...preset.applyToStyle(b.type, idx) },
      })),
    }));
    toast.success(`Applied "${preset.name}" style preset`);
  };

  const handleSwitchLayoutArchetype = async (nextLayoutId: string) => {
    if (!canEdit) return toast.error("No edit permission.");
    if (nextLayoutId === themeLayoutId) return;
    try {
      // Cache current layout's customized blocks in memory + localStorage before switching
      const updatedCache = { ...layoutDocsCache, [themeLayoutId]: doc };
      setLayoutDocsCache(updatedCache);
      try {
        localStorage.setItem(STUDIO_LAYOUT_CACHE_KEY, JSON.stringify(updatedCache));
      } catch {}

      const nextDoc = updatedCache[nextLayoutId] ?? {
        version: 1,
        blocks: getDefaultStudioBlocks(nextLayoutId),
      };

      // Update both the layout archetype AND the active studio document so live & preview match
      await api.put("/admin/homepage-config/theme-layout", { themeLayoutId: nextLayoutId });
      await api.put("/admin/homepage-config/layout-studio", {
        draft: nextDoc,
        publishNow: true,
      });
      setThemeLayoutId(nextLayoutId);
      onLayoutChanged?.(nextLayoutId);

      setDoc(nextDoc);
      setPublishedSnapshot(JSON.stringify(nextDoc));
      setDraftDirty(false);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedId(nextDoc.blocks[0]?.id || null);
      toast.success(
        updatedCache[nextLayoutId]
          ? `Switched to "${nextLayoutId}" (restored your previous sections)`
          : `Switched Storefront UI Style to "${nextLayoutId}"`
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to switch storefront layout");
    }
  };

  const handleSave = async (publishNow: boolean) => {
    if (!canEdit) return toast.error("No edit permission.");
    try {
      setSaving(true);
      const res = await api.put("/admin/homepage-config/layout-studio", {
        draft: doc,
        publishNow,
      });
      if (publishNow) {
        setPublishedSnapshot(JSON.stringify(doc));
      }
      setDraftDirty(false);
      toast.success(res.data?.message || (publishNow ? "Published live!" : "Draft saved"));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleResetStudio = async () => {
    if (!canEdit) return toast.error("No edit permission.");
    try {
      setSaving(true);
      await api.put("/admin/homepage-config/layout-studio", { reset: true });
      const fresh = { version: 1 as const, blocks: getDefaultStudioBlocks(themeLayoutId) };
      setDoc(fresh);
      setLayoutDocsCache((prev) => {
        const next = { ...prev };
        delete next[themeLayoutId];
        try {
          localStorage.setItem(STUDIO_LAYOUT_CACHE_KEY, JSON.stringify(next));
        } catch {}
        return next;
      });
      setPublishedSnapshot("");
      setDraftDirty(false);
      setUndoStack([]);
      setRedoStack([]);
      setSelectedId(fresh.blocks[0]?.id || null);
      toast.success("Storefront design reset to layout defaults");
    } catch {
      toast.error("Failed to reset studio layout");
    } finally {
      setSaving(false);
    }
  };

  const selectedIndex = doc.blocks.findIndex((b) => b.id === selectedId);
  const selectedBlock = selectedIndex >= 0 ? doc.blocks[selectedIndex] : null;
  const hasUnpublished = draftDirty || JSON.stringify(doc) !== publishedSnapshot;

  if (loading) {
    return (
      <div className="h-[78vh] flex items-center justify-center rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">
        Loading Canva Storefront Studio...
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-5.5rem)] min-h-[660px] bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
      {/* Top Canva Studio Toolbar */}
      <div className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-blue-600 text-white font-black text-xs">
              S
            </span>
            <div>
              <h2 className="text-xs sm:text-sm font-bold leading-none">
                Storefront Visual Studio
              </h2>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Click sections on canvas to style colors, fonts & alignment
              </p>
            </div>
          </div>

          {/* Storefront Archetype Selector */}
          <div className="hidden md:flex items-center gap-1.5 bg-slate-800 rounded-lg px-2 py-1 border border-slate-700">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              UI Style:
            </span>
            <select
              value={themeLayoutId}
              onChange={(e) => void handleSwitchLayoutArchetype(e.target.value)}
              className="bg-transparent text-xs font-semibold text-white focus:outline-hidden cursor-pointer"
            >
              {layouts.map((l) => (
                <option key={l.id} value={l.id} className="text-slate-900">
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Center Undo/Redo & Responsive Viewport */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Undo"
              className="p-1.5 rounded text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo"
              className="p-1.5 rounded text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700">
            {[
              { id: "desktop" as const, icon: Monitor, label: "Desktop" },
              { id: "tablet" as const, icon: Tablet, label: "Tablet" },
              { id: "mobile" as const, icon: Smartphone, label: "Mobile" },
            ].map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                title={label}
                onClick={() => setViewport(id)}
                className={`p-1.5 rounded transition-colors cursor-pointer ${
                  viewport === id ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            ))}
          </div>
        </div>

        {/* Right Publish & Global Site Settings Actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {onOpenContentDrawer && (
            <div className="flex items-center bg-slate-800 rounded-lg p-0.5 border border-slate-700 mr-1">
              <button
                type="button"
                onClick={() => onOpenContentDrawer("THEME")}
                title="Store Theme Palette & Button Colors"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-200 hover:bg-slate-700 hover:text-white cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5 text-cyan-400" />
                <span>Theme</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenContentDrawer("HEADER")}
                title="Navigation Bar & Header Colors"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-200 hover:bg-slate-700 hover:text-white cursor-pointer"
              >
                <PanelTop className="w-3.5 h-3.5 text-indigo-400" />
                <span>Header</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenContentDrawer("ANNOUNCEMENT")}
                title="Top Announcement Ticker"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-200 hover:bg-slate-700 hover:text-white cursor-pointer"
              >
                <Megaphone className="w-3.5 h-3.5 text-amber-400" />
                <span>Ticker</span>
              </button>
              {themeLayoutId === "classic" && (
                <button
                  type="button"
                  onClick={() => onOpenContentDrawer("OCCASIONS")}
                  title="Festive & Seasonal Occasions"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-slate-200 hover:bg-slate-700 hover:text-white cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Occasions</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleResetStudio()}
            disabled={saving}
            title="Reset to default layout"
            className="p-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleSave(false)}
            disabled={saving || !hasUnpublished}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-45 text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Draft</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSave(true)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold shadow-sm cursor-pointer"
          >
            {saving ? (
              <span>Publishing...</span>
            ) : (
              <>
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Publish Live</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 3-Pane Studio Body */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[265px_minmax(0,1fr)_305px]">
        {/* LEFT RAIL: Layers / Add Block / Design Templates */}
        <div className="bg-white border-r border-slate-200 flex flex-col min-h-0">
          <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 p-1 gap-1">
            {[
              { id: "LAYERS" as const, icon: Layers, label: "Layers" },
              { id: "ADD" as const, icon: Plus, label: "Add" },
              { id: "TEMPLATES" as const, icon: LayoutTemplate, label: "Presets" },
            ].map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setLeftTab(id)}
                className={`flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                  leftTab === id ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            {leftTab === "LAYERS" &&
              doc.blocks.map((b, idx) => {
                const isSelected = b.id === selectedId;
                return (
                  <div
                    key={b.id}
                    draggable
                    onDragStart={() => setDragIndex(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropReorder(idx)}
                    onClick={() => setSelectedId(b.id)}
                    className={`group flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs cursor-pointer transition-all ${
                      isSelected
                        ? "border-blue-600 bg-blue-50/70 text-blue-950 font-bold shadow-2xs"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                    } ${!b.visible ? "opacity-55" : ""}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0 cursor-grab" />
                      <span className="truncate">{b.label}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleUpdateBlock(b.id, { visible: !b.visible });
                      }}
                      className="text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
                      title={b.visible ? "Hide section" : "Show section"}
                    >
                      {b.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                );
              })}

            {leftTab === "ADD" && (
              <div className="space-y-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-violet-600 mb-2 px-0.5">
                    Elements (Drop into Section)
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { type: "heading", label: "Heading" },
                        { type: "text", label: "Paragraph" },
                        { type: "badge", label: "Badge" },
                        { type: "image", label: "Image" },
                        { type: "button", label: "Button" },
                        { type: "timer", label: "Timer" },
                        { type: "divider", label: "Divider" },
                        { type: "spacer", label: "Spacer" },
                      ] as const
                    ).map((el) => (
                      <button
                        key={el.type}
                        type="button"
                        onClick={() => {
                          const newEl = createStudioElement(el.type as StudioElementType);
                          if (selectedBlock?.type === "freeform-section" && selectedBlock.freeform) {
                            const targetColId =
                              (selectedElement?.sectionId === selectedBlock.id
                                ? selectedElement.columnId
                                : selectedBlock.freeform.columns[0]?.id) ||
                              selectedBlock.freeform.columns[0]?.id;
                            const nextCols = selectedBlock.freeform.columns.map((c) =>
                              c.id === targetColId ? { ...c, elements: [...c.elements, newEl] } : c
                            );
                            handleUpdateBlock(selectedBlock.id, {
                              freeform: { ...selectedBlock.freeform, columns: nextCols },
                            });
                            setSelectedElement({
                              sectionId: selectedBlock.id,
                              columnId: targetColId,
                              elementId: newEl.id,
                            });
                            toast.success(`Added ${el.label} element`);
                          } else {
                            const freshSection = createStudioBlock("freeform-section", {
                              freeform: {
                                columnLayout: "1-col",
                                gapPx: 20,
                                verticalAlign: "start",
                                columns: [{ id: "col-1", elements: [newEl] }],
                              },
                            });
                            commitDocChange((prev) => ({
                              ...prev,
                              blocks: [...prev.blocks, freshSection],
                            }));
                            setSelectedId(freshSection.id);
                            setSelectedElement({
                              sectionId: freshSection.id,
                              columnId: "col-1",
                              elementId: newEl.id,
                            });
                            toast.success(`Created Modular Section with ${el.label}`);
                          }
                        }}
                        className="flex items-center justify-between rounded-lg border border-slate-200 hover:border-violet-500 hover:bg-violet-50/50 px-2.5 py-2 text-[11px] font-semibold text-slate-800 cursor-pointer transition-all"
                      >
                        <span>{el.label}</span>
                        <Plus className="w-3 h-3 text-violet-600" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
                    Storefront Sections
                  </p>
                  {getAddableBlocks(themeLayoutId).map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => handleAddBlock(item.type)}
                      className="w-full text-left rounded-xl border border-slate-200 hover:border-blue-500 hover:bg-blue-50/40 p-2.5 transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">{item.title}</span>
                        <Plus className="w-3.5 h-3.5 text-blue-600" />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        {item.description}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {leftTab === "TEMPLATES" && (
              <div className="space-y-2.5">
                <p className="text-[11px] text-slate-500 px-1">
                  Apply a curated color, font & alignment preset across all sections (undoable).
                </p>
                {STUDIO_DESIGN_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset.id)}
                    className="w-full text-left rounded-xl border border-slate-200 hover:border-blue-500 p-3 bg-white hover:shadow-xs transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        {preset.name}
                      </span>
                      <div className="flex items-center -space-x-1">
                        {preset.swatchColors.map((hex, i) => (
                          <span
                            key={i}
                            style={{ backgroundColor: hex }}
                            className="w-4 h-4 rounded-full border border-white shadow-2xs"
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-snug">{preset.description}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* CENTER LIVE INTERACTIVE CANVAS */}
        <div className="bg-slate-200/75 p-3 sm:p-5 flex flex-col items-center justify-start overflow-auto min-h-0">
          <div className="mb-2 flex items-center gap-2 text-[11px] font-medium text-slate-600">
            <CheckCircle2 className={`w-3.5 h-3.5 ${hasUnpublished ? "text-amber-600" : "text-emerald-600"}`} />
            <span>{hasUnpublished ? "Unpublished draft changes (live preview active)" : "In sync with live storefront"}</span>
          </div>

          <div
            className={`bg-white rounded-xl border border-slate-300 shadow-xl overflow-hidden transition-all duration-200 flex-1 w-full ${
              viewport === "mobile"
                ? "max-w-[390px]"
                : viewport === "tablet"
                  ? "max-w-[768px]"
                  : "max-w-full"
            }`}
          >
            <StorefrontPreviewFrame
              previewThemeId={previewThemeId}
              previewButtonBg={previewButtonBg}
              previewButtonText={previewButtonText}
              previewCategoryShape={previewCategoryShape}
              previewThemeLayout={themeLayoutId}
              previewStudioDocument={doc}
              selectedStudioSectionId={selectedId}
              reloadToken={reloadToken}
              onSelectStudioSection={(id) => {
                setSelectedId(id);
                setSelectedElement(null);
                setLeftTab("LAYERS");
              }}
              onSelectStudioElement={(sectionId, columnId, elementId) => {
                setSelectedId(sectionId);
                setSelectedElement({ sectionId, columnId, elementId });
              }}
              onStudioAction={(sectionId, action) => {
                const target = doc.blocks.find((b) => b.id === sectionId);
                if (!target) return;
                if (action === "move-up") handleMoveBlock(sectionId, -1);
                else if (action === "move-down") handleMoveBlock(sectionId, 1);
                else if (action === "duplicate") handleDuplicateBlock(sectionId);
                else if (action === "toggle-visible")
                  handleUpdateBlock(sectionId, { visible: !target.visible });
                else if (action === "delete") handleDeleteBlock(sectionId);
              }}
              onStudioInlineEdit={(sectionId, patch) => {
                handleUpdateBlock(sectionId, patch as Partial<StudioSectionBlock>);
              }}
              className="w-full h-full border-0 min-h-[540px]"
            />
          </div>
        </div>

        {/* RIGHT INSPECTOR PANEL */}
        <div className="border-l border-slate-200 bg-white min-h-0 overflow-hidden">
          <SectionStyleInspector
            block={selectedBlock}
            blockIndex={selectedIndex}
            totalBlocks={doc.blocks.length}
            selectedElement={
              selectedElement?.sectionId === selectedBlock?.id ? selectedElement : null
            }
            onSelectElement={(colId, elId) => {
              if (selectedBlock) {
                setSelectedElement({ sectionId: selectedBlock.id, columnId: colId, elementId: elId });
              }
            }}
            onUpdateStyle={handleUpdateStyle}
            onUpdateBlock={handleUpdateBlock}
            onMoveBlock={handleMoveBlock}
            onDuplicateBlock={handleDuplicateBlock}
            onDeleteBlock={handleDeleteBlock}
            onResetSectionStyle={handleResetSectionStyle}
            onOpenLegacyTab={onOpenContentDrawer ? (sectionType) => onOpenContentDrawer(sectionType) : undefined}
          />
        </div>
      </div>
    </div>
  );
};

export default CanvaStudioWorkspace;
