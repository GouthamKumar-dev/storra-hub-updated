// frontend/src/components/FreeformSectionView.tsx
// Renders Canva-style modular multi-column sections with individual editable elements
// and built-in responsive & contrast guardrails.

import React, { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ArrowUp, ArrowDown, Copy, Trash2 } from "lucide-react";
import {
  clampResponsiveFontPx,
  StudioColumnSplit,
  StudioElement,
  StudioSectionBlock,
} from "../types/homepageStudio";
import { InlineEditableText, StudioBlockContext } from "./StudioSectionWrapper";

const COLUMN_SPLIT_CLASSES: Record<StudioColumnSplit, string> = {
  "1-col": "grid-cols-1",
  "2-col-equal": "grid-cols-1 md:grid-cols-2",
  "2-col-40-60": "grid-cols-1 md:grid-cols-[2fr_3fr]",
  "2-col-60-40": "grid-cols-1 md:grid-cols-[3fr_2fr]",
  "3-col": "grid-cols-1 sm:grid-cols-2 md:grid-cols-3",
  "4-col": "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
};

const ASPECT_CLASSES: Record<string, string> = {
  auto: "",
  "16/9": "aspect-video",
  "4/3": "aspect-[4/3]",
  "1/1": "aspect-square",
  "3/4": "aspect-[3/4]",
};

