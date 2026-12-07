// frontend/src/components/UiUxStudioRuntime.tsx
// Applies Beta Multi-Page UI/UX Manager global design tokens and per-page custom sections
// ONLY when betaEnabled is true on the store OR when framed inside UI/UX Manager live preview.

import React, { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { getUiUxPreviewThemeLayout, isUiUxStudioPreview } from "../utils/preview";
import { useUiUxDesign } from "../context/UiUxDesignContext";
import { bindUiUxCanvasSelection, resolveUiUxPageId } from "../utils/uiUxHomepageCanvas";
import { ensureStudioFontsLoaded } from "../types/homepageStudio";
import { StudioSectionWrapper } from "./StudioSectionWrapper";
import FreeformSectionView from "./FreeformSectionView";

export const UiUxStudioRuntime: React.FC<{ position?: "top" | "bottom"; fixedHeader?: boolean }> = ({
  position = "bottom",
  fixedHeader = false,
}) => {
  const { pathname } = useLocation();
  const activeDoc = useUiUxDesign();
  const pageId = resolveUiUxPageId(pathname);
  const pageCfg = activeDoc?.pages?.[pageId];
  const canSelectInPreview = isUiUxStudioPreview() && !getUiUxPreviewThemeLayout();

  useEffect(() => {
    if (position === "top" && canSelectInPreview) {
      return bindUiUxCanvasSelection(pageId);
    }
  }, [position, canSelectInPreview, pageId, pathname]);

  // Apply global tokens + variant attributes only on the top instance
  useEffect(() => {
    const root = document.documentElement;
    if (position !== "top" || !activeDoc) return;
    const g = activeDoc.globalTokens;
    root.style.setProperty("--theme-primary", g.primaryColor);
    root.style.setProperty("--theme-primary-ink", g.primaryInk);
    root.style.setProperty("--theme-accent", g.accentColor);
    root.style.setProperty("--theme-surface", g.surfaceColor);
    root.style.setProperty("--theme-surface-alt", g.surfaceAltColor);
    root.style.setProperty("--theme-ink", g.inkColor);
    root.style.setProperty("--theme-body", g.mutedInkColor);
    root.style.setProperty("--theme-font-heading", g.headingFont);
    root.style.setProperty("--theme-font-body", g.bodyFont);
    root.style.setProperty("--theme-radius", `${g.borderRadiusPx}px`);
    root.setAttribute("data-uiux-page", pageId);
    root.setAttribute("data-uiux-variant", pageCfg?.layoutVariant || "default");
    root.setAttribute("data-uiux-card", g.cardStyle);
    root.setAttribute("data-uiux-btn", g.buttonStyle);
    ensureStudioFontsLoaded([g.headingFont, g.bodyFont]);
  }, [position, activeDoc, pageId, pageCfg?.layoutVariant]);

  if (!activeDoc || !pageCfg) return null;

  if (position === "top") {
    return (
      <>
        <style>{`
          [data-uiux-btn="pill"] button[class*="rounded-"] { border-radius: 9999px !important; }
          [data-uiux-btn="outline"] button[style*="background"] { background: transparent !important; color: var(--theme-primary) !important; border: 1.5px solid var(--theme-primary) !important; }
          [data-uiux-card="elevated"] .grid > div { box-shadow: 0 12px 28px -8px rgba(15,23,42,0.12) !important; }
          [data-uiux-card="bordered"] .grid > div { border: 1.5px solid var(--theme-primary, #cbd5e1) !important; box-shadow: none !important; }
        `}</style>
        {pageCfg.promoBannerText?.trim() && (
          <div
            data-uiux-edit-section={canSelectInPreview ? "page-promo" : undefined}
            style={{
              backgroundColor: pageCfg.promoBannerBg || activeDoc.globalTokens.primaryColor,
              color: pageCfg.promoBannerInk || activeDoc.globalTokens.primaryInk,
              top: fixedHeader ? "var(--app-header-h, 7rem)" : undefined,
            }}
            className="relative w-full py-2 px-4 text-center text-xs font-bold tracking-wide"
          >
            {pageCfg.promoBannerText}
          </div>
        )}
      </>
    );
  }

  const customSections = pageCfg.customSections || [];
  if (customSections.length === 0) return null;

  return (
    <div className="w-full">
      {customSections.map((block) => (
        <StudioSectionWrapper key={block.id} block={block} uiUxPageSection={canSelectInPreview}>
          <FreeformSectionView block={block} selectInStudioCanvas={canSelectInPreview} />
        </StudioSectionWrapper>
      ))}
    </div>
  );
};

export default UiUxStudioRuntime;
