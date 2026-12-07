// frontend/src/hooks/useHomepageStudioRuntime.ts
// Resolves published homepage Studio blocks and handles instant postMessage preview sync inside Canva Studio.

import { useEffect, useMemo, useState } from "react";
import api from "../utils/api";
import { getUiUxPreviewThemeLayout, isStorefrontPreview, isUiUxStudioPreview } from "../utils/preview";
import { useUiUxDesign } from "../context/UiUxDesignContext";
import { getHomeBannerEdit, orderHomeSections } from "../types/uiUxStudio";
import {
  getDefaultStudioBlocks,
  HomepageStudioDocument,
  StudioSectionBlock,
} from "../types/homepageStudio";

const STUDIO_CACHE_KEY = "storra_homepage_studio_published_v1";

function readCachedStudio(layoutId: string): HomepageStudioDocument | null {
  try {
    const raw = localStorage.getItem(`${STUDIO_CACHE_KEY}:${layoutId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.blocks)) return parsed as HomepageStudioDocument;
  } catch {}
  return null;
}

export function useHomepageStudioRuntime(layoutId: string) {
  const isPreview = isStorefrontPreview();
  const useLegacyDraft = isPreview && !isUiUxStudioPreview();
  const uiUxDesign = useUiUxDesign();
  const archetypePreview = getUiUxPreviewThemeLayout() === layoutId;
  const [serverLayout, setServerLayout] = useState(() => ({
    id: layoutId,
    doc: archetypePreview ? null : readCachedStudio(layoutId),
  }));
  const [previewDoc, setPreviewDoc] = useState<HomepageStudioDocument | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/home-banners/homepage-config", archetypePreview ? { params: { previewThemeLayout: layoutId } } : undefined)
      .then((res) => {
        if (cancelled || (!archetypePreview && res.data?.themeLayoutId && res.data.themeLayoutId !== layoutId)) return;
        const studioCfg = res.data?.studioConfig;
        const activeDoc: HomepageStudioDocument | null = useLegacyDraft
          ? studioCfg?.draft || studioCfg?.published || null
          : studioCfg?.published || null;
        const doc = activeDoc && Array.isArray(activeDoc.blocks) ? activeDoc : null;
        setServerLayout({ id: layoutId, doc });
        if (!isPreview) {
          try {
            const key = `${STUDIO_CACHE_KEY}:${layoutId}`;
            if (doc) localStorage.setItem(key, JSON.stringify(doc));
            else localStorage.removeItem(key);
          } catch {}
        }
      })
      .catch(() => {
        // Fallback smoothly to cached or default layout blocks
      });
    return () => {
      cancelled = true;
    };
  }, [layoutId, isPreview, useLegacyDraft, archetypePreview]);

  useEffect(() => {
    if (!isPreview) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || typeof data !== "object") return;

      if (data.type === "STORRA_STUDIO_PREVIEW_LAYOUT" && data.doc?.blocks) {
        setPreviewDoc(data.doc as HomepageStudioDocument);
      }

      if (data.type === "STORRA_STUDIO_SELECT_SECTION") {
        const nextId = typeof data.sectionId === "string" ? data.sectionId : null;
        setSelectedSectionId(nextId);
        if (nextId) {
          const el = document.querySelector(`[data-studio-section-id="${nextId}"]`);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }
      }
    };

    window.addEventListener("message", onMessage);
    // Notify parent editor that the live preview canvas is ready for layout messages
    try {
      window.parent.postMessage({ type: "STORRA_STUDIO_READY" }, window.location.origin);
    } catch {}
    return () => window.removeEventListener("message", onMessage);
  }, [isPreview]);

  const blocks: StudioSectionBlock[] = useMemo(() => {
    const active = (isPreview && previewDoc) || (serverLayout.id === layoutId ? serverLayout.doc : null);
    const base = active && Array.isArray(active.blocks) && active.blocks.length > 0
      ? active.blocks
      : getDefaultStudioBlocks(layoutId);
    return orderHomeSections(base, uiUxDesign?.homeSectionOrders?.[layoutId]).map((block) => {
      if (block.type !== "custom-banner" || !block.customBanner) return block;
      const edit = getHomeBannerEdit(uiUxDesign, layoutId, block.id);
      return edit ? { ...block, customBanner: { ...block.customBanner, ...edit } } : block;
    });
  }, [isPreview, previewDoc, serverLayout, layoutId, uiUxDesign]);

  const notifySelectSection = (sectionId: string) => {
    if (!isPreview) return;
    setSelectedSectionId(sectionId);
    try {
      window.parent.postMessage(
        { type: "STORRA_STUDIO_SECTION_CLICKED", sectionId },
        window.location.origin
      );
    } catch {}
  };

  return {
    blocks,
    isPreview,
    selectedSectionId,
    notifySelectSection,
  };
}