const CountdownBox: React.FC<{ label?: string; endDateIso?: string }> = ({ label, endDateIso }) => {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const target = endDateIso ? new Date(endDateIso).getTime() : now + 86400000;
  const diff = Math.max(0, Number.isNaN(target) ? 0 : target - now);
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  const secs = Math.floor((diff / 1000) % 60);

  return (
    <div className="inline-flex flex-col gap-1.5">
      {label && <span className="text-[11px] font-bold uppercase tracking-wider opacity-75">{label}</span>}
      <div className="inline-flex items-center gap-2">
        {[
          { val: days, unit: "Days" },
          { val: hours, unit: "Hrs" },
          { val: mins, unit: "Min" },
          { val: secs, unit: "Sec" },
        ].map((item) => (
          <div
            key={item.unit}
            style={{
              backgroundColor: "var(--theme-surface-alt, #f1f5f9)",
              color: "var(--theme-ink, #0f172a)",
            }}
            className="min-w-[46px] rounded-xl border border-current/10 px-2.5 py-1.5 text-center"
          >
            <p className="text-base font-black leading-none">{String(item.val).padStart(2, "0")}</p>
            <p className="text-[9px] font-semibold uppercase opacity-65 mt-0.5">{item.unit}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export const FreeformSectionView: React.FC<{
  block: StudioSectionBlock;
  selectInStudioCanvas?: boolean;
}> = ({ block, selectInStudioCanvas = false }) => {
  const { isPreview, postInlineEdit } = useContext(StudioBlockContext);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);

  const freeform = block.freeform;
  if (!freeform) return null;

  const s = block.style || {};
  const splitClass = COLUMN_SPLIT_CLASSES[freeform.columnLayout || "1-col"];
  const alignItemsClass =
    freeform.verticalAlign === "center"
      ? "items-center"
      : freeform.verticalAlign === "end"
        ? "items-end"
        : "items-start";

  const updateColumnElements = (colId: string, updater: (els: StudioElement[]) => StudioElement[]) => {
    const nextCols = freeform.columns.map((c) =>
      c.id === colId ? { ...c, elements: updater(c.elements) } : c
    );
    postInlineEdit({ freeform: { ...freeform, columns: nextCols } });
  };

  const notifyElementSelect = (colId: string, elId: string) => {
    setSelectedElId(elId);
    try {
      window.parent.postMessage(
        { type: "STORRA_STUDIO_SELECT_ELEMENT", sectionId: block.id, columnId: colId, elementId: elId },
        window.location.origin
      );
    } catch {}
  };

  const renderElement = (colId: string, el: StudioElement, elIdx: number, totalEls: number) => {
    const es = el.style || {};
    const alignClass =
      es.textAlign === "center" ? "text-center" : es.textAlign === "right" ? "text-right" : "text-left";

    const commitText = (next: string) => {
      updateColumnElements(colId, (els) =>
        els.map((item) => (item.id === el.id ? { ...item, text: next } : item))
      );
    };

    let inner: React.ReactNode = null;

    switch (el.type) {
      case "heading":
        inner = (
          <InlineEditableText
            as="h2"
            value={el.text || "Section Heading"}
            onCommit={commitText}
            style={{
              color: es.color || s.textColor || "var(--theme-ink, inherit)",
              fontFamily: es.fontFamily || s.fontHeading || "var(--theme-font-heading, inherit)",
              fontSize: es.fontSizePx ? clampResponsiveFontPx(es.fontSizePx, 0.6, 18) : undefined,
            }}
            className={`font-extrabold tracking-tight leading-tight block ${alignClass}`}
          />
        );
        break;

      case "text":
        inner = (
          <InlineEditableText
            as="p"
            multiline
            value={el.text || "Add your description here."}
            onCommit={commitText}
            style={{
              color: es.color || s.mutedTextColor || s.textColor || "inherit",
              fontFamily: es.fontFamily || s.fontBody || "var(--theme-font-body, inherit)",
              fontSize: es.fontSizePx ? clampResponsiveFontPx(es.fontSizePx, 0.85, 13) : undefined,
            }}
            className={`leading-relaxed opacity-90 block ${alignClass}`}
          />
        );
        break;

      case "badge":
        inner = (
          <div className={alignClass}>
            <InlineEditableText
              value={el.text || "HIGHLIGHT"}
              onCommit={commitText}
              style={{
                backgroundColor: es.backgroundColor || "var(--theme-surface-alt, #eef2ff)",
                color: es.color || s.accentColor || "var(--theme-primary, #4338ca)",
                borderRadius: es.borderRadius || "9999px",
              }}
              className="inline-flex items-center px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider"
            />
          </div>
        );
        break;

      case "image": {
        const aspectCls = ASPECT_CLASSES[el.aspectRatio || "16/9"] || "";
        inner = (
          <div
            style={{ borderRadius: es.borderRadius || s.borderRadius || "16px" }}
            className={`w-full overflow-hidden bg-slate-100 ${aspectCls}`}
          >
            {el.url ? (
              <img
                src={el.url}
                alt={el.alt || "Visual"}
                className={`w-full h-full ${el.objectFit === "contain" ? "object-contain" : "object-cover"}`}
              />
            ) : (
              <div className="w-full h-44 flex items-center justify-center text-xs text-slate-400">
                Add Image in Inspector
              </div>
            )}
          </div>
        );
        break;
      }

      case "button": {
        const variant = el.variant || s.buttonStyle || "solid";
        const bg = es.backgroundColor || s.accentColor || "var(--theme-primary, #0f172a)";
        const ink = es.color || s.accentTextColor || "var(--theme-primary-ink, #ffffff)";
        inner = (
          <div className={alignClass}>
            <Link
              to={el.href || "/products"}
              style={
                variant === "outline"
                  ? { color: bg, borderColor: bg, borderWidth: "1.5px", borderStyle: "solid" }
                  : { backgroundColor: bg, color: ink }
              }
              className={`inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-sm font-bold shadow-xs hover:brightness-95 transition-all ${
                variant === "pill" ? "rounded-full" : "rounded-xl"
              }`}
            >
              <InlineEditableText value={el.text || "Shop Now"} onCommit={commitText} />
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        );
        break;
      }

      case "timer":
        inner = (
          <div className={alignClass}>
            <CountdownBox label={el.text} endDateIso={el.endDateIso} />
          </div>
        );
        break;

      case "divider":
        inner = (
          <hr
            style={{ borderColor: es.color || "currentColor", borderTopWidth: `${el.heightPx || 1}px` }}
            className="opacity-15 my-1"
          />
        );
        break;

      case "spacer":
        inner = (
          <div
            style={{ height: `${Math.max(8, Math.min(140, el.heightPx || 28))}px` }}
            className={isPreview ? "border border-dashed border-slate-300/60 rounded flex items-center justify-center text-[10px] text-slate-400" : ""}
          >
            {isPreview ? `Spacer (${el.heightPx || 28}px)` : null}
          </div>
        );
        break;
    }

    if (!isPreview) {
      return (
        <div
          key={el.id}
          data-uiux-edit-section={selectInStudioCanvas ? "page-element" : undefined}
          data-uiux-section-id={selectInStudioCanvas ? block.id : undefined}
          data-uiux-column-id={selectInStudioCanvas ? colId : undefined}
          data-uiux-element-id={selectInStudioCanvas ? el.id : undefined}
          data-uiux-edit-label={selectInStudioCanvas ? el.type.charAt(0).toUpperCase() + el.type.slice(1) : undefined}
        >
          {inner}
        </div>
      );
    }

    const isElSelected = selectedElId === el.id;
    return (
      <div
        key={el.id}
        onClick={(e) => {
          e.stopPropagation();
          notifyElementSelect(colId, el.id);
        }}
        className={`relative rounded-lg transition-all ${
          isElSelected
            ? "ring-2 ring-violet-500 ring-offset-2"
            : "hover:ring-1 hover:ring-violet-400/70"
        }`}
      >
        {isElSelected && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute -top-3 right-1 z-30 inline-flex items-center gap-0.5 rounded-full bg-violet-600 text-white px-1.5 py-0.5 shadow-md text-[10px]"
          >
            <button
              type="button"
              disabled={elIdx === 0}
              onClick={() =>
                updateColumnElements(colId, (els) => {
                  const copy = [...els];
                  if (elIdx > 0) [copy[elIdx - 1], copy[elIdx]] = [copy[elIdx], copy[elIdx - 1]];
                  return copy;
                })
              }
              className="p-0.5 hover:bg-violet-500 rounded-full disabled:opacity-35 cursor-pointer"
              title="Move Element Up"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={elIdx >= totalEls - 1}
              onClick={() =>
                updateColumnElements(colId, (els) => {
                  const copy = [...els];
                  if (elIdx < copy.length - 1)
                    [copy[elIdx + 1], copy[elIdx]] = [copy[elIdx], copy[elIdx + 1]];
                  return copy;
                })
              }
              className="p-0.5 hover:bg-violet-500 rounded-full disabled:opacity-35 cursor-pointer"
              title="Move Element Down"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() =>
                updateColumnElements(colId, (els) => {
                  const clone: StudioElement = {
                    ...JSON.parse(JSON.stringify(el)),
                    id: `el-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
                  };
                  const copy = [...els];
                  copy.splice(elIdx + 1, 0, clone);
                  return copy;
                })
              }
              className="p-0.5 hover:bg-violet-500 rounded-full cursor-pointer"
              title="Duplicate Element"
            >
              <Copy className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() =>
                updateColumnElements(colId, (els) => els.filter((item) => item.id !== el.id))
              }
              className="p-0.5 hover:bg-rose-500 rounded-full cursor-pointer"
              title="Delete Element"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
        {inner}
      </div>
    );
  };

  return (
    <div
      style={{ gap: `${Math.max(8, Math.min(64, freeform.gapPx ?? 24))}px` }}
      className={`grid ${splitClass} ${alignItemsClass} w-full`}
    >
      {freeform.columns.map((col, colIdx) => (
        <div key={col.id} className="space-y-4 min-w-0">
          {col.elements.length === 0 && isPreview ? (
            <div className="rounded-xl border-2 border-dashed border-slate-300/80 py-8 px-4 text-center text-xs text-slate-400">
              Column {colIdx + 1} — Add elements from the left rail
            </div>
          ) : (
            col.elements.map((el, idx) => renderElement(col.id, el, idx, col.elements.length))
          )}
        </div>
      ))}
    </div>
  );
};

export default FreeformSectionView;
