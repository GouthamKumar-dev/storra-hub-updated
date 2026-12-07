// frontend/src/components/StudioSectionWrapper.tsx
// Renders per-section Canva-style design overrides (scoped CSS tokens, fonts, alignment, spacing)
// plus native Custom Promo Banner and Trust Value Strip section types & live preview selection ring.

import React, { createContext, useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { isUiUxStudioPreview } from "../utils/preview";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Headphones,
  ShieldCheck,
  Sparkles,
  Trash2,
  Truck,
  Zap,
} from "lucide-react";
import {
  ensureStudioFontsLoaded,
  StudioContainerWidth,
  StudioHeadingScale,
  StudioPaddingSize,
  StudioSectionBlock,
  StudioShadow,
} from "../types/homepageStudio";

const PADDING_CLASSES: Record<StudioPaddingSize, string> = {
  none: "py-0",
  sm: "py-4 sm:py-6",
  md: "py-8 sm:py-12",
  lg: "py-12 sm:py-16",
  xl: "py-16 sm:py-24",
};

const WIDTH_CLASSES: Record<StudioContainerWidth, string> = {
  full: "w-full",
  contained: "max-w-7xl mx-auto px-4",
  narrow: "max-w-4xl mx-auto px-4",
};

const HEADING_SIZE_CLASSES: Record<StudioHeadingScale, string> = {
  sm: "text-xl sm:text-2xl",
  md: "text-2xl sm:text-3xl",
  lg: "text-3xl sm:text-4xl",
  xl: "text-4xl sm:text-5xl",
};

const SHADOW_CLASSES: Record<StudioShadow, string> = {
  none: "",
  sm: "shadow-xs",
  md: "shadow-md",
  lg: "shadow-xl",
};

const TRUST_ICONS = {
  shield: ShieldCheck,
  truck: Truck,
  sparkles: Sparkles,
  headphones: Headphones,
  zap: Zap,
};

interface StudioBlockContextValue {
  isPreview: boolean;
  blockId: string;
  postInlineEdit: (patch: Partial<StudioSectionBlock>) => void;
}

export const StudioBlockContext = createContext<StudioBlockContextValue>({
  isPreview: false,
  blockId: "",
  postInlineEdit: () => {},
});

export const InlineEditableText: React.FC<{
  value: string;
  onCommit: (next: string) => void;
  className?: string;
  style?: React.CSSProperties;
  multiline?: boolean;
  as?: "span" | "h2" | "h4" | "p";
}> = ({ value, onCommit, className = "", style, multiline = false, as = "span" }) => {
  const { isPreview } = useContext(StudioBlockContext);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  if (!isPreview) {
    const Tag = as;
    return (
      <Tag style={style} className={className}>
        {value}
      </Tag>
    );
  }

  if (editing) {
    const commit = () => {
      setEditing(false);
      if (draft !== value) onCommit(draft);
    };
    if (multiline) {
      return (
        <textarea
          autoFocus
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setDraft(value);
              setEditing(false);
            }
          }}
          onClick={(e) => e.stopPropagation()}
          style={style}
          className={`${className} w-full bg-white/95 text-slate-900 rounded px-2 py-1 ring-2 ring-blue-500 focus:outline-hidden`}
        />
      );
    }
    return (
      <input
        autoFocus
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setDraft(value);
            setEditing(false);
          }
        }}
        onClick={(e) => e.stopPropagation()}
        style={style}
        className={`${className} bg-white/95 text-slate-900 rounded px-2 py-0.5 ring-2 ring-blue-500 focus:outline-hidden`}
      />
    );
  }

  const Tag = as;
  return (
    <Tag
      style={style}
      title="Double-click to edit text inline"
      onDoubleClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setEditing(true);
      }}
      className={`${className} hover:outline hover:outline-1 hover:outline-dashed hover:outline-blue-400/80 rounded-xs cursor-text`}
    >
      {value}
    </Tag>
  );
};

interface StudioSectionWrapperProps {
  block: StudioSectionBlock;
  homeOrderBlock?: boolean;
  uiUxPageSection?: boolean;
  isPreview?: boolean;
  isSelected?: boolean;
  onSelect?: (sectionId: string) => void;
  anchorId?: string;
  children?: React.ReactNode;
}

