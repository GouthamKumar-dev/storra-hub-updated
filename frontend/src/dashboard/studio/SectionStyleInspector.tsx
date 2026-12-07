// frontend/src/dashboard/studio/SectionStyleInspector.tsx
// Right-hand Canva-style properties inspector for customizing section colors, typography, alignment & content.

import React, { useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Palette,
  RotateCcw,
  Sliders,
  Trash2,
  Type,
  ExternalLink,
  Upload,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../../utils/api";
import {
  getSafeInkForBg,
  hasLowContrast,
  SectionStyleTokens,
  STUDIO_COLOR_SWATCHES,
  STUDIO_FONT_OPTIONS,
  STUDIO_GRADIENT_PRESETS,
  StudioButtonStyle,
  StudioCardStyle,
  StudioColumnSplit,
  StudioContainerWidth,
  StudioElement,
  StudioHeadingScale,
  StudioPaddingSize,
  StudioRadius,
  StudioSectionBlock,
  StudioShadow,
} from "../../types/homepageStudio";

interface SectionStyleInspectorProps {
  block: StudioSectionBlock | null;
  blockIndex: number;
  totalBlocks: number;
  selectedElement?: { sectionId: string; columnId: string; elementId: string } | null;
  onSelectElement?: (columnId: string, elementId: string) => void;
  onUpdateStyle: (sectionId: string, patch: Partial<SectionStyleTokens>) => void;
  onUpdateBlock: (sectionId: string, patch: Partial<StudioSectionBlock>) => void;
  onMoveBlock: (sectionId: string, direction: -1 | 1) => void;
  onDuplicateBlock: (sectionId: string) => void;
  onDeleteBlock: (sectionId: string) => void;
  onResetSectionStyle: (sectionId: string) => void;
  onOpenLegacyTab?: (sectionType: StudioSectionBlock["type"]) => void;
}

export const SectionStyleInspector: React.FC<SectionStyleInspectorProps> = ({
  block,
  blockIndex,
  totalBlocks,
  selectedElement,
  onSelectElement,
  onUpdateStyle,
  onUpdateBlock,
  onMoveBlock,
  onDuplicateBlock,
  onDeleteBlock,
  onResetSectionStyle,
  onOpenLegacyTab,
}) => {
  const [panelTab, setPanelTab] = useState<"DESIGN" | "CONTENT">("DESIGN");

  if (!block) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-400">
        <Palette className="w-8 h-8 mb-2 opacity-50" />
        <p className="text-xs font-semibold text-slate-600">Select any section</p>
        <p className="text-[11px] mt-1 leading-relaxed">
          Click a section directly on the live storefront canvas or in the Layers list to customize its colors, fonts, and alignment.
        </p>
      </div>
    );
  }

  const s = block.style || {};

  return (
    <div className="h-full flex flex-col bg-white">
      {/* Header + Quick Section Actions */}
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
            Selected Section
          </p>
          <h3 className="text-sm font-bold text-slate-900 truncate">{block.label}</h3>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            title="Move up"
            disabled={blockIndex === 0}
            onClick={() => onMoveBlock(block.id, -1)}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Move down"
            disabled={blockIndex === totalBlocks - 1}
            onClick={() => onMoveBlock(block.id, 1)}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title={block.visible ? "Hide section" : "Show section"}
            onClick={() => onUpdateBlock(block.id, { visible: !block.visible })}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            {block.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-amber-600" />}
          </button>
        </div>
      </div>

      {/* Design vs Content Tabs */}
      <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50/70 p-1 gap-1">
        <button
          type="button"
          onClick={() => setPanelTab("DESIGN")}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
            panelTab === "DESIGN" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          <span>Design</span>
        </button>
        <button
          type="button"
          onClick={() => setPanelTab("CONTENT")}
          className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer ${
            panelTab === "CONTENT" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Content</span>
        </button>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {panelTab === "DESIGN" ? (
          <>
            {/* Colors */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Section Colors
                </span>
                <button
                  type="button"
                  onClick={() => onResetSectionStyle(block.id)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              {/* Background Color */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700">Background</label>
                  <input
                    type="color"
                    value={s.backgroundColor || "#ffffff"}
                    onChange={(e) =>
                      onUpdateStyle(block.id, { backgroundColor: e.target.value, backgroundGradient: "" })
                    }
                    className="w-7 h-6 rounded border border-slate-200 cursor-pointer"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {STUDIO_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      onClick={() =>
                        onUpdateStyle(block.id, { backgroundColor: hex, backgroundGradient: "" })
                      }
                      style={{ backgroundColor: hex }}
                      className={`w-5 h-5 rounded-full border transition-transform hover:scale-110 cursor-pointer ${
                        s.backgroundColor?.toLowerCase() === hex.toLowerCase()
                          ? "ring-2 ring-blue-600 ring-offset-1 border-white"
                          : "border-slate-300"
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Gradient Background */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gradient Overlay / Fill
                </label>
                <select
                  value={s.backgroundGradient || ""}
                  onChange={(e) => onUpdateStyle(block.id, { backgroundGradient: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white text-slate-800"
                >
                  {STUDIO_GRADIENT_PRESETS.map((g) => (
                    <option key={g.label} value={g.value}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Text & Accent Color Pickers */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <label className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
                  <span className="font-medium text-slate-700">Text</span>
                  <input
                    type="color"
                    value={s.textColor || "#0f172a"}
                    onChange={(e) => onUpdateStyle(block.id, { textColor: e.target.value })}
                    className="w-6 h-5 rounded border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
                  <span className="font-medium text-slate-700">Muted</span>
                  <input
                    type="color"
                    value={s.mutedTextColor || "#64748b"}
                    onChange={(e) => onUpdateStyle(block.id, { mutedTextColor: e.target.value })}
                    className="w-6 h-5 rounded border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
                  <span className="font-medium text-slate-700">Accent / CTA</span>
                  <input
                    type="color"
                    value={s.accentColor || "#0B5D45"}
                    onChange={(e) => onUpdateStyle(block.id, { accentColor: e.target.value })}
                    className="w-6 h-5 rounded border-0 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs">
                  <span className="font-medium text-slate-700">CTA Text</span>
                  <input
                    type="color"
                    value={s.accentTextColor || "#ffffff"}
                    onChange={(e) => onUpdateStyle(block.id, { accentTextColor: e.target.value })}
                    className="w-6 h-5 rounded border-0 cursor-pointer"
                  />
                </label>
              </div>

              {/* UI/UX Contrast Guardrail */}
              {!s.backgroundGradient &&
                s.backgroundColor &&
                s.textColor &&
                hasLowContrast(s.textColor, s.backgroundColor) && (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-2 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-amber-900 leading-tight">
                      Low contrast between Text & Background
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateStyle(block.id, { textColor: getSafeInkForBg(s.backgroundColor) })
                      }
                      className="shrink-0 px-2 py-1 rounded bg-amber-900 text-white text-[10px] font-bold cursor-pointer hover:bg-amber-800"
                    >
                      Auto-Fix
                    </button>
                  </div>
                )}
            </div>

            {/* Typography */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <Type className="w-3.5 h-3.5" />
                <span>Typography</span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Heading Font
                </label>
                <select
                  value={s.fontHeading || ""}
                  onChange={(e) => onUpdateStyle(block.id, { fontHeading: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white text-slate-800"
                >
                  {STUDIO_FONT_OPTIONS.map((f) => (
                    <option key={f.label} value={f.cssFamily}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Body Font
                </label>
                <select
                  value={s.fontBody || ""}
                  onChange={(e) => onUpdateStyle(block.id, { fontBody: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs bg-white text-slate-800"
                >
                  {STUDIO_FONT_OPTIONS.map((f) => (
                    <option key={f.label} value={f.cssFamily}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Heading Size
                </label>
                <div className="grid grid-cols-4 gap-1 bg-slate-100 p-1 rounded-lg">
                  {(["sm", "md", "lg", "xl"] as StudioHeadingScale[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => onUpdateStyle(block.id, { headingScale: sz, headingFontSizePx: undefined })}
                      className={`py-1 rounded text-xs font-bold uppercase cursor-pointer ${
                        !s.headingFontSizePx && (s.headingScale || "lg") === sz
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>

              {/* Exact Canva-Style Typography Sliders */}
              <div className="space-y-2.5 pt-1">
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-0.5">
                    <span className="font-semibold text-slate-700">Heading Size (px)</span>
                    <button
                      type="button"
                      onClick={() => onUpdateStyle(block.id, { headingFontSizePx: undefined })}
                      className="text-[10px] font-mono text-slate-500 hover:text-blue-600 cursor-pointer"
                    >
                      {s.headingFontSizePx ? `${s.headingFontSizePx}px (Reset)` : "Auto"}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={18}
                    max={64}
                    value={s.headingFontSizePx ?? 32}
                    onChange={(e) => onUpdateStyle(block.id, { headingFontSizePx: Number(e.target.value) })}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-0.5">
                    <span className="font-semibold text-slate-700">Body Size (px)</span>
                    <button
                      type="button"
                      onClick={() => onUpdateStyle(block.id, { bodyFontSizePx: undefined })}
                      className="text-[10px] font-mono text-slate-500 hover:text-blue-600 cursor-pointer"
                    >
                      {s.bodyFontSizePx ? `${s.bodyFontSizePx}px (Reset)` : "Auto"}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={12}
                    max={22}
                    value={s.bodyFontSizePx ?? 14}
                    onChange={(e) => onUpdateStyle(block.id, { bodyFontSizePx: Number(e.target.value) })}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] mb-0.5">
                    <span className="font-semibold text-slate-700">Letter Spacing</span>
                    <button
                      type="button"
                      onClick={() => onUpdateStyle(block.id, { letterSpacingEm: undefined })}
                      className="text-[10px] font-mono text-slate-500 hover:text-blue-600 cursor-pointer"
                    >
                      {s.letterSpacingEm !== undefined ? `${s.letterSpacingEm.toFixed(2)}em (Reset)` : "Auto"}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={-0.04}
                    max={0.2}
                    step={0.01}
                    value={s.letterSpacingEm ?? 0}
                    onChange={(e) => onUpdateStyle(block.id, { letterSpacingEm: Number(e.target.value) })}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Alignment & Spacing */}
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Alignment & Layout
              </span>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Text Alignment
                </label>
                <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg">
                  {[
                    { val: "left" as const, icon: AlignLeft, label: "Left" },
                    { val: "center" as const, icon: AlignCenter, label: "Center" },
                    { val: "right" as const, icon: AlignRight, label: "Right" },
                  ].map(({ val, icon: Icon, label }) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onUpdateStyle(block.id, { textAlign: val })}
                      className={`flex items-center justify-center gap-1 py-1.5 rounded text-xs font-semibold cursor-pointer ${
                        (s.textAlign || "left") === val
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Container Width
                </label>
                <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg">
                  {(["full", "contained", "narrow"] as StudioContainerWidth[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onUpdateStyle(block.id, { containerWidth: w })}
                      className={`py-1 rounded text-xs font-semibold capitalize cursor-pointer ${
                        (s.containerWidth || "full") === w
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Vertical Padding
                </label>
                <div className="grid grid-cols-5 gap-1 bg-slate-100 p-1 rounded-lg">
                  {(["none", "sm", "md", "lg", "xl"] as StudioPaddingSize[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => onUpdateStyle(block.id, { paddingY: p })}
                      className={`py-1 rounded text-[11px] font-bold uppercase cursor-pointer ${
                        (s.paddingY || "none") === p
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {p === "none" ? "0" : p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Corners
                  </label>
                  <select
                    value={s.borderRadius || "0px"}
                    onChange={(e) =>
                      onUpdateStyle(block.id, { borderRadius: e.target.value as StudioRadius })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="0px">Sharp (0px)</option>
                    <option value="8px">Subtle (8px)</option>
                    <option value="16px">Rounded (16px)</option>
                    <option value="24px">Pill Card (24px)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Shadow
                  </label>
                  <select
                    value={s.shadow || "none"}
                    onChange={(e) =>
                      onUpdateStyle(block.id, { shadow: e.target.value as StudioShadow })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="none">Flat</option>
                    <option value="sm">Soft</option>
                    <option value="md">Elevated</option>
                    <option value="lg">Floating</option>
                  </select>
                </div>
              </div>

              {/* Grid Columns & Element Styles */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Grid Columns (Desktop)
                </label>
                <div className="grid grid-cols-5 gap-1 bg-slate-100 p-1 rounded-lg">
                  {([undefined, 2, 3, 4, 5] as const).map((cols) => (
                    <button
                      key={String(cols ?? "auto")}
                      type="button"
                      onClick={() => onUpdateStyle(block.id, { gridColumns: cols })}
                      className={`py-1 rounded text-[11px] font-bold cursor-pointer ${
                        s.gridColumns === cols
                          ? "bg-white text-slate-900 shadow-2xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {cols ?? "Auto"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Card Surface
                  </label>
                  <select
                    value={s.cardStyle || "default"}
                    onChange={(e) =>
                      onUpdateStyle(block.id, { cardStyle: e.target.value as StudioCardStyle })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="default">Default</option>
                    <option value="bordered">Bordered</option>
                    <option value="elevated">Elevated</option>
                    <option value="glass">Glass</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Button Style
                  </label>
                  <select
                    value={s.buttonStyle || "solid"}
                    onChange={(e) =>
                      onUpdateStyle(block.id, { buttonStyle: e.target.value as StudioButtonStyle })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs bg-white"
                  >
                    <option value="solid">Solid</option>
                    <option value="outline">Outline</option>
                    <option value="pill">Pill</option>
                  </select>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Layer Label (Studio Only)
              </label>
              <input
                type="text"
                value={block.label}
                onChange={(e) => onUpdateBlock(block.id, { label: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              />
            </div>

            {(block.type === "featured" ||
              block.type === "grocery-essentials" ||
              block.type === "b2b-catalog" ||
              block.type === "categories") && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Section Heading Override
                  </label>
                  <input
                    type="text"
                    value={block.headerTitle || ""}
                    onChange={(e) => onUpdateBlock(block.id, { headerTitle: e.target.value })}
                    placeholder="e.g. Featured Collections"
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Section Subtitle Override
                  </label>
                  <input
                    type="text"
                    value={block.headerSubtitle || ""}
                    onChange={(e) => onUpdateBlock(block.id, { headerSubtitle: e.target.value })}
                    placeholder="Optional subheading"
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </>
            )}

            {block.type === "custom-banner" && block.customBanner && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Custom Promo Content
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Badge</label>
                  <input
                    type="text"
                    value={block.customBanner.badge || ""}
                    onChange={(e) =>
                      onUpdateBlock(block.id, {
                        customBanner: { ...block.customBanner!, badge: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Headline</label>
                  <input
                    type="text"
                    value={block.customBanner.heading}
                    onChange={(e) =>
                      onUpdateBlock(block.id, {
                        customBanner: { ...block.customBanner!, heading: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Subheading</label>
                  <textarea
                    rows={3}
                    value={block.customBanner.subheading || ""}
                    onChange={(e) =>
                      onUpdateBlock(block.id, {
                        customBanner: { ...block.customBanner!, subheading: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">CTA Text</label>
                    <input
                      type="text"
                      value={block.customBanner.ctaLabel || ""}
                      onChange={(e) =>
                        onUpdateBlock(block.id, {
                          customBanner: { ...block.customBanner!, ctaLabel: e.target.value },
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">CTA Link</label>
                    <input
                      type="text"
                      value={block.customBanner.ctaHref || ""}
                      onChange={(e) =>
                        onUpdateBlock(block.id, {
                          customBanner: { ...block.customBanner!, ctaHref: e.target.value },
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      Background Image (optional)
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>Upload</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          if (file.size >= 1024 * 1024) {
                            toast.error("Please select an image smaller than 1 MB");
                            return;
                          }
                          const toastId = toast.loading("Uploading banner image...");
                          try {
                            const fd = new FormData();
                            fd.append("image", file);
                            fd.append("folder", "studio");
                            const { data } = await api.post("/admin/upload-image", fd, {
                              headers: { "Content-Type": "multipart/form-data" },
                            });
                            onUpdateBlock(block.id, {
                              customBanner: { ...block.customBanner!, imageUrl: data.url },
                            });
                            toast.success("Banner image uploaded", { id: toastId });
                          } catch (err: any) {
                            toast.error(err?.response?.data?.message || "Image upload failed", { id: toastId });
                          }
                        }}
                      />
                    </label>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={block.customBanner.imageUrl || ""}
                      onChange={(e) =>
                        onUpdateBlock(block.id, {
                          customBanner: { ...block.customBanner!, imageUrl: e.target.value },
                        })
                      }
                      placeholder="https://... or click Upload"
                      className="flex-1 min-w-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    {block.customBanner.imageUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBlock(block.id, {
                            customBanner: { ...block.customBanner!, imageUrl: "" },
                          })
                        }
                        title="Clear image"
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {block.type === "trust-strip" && block.trustStrip && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Trust Badges ({block.trustStrip.items.length})
                </p>
                {block.trustStrip.items.map((item, idx) => (
                  <div key={idx} className="rounded-lg border border-slate-200 p-2.5 space-y-1.5 bg-slate-50/50">
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => {
                        const next = [...block.trustStrip!.items];
                        next[idx] = { ...item, title: e.target.value };
                        onUpdateBlock(block.id, { trustStrip: { items: next } });
                      }}
                      className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs font-semibold"
                    />
                    <input
                      type="text"
                      value={item.subtitle}
                      onChange={(e) => {
                        const next = [...block.trustStrip!.items];
                        next[idx] = { ...item, subtitle: e.target.value };
                        onUpdateBlock(block.id, { trustStrip: { items: next } });
                      }}
                      className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-[11px]"
                    />
                  </div>
                ))}
              </div>
            )}

            {block.type === "freeform-section" && block.freeform && (() => {
              const ff = block.freeform;
              const targetColCount: Record<StudioColumnSplit, number> = {
                "1-col": 1,
                "2-col-equal": 2,
                "2-col-40-60": 2,
                "2-col-60-40": 2,
                "3-col": 3,
                "4-col": 4,
              };

              const handleChangeSplit = (nextSplit: StudioColumnSplit) => {
                const needed = targetColCount[nextSplit];
                const nextCols = [...ff.columns];
                while (nextCols.length < needed) {
                  nextCols.push({ id: `col-${nextCols.length + 1}`, elements: [] });
                }
                if (nextCols.length > needed) {
                  const overflow = nextCols.slice(needed).flatMap((c) => c.elements);
                  nextCols.length = needed;
                  nextCols[needed - 1] = {
                    ...nextCols[needed - 1],
                    elements: [...nextCols[needed - 1].elements, ...overflow],
                  };
                }
                onUpdateBlock(block.id, {
                  freeform: { ...ff, columnLayout: nextSplit, columns: nextCols },
                });
              };

              const activeElInfo = (() => {
                if (selectedElement) {
                  const col = ff.columns.find((c) => c.id === selectedElement.columnId);
                  const el = col?.elements.find((e) => e.id === selectedElement.elementId);
                  if (col && el) return { col, el };
                }
                for (const col of ff.columns) {
                  if (col.elements.length > 0) return { col, el: col.elements[0] };
                }
                return null;
              })();

              const updateEl = (colId: string, elId: string, patch: Partial<StudioElement>) => {
                const nextCols = ff.columns.map((c) =>
                  c.id === colId
                    ? {
                        ...c,
                        elements: c.elements.map((e) =>
                          e.id === elId ? { ...e, ...patch, style: { ...e.style, ...(patch.style || {}) } } : e
                        ),
                      }
                    : c
                );
                onUpdateBlock(block.id, { freeform: { ...ff, columns: nextCols } });
              };

              return (
                <div className="space-y-4 pt-2 border-t border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600">
                    Column Layout & Spacing
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: "1-col", label: "1 Col" },
                        { id: "2-col-equal", label: "50 / 50" },
                        { id: "2-col-40-60", label: "40 / 60" },
                        { id: "2-col-60-40", label: "60 / 40" },
                        { id: "3-col", label: "3 Cols" },
                        { id: "4-col", label: "4 Cols" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleChangeSplit(opt.id)}
                        className={`py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                          ff.columnLayout === opt.id
                            ? "border-violet-600 bg-violet-50 text-violet-800"
                            : "border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-0.5">
                      <span className="font-semibold text-slate-700">Column Gap</span>
                      <span className="font-mono text-slate-500">{ff.gapPx ?? 24}px</span>
                    </div>
                    <input
                      type="range"
                      min={8}
                      max={64}
                      value={ff.gapPx ?? 24}
                      onChange={(e) =>
                        onUpdateBlock(block.id, {
                          freeform: { ...ff, gapPx: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-violet-600 cursor-pointer"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Vertical Align
                    </label>
                    <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg">
                      {(["start", "center", "end"] as const).map((va) => (
                        <button
                          key={va}
                          type="button"
                          onClick={() =>
                            onUpdateBlock(block.id, { freeform: { ...ff, verticalAlign: va } })
                          }
                          className={`py-1 rounded text-[11px] font-semibold capitalize cursor-pointer ${
                            (ff.verticalAlign || "start") === va
                              ? "bg-white text-slate-900 shadow-2xs"
                              : "text-slate-500"
                          }`}
                        >
                          {va}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Element Selector List */}
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Section Elements
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {ff.columns.map((col, cIdx) =>
                        col.elements.map((el) => {
                          const isCurrent = activeElInfo?.el.id === el.id;
                          return (
                            <button
                              key={el.id}
                              type="button"
                              onClick={() => onSelectElement?.(col.id, el.id)}
                              className={`px-2 py-1 rounded-md border text-[10px] font-bold uppercase cursor-pointer ${
                                isCurrent
                                  ? "border-violet-600 bg-violet-600 text-white"
                                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-violet-300"
                              }`}
                            >
                              C{cIdx + 1}: {el.type}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Selected Element Editor */}
                  {activeElInfo && (
                    <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-3 space-y-2.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-violet-800">
                        Editing: {activeElInfo.el.type}
                      </p>

                      {(activeElInfo.el.type === "heading" ||
                        activeElInfo.el.type === "text" ||
                        activeElInfo.el.type === "badge" ||
                        activeElInfo.el.type === "button" ||
                        activeElInfo.el.type === "timer") && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Text
                          </label>
                          <input
                            type="text"
                            value={activeElInfo.el.text || ""}
                            onChange={(e) =>
                              updateEl(activeElInfo.col.id, activeElInfo.el.id, {
                                text: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      )}

                      {activeElInfo.el.type === "button" && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Button Link
                          </label>
                          <input
                            type="text"
                            value={activeElInfo.el.href || "/products"}
                            onChange={(e) =>
                              updateEl(activeElInfo.col.id, activeElInfo.el.id, {
                                href: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      )}

                      {activeElInfo.el.type === "image" && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-semibold text-slate-700">
                              Image URL
                            </label>
                            <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 cursor-pointer">
                              <Upload className="w-3 h-3" />
                              <span>Upload</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = "";
                                  if (!file) return;
                                  if (file.size >= 1024 * 1024) {
                                    toast.error("Please select an image smaller than 1 MB");
                                    return;
                                  }
                                  const tid = toast.loading("Uploading image...");
                                  try {
                                    const fd = new FormData();
                                    fd.append("image", file);
                                    fd.append("folder", "studio");
                                    const { data } = await api.post("/admin/upload-image", fd, {
                                      headers: { "Content-Type": "multipart/form-data" },
                                    });
                                    updateEl(activeElInfo.col.id, activeElInfo.el.id, {
                                      url: data.url,
                                    });
                                    toast.success("Uploaded", { id: tid });
                                  } catch {
                                    toast.error("Upload failed", { id: tid });
                                  }
                                }}
                              />
                            </label>
                          </div>
                          <input
                            type="text"
                            value={activeElInfo.el.url || ""}
                            onChange={(e) =>
                              updateEl(activeElInfo.col.id, activeElInfo.el.id, {
                                url: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <select
                            value={activeElInfo.el.aspectRatio || "16/9"}
                            onChange={(e) =>
                              updateEl(activeElInfo.col.id, activeElInfo.el.id, {
                                aspectRatio: e.target.value as any,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="auto">Natural Ratio</option>
                            <option value="16/9">Widescreen (16:9)</option>
                            <option value="4/3">Standard (4:3)</option>
                            <option value="1/1">Square (1:1)</option>
                            <option value="3/4">Portrait (3:4)</option>
                          </select>
                        </div>
                      )}

                      {activeElInfo.el.type === "timer" && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Countdown Target
                          </label>
                          <input
                            type="datetime-local"
                            value={activeElInfo.el.endDateIso || ""}
                            onChange={(e) =>
                              updateEl(activeElInfo.col.id, activeElInfo.el.id, {
                                endDateIso: e.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      )}

                      {activeElInfo.el.type === "spacer" && (
                        <div>
                          <div className="flex justify-between text-[11px] mb-0.5">
                            <span className="font-semibold text-slate-700">Height</span>
                            <span className="font-mono">{activeElInfo.el.heightPx ?? 28}px</span>
                          </div>
                          <input
                            type="range"
                            min={8}
                            max={120}
                            value={activeElInfo.el.heightPx ?? 28}
                            onChange={(e) =>
                              updateEl(activeElInfo.col.id, activeElInfo.el.id, {
                                heightPx: Number(e.target.value),
                              })
                            }
                            className="w-full accent-violet-600 cursor-pointer"
                          />
                        </div>
                      )}

                      {(activeElInfo.el.type === "heading" || activeElInfo.el.type === "text") && (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Size (px)
                            </label>
                            <input
                              type="number"
                              min={12}
                              max={72}
                              value={activeElInfo.el.style?.fontSizePx ?? (activeElInfo.el.type === "heading" ? 32 : 15)}
                              onChange={(e) =>
                                updateEl(activeElInfo.col.id, activeElInfo.el.id, {
                                  style: { fontSizePx: Number(e.target.value) },
                                })
                              }
                              className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Color
                            </label>
                            <input
                              type="color"
                              value={activeElInfo.el.style?.color || s.textColor || "#0f172a"}
                              onChange={(e) =>
                                updateEl(activeElInfo.col.id, activeElInfo.el.id, {
                                  style: { color: e.target.value },
                                })
                              }
                              className="w-full h-7 rounded border border-slate-200 cursor-pointer"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {onOpenLegacyTab &&
              block.type !== "custom-banner" &&
              block.type !== "trust-strip" &&
              block.type !== "freeform-section" && (
                <button
                  type="button"
                  onClick={() => onOpenLegacyTab(block.type)}
                  className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100 px-3 py-2 text-xs font-semibold text-indigo-700 cursor-pointer transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Edit Section Content & Media</span>
                </button>
              )}

            {/* Duplicate & Remove Section Actions */}
            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onDuplicateBlock(block.id)}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate</span>
              </button>
              <button
                type="button"
                onClick={() => onDeleteBlock(block.id)}
                disabled={totalBlocks <= 1}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SectionStyleInspector;