export const StudioSectionWrapper: React.FC<StudioSectionWrapperProps> = ({
  block,
  homeOrderBlock = false,
  uiUxPageSection = false,
  isPreview = false,
  isSelected = false,
  onSelect,
  anchorId,
  children,
}) => {
  const s = block.style || {};
  const hasLegacyEditorControls = isPreview && !isUiUxStudioPreview();

  useEffect(() => {
    ensureStudioFontsLoaded([s.fontHeading, s.fontBody]);
  }, [s.fontHeading, s.fontBody]);

  if (!block.visible && !isPreview) return null;

  const scopedCssVars: Record<string, string | number | undefined> = {
    backgroundColor: s.backgroundColor || undefined,
    backgroundImage: s.backgroundGradient || undefined,
    color: s.textColor || undefined,
    textAlign: s.textAlign || undefined,
    fontFamily: s.fontBody || undefined,
    borderRadius: s.borderRadius || undefined,
  };

  if (s.backgroundColor) scopedCssVars["--theme-surface"] = s.backgroundColor;
  if (s.textColor) scopedCssVars["--theme-ink"] = s.textColor;
  if (s.mutedTextColor) scopedCssVars["--theme-body"] = s.mutedTextColor;
  if (s.accentColor) scopedCssVars["--theme-primary"] = s.accentColor;
  if (s.accentTextColor) scopedCssVars["--theme-primary-ink"] = s.accentTextColor;
  if (s.fontHeading) scopedCssVars["--theme-font-heading"] = s.fontHeading;
  if (s.fontBody) scopedCssVars["--theme-font-body"] = s.fontBody;
  if (s.borderRadius) scopedCssVars["--theme-radius"] = s.borderRadius;
  if (s.headingFontSizePx) scopedCssVars["--studio-h-size"] = `${s.headingFontSizePx}px`;
  if (s.letterSpacingEm !== undefined) scopedCssVars["--studio-h-track"] = `${s.letterSpacingEm}em`;
  if (s.bodyFontSizePx) scopedCssVars.fontSize = `${s.bodyFontSizePx}px`;

  const headingFontClass = s.fontHeading
    ? "[&_h1]:[font-family:var(--theme-font-heading)] [&_h2]:[font-family:var(--theme-font-heading)]"
    : "";
  const headingSizeClass = s.headingFontSizePx
    ? "[&_h1]:!text-[length:var(--studio-h-size)] [&_h2]:!text-[length:var(--studio-h-size)]"
    : "";
  const letterSpacingClass =
    s.letterSpacingEm !== undefined
      ? "[&_h1]:!tracking-[var(--studio-h-track)] [&_h2]:!tracking-[var(--studio-h-track)]"
      : "";

  const padClass = PADDING_CLASSES[s.paddingY || "none"];
  const widthClass = WIDTH_CLASSES[s.containerWidth || "full"];
  const shadowClass = SHADOW_CLASSES[s.shadow || "none"];

  const postAction = (action: "move-up" | "move-down" | "duplicate" | "toggle-visible" | "delete") => {
    try {
      window.parent.postMessage(
        { type: "STORRA_STUDIO_ACTION", sectionId: block.id, action },
        window.location.origin
      );
    } catch {}
  };

  const postInlineEdit = (patch: Partial<StudioSectionBlock>) => {
    try {
      window.parent.postMessage(
        { type: "STORRA_STUDIO_INLINE_EDIT", sectionId: block.id, patch },
        window.location.origin
      );
    } catch {}
  };

  return (
    <StudioBlockContext.Provider value={{ isPreview: hasLegacyEditorControls, blockId: block.id, postInlineEdit }}>
      <section
        id={anchorId}
        data-studio-section-id={block.id}
        data-studio-type={block.type}
        data-uiux-home-order-block={homeOrderBlock && block.visible ? block.label : undefined}
        data-uiux-edit-section={uiUxPageSection ? "page-section" : undefined}
        data-uiux-section-id={uiUxPageSection ? block.id : undefined}
        data-uiux-edit-label={uiUxPageSection ? block.label : undefined}
        data-studio-cols={s.gridColumns || undefined}
        data-studio-card={s.cardStyle && s.cardStyle !== "default" ? s.cardStyle : undefined}
        data-studio-btn={s.buttonStyle && s.buttonStyle !== "solid" ? s.buttonStyle : undefined}
        style={scopedCssVars as React.CSSProperties}
        onClick={
          hasLegacyEditorControls
            ? (e) => {
                // Capture selection cleanly without accidentally navigating links in studio preview mode
                e.preventDefault();
                e.stopPropagation();
                onSelect?.(block.id);
              }
            : undefined
        }
        className={`group relative transition-all ${padClass} ${shadowClass} ${headingFontClass} ${headingSizeClass} ${letterSpacingClass} ${
          !block.visible && isPreview ? "opacity-40 grayscale" : ""
        } ${
          hasLegacyEditorControls
            ? isSelected
              ? "ring-2 ring-blue-600 ring-inset z-20 cursor-pointer"
              : "hover:ring-2 hover:ring-blue-400/60 hover:ring-inset cursor-pointer"
            : ""
        }`}
      >
        {(s.gridColumns || (s.cardStyle && s.cardStyle !== "default") || (s.buttonStyle && s.buttonStyle !== "solid")) && (
          <style>{`
            ${
              s.gridColumns
                ? `@media (min-width: 768px) { [data-studio-section-id="${block.id}"] .grid { grid-template-columns: repeat(${s.gridColumns}, minmax(0, 1fr)) !important; } }`
                : ""
            }
            ${
              s.cardStyle === "bordered"
                ? `[data-studio-section-id="${block.id}"] .grid > div { border: 1.5px solid var(--theme-border, #cbd5e1) !important; box-shadow: none !important; }`
                : s.cardStyle === "elevated"
                  ? `[data-studio-section-id="${block.id}"] .grid > div { box-shadow: 0 10px 25px -5px rgba(15,23,42,0.12) !important; border-color: transparent !important; }`
                  : s.cardStyle === "glass"
                    ? `[data-studio-section-id="${block.id}"] .grid > div { background: rgba(255,255,255,0.65) !important; backdrop-filter: blur(12px) !important; border: 1px solid rgba(255,255,255,0.4) !important; }`
                    : ""
            }
            ${
              s.buttonStyle === "pill"
                ? `[data-studio-section-id="${block.id}"] button, [data-studio-section-id="${block.id}"] a[class*="px-"] { border-radius: 9999px !important; }`
                : s.buttonStyle === "outline"
                  ? `[data-studio-section-id="${block.id}"] button[style*="background"] { background: transparent !important; color: var(--theme-primary, currentColor) !important; border: 1.5px solid currentColor !important; }`
                  : ""
            }
          `}</style>
        )}

        {hasLegacyEditorControls && (
          <div
            className={`pointer-events-none absolute top-2 left-3 z-30 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shadow-sm transition-opacity ${
              isSelected
                ? "bg-blue-600 text-white opacity-100"
                : "bg-slate-900/75 text-white opacity-0 group-hover:opacity-100"
            }`}
          >
            <span>{block.label}</span>
            {!block.visible && <span className="opacity-75">(Hidden)</span>}
          </div>
        )}

        {/* Floating Canva Mini-Toolbar on Selected Section */}
        {hasLegacyEditorControls && isSelected && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-2 right-3 z-40 inline-flex items-center gap-0.5 rounded-full bg-slate-900/95 text-white px-2 py-1 shadow-xl border border-slate-700"
          >
            <button
              type="button"
              title="Move Up"
              onClick={() => postAction("move-up")}
              className="p-1 rounded-full hover:bg-slate-700 cursor-pointer"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Move Down"
              onClick={() => postAction("move-down")}
              className="p-1 rounded-full hover:bg-slate-700 cursor-pointer"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Duplicate Section"
              onClick={() => postAction("duplicate")}
              className="p-1 rounded-full hover:bg-slate-700 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title={block.visible ? "Hide Section" : "Show Section"}
              onClick={() => postAction("toggle-visible")}
              className="p-1 rounded-full hover:bg-slate-700 cursor-pointer"
            >
              {block.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              title="Delete Section"
              onClick={() => postAction("delete")}
              className="p-1 rounded-full hover:bg-rose-600 text-rose-300 hover:text-white cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className={widthClass}>{children}</div>
      </section>
    </StudioBlockContext.Provider>
  );
};

export const CustomBannerBlockView: React.FC<{ block: StudioSectionBlock }> = ({ block }) => {
  const { postInlineEdit } = useContext(StudioBlockContext);
  const banner = block.customBanner;
  if (!banner) return null;
  const s = block.style || {};
  const align = s.textAlign || "center";
  const headingSize = HEADING_SIZE_CLASSES[s.headingScale || "lg"];
  const justifyClass =
    align === "center"
      ? "items-center text-center mx-auto"
      : align === "right"
        ? "items-end text-right ml-auto"
        : "items-start text-left mr-auto";

  const overlayOpacity = Math.max(0, Math.min(90, banner.overlayOpacity ?? 45)) / 100;

  return (
    <div
      data-uiux-edit-section="theme-banner"
      data-uiux-edit-item={block.id}
      style={{
        borderRadius: s.borderRadius || "16px",
        backgroundColor: s.backgroundColor || "#0f172a",
        backgroundImage: s.backgroundGradient || undefined,
      }}
      className="relative overflow-hidden px-6 py-10 sm:px-12 sm:py-16"
    >
      {banner.imageUrl && (
        <>
          <img
            src={banner.imageUrl}
            alt={banner.heading}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          />
          <div
            style={{ backgroundColor: `rgba(15, 23, 42, ${overlayOpacity})` }}
            className="absolute inset-0 pointer-events-none"
          />
        </>
      )}

      <div className={`relative z-10 max-w-2xl flex flex-col gap-3 ${justifyClass}`}>
        {banner.badge && (
          <InlineEditableText
            value={banner.badge}
            onCommit={(next) =>
              postInlineEdit({ customBanner: { ...banner, badge: next } })
            }
            style={{
              backgroundColor: s.accentColor ? `${s.accentColor}22` : "rgba(255,255,255,0.14)",
              color: s.textColor || "#ffffff",
              borderColor: s.textColor ? `${s.textColor}33` : "rgba(255,255,255,0.25)",
            }}
            className="inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest"
          />
        )}

        <InlineEditableText
          as="h2"
          value={banner.heading}
          onCommit={(next) =>
            postInlineEdit({ customBanner: { ...banner, heading: next } })
          }
          style={{
            fontFamily: s.fontHeading || "var(--theme-font-heading, inherit)",
            color: s.textColor || "#ffffff",
          }}
          className={`${headingSize} font-extrabold tracking-tight leading-tight`}
        />

        {banner.subheading && (
          <InlineEditableText
            as="p"
            multiline
            value={banner.subheading}
            onCommit={(next) =>
              postInlineEdit({ customBanner: { ...banner, subheading: next } })
            }
            style={{
              fontFamily: s.fontBody || "var(--theme-font-body, inherit)",
              color: s.mutedTextColor || s.textColor || "#e2e8f0",
            }}
            className="text-sm sm:text-base opacity-90 max-w-xl leading-relaxed"
          />
        )}

        {banner.ctaLabel && (
          <div className="pt-2">
            <Link
              to={banner.ctaHref || "/products"}
              style={{
                backgroundColor: s.accentColor || "var(--theme-primary, #ffffff)",
                color: s.accentTextColor || "var(--theme-primary-ink, #0f172a)",
                borderRadius: s.borderRadius || "var(--theme-radius, 10px)",
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold shadow-sm hover:brightness-95 transition-all"
            >
              <InlineEditableText
                value={banner.ctaLabel}
                onCommit={(next) =>
                  postInlineEdit({ customBanner: { ...banner, ctaLabel: next } })
                }
              />
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
};

export const TrustStripBlockView: React.FC<{ block: StudioSectionBlock }> = ({ block }) => {
  const { postInlineEdit } = useContext(StudioBlockContext);
  const items = block.trustStrip?.items || [];
  const s = block.style || {};
  if (items.length === 0) return null;

  return (
    <div
      style={{
        backgroundColor: s.backgroundColor || "var(--theme-surface, #ffffff)",
        borderColor: "var(--theme-border, #e2e8f0)",
        borderRadius: s.borderRadius || "var(--theme-radius, 16px)",
      }}
      className="grid grid-cols-2 md:grid-cols-4 gap-4 border p-4 shadow-xs"
    >
      {items.map((item, idx) => {
        const Icon = TRUST_ICONS[item.icon] || ShieldCheck;
        return (
          <div
            key={`${item.title}-${idx}`}
            className={`flex items-center gap-3 ${
              s.textAlign === "center" ? "flex-col text-center" : ""
            }`}
          >
            <Icon
              style={{ color: s.accentColor || "var(--theme-primary)" }}
              className="w-7 h-7 shrink-0"
            />
            <div>
              <InlineEditableText
                as="h4"
                value={item.title}
                onCommit={(next) => {
                  const updated = [...items];
                  updated[idx] = { ...item, title: next };
                  postInlineEdit({ trustStrip: { items: updated } });
                }}
                style={{
                  color: s.textColor || "var(--theme-ink, #0f172a)",
                  fontFamily: s.fontHeading || "var(--theme-font-heading, inherit)",
                }}
                className="text-xs font-bold block"
              />
              <InlineEditableText
                as="p"
                value={item.subtitle}
                onCommit={(next) => {
                  const updated = [...items];
                  updated[idx] = { ...item, subtitle: next };
                  postInlineEdit({ trustStrip: { items: updated } });
                }}
                style={{
                  color: s.mutedTextColor || "var(--theme-body, #64748b)",
                  fontFamily: s.fontBody || "var(--theme-font-body, inherit)",
                }}
                className="text-[11px] block"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
