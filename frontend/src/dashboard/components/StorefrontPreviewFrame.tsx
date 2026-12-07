// src/dashboard/components/StorefrontPreviewFrame.tsx
//
// Shared live preview of the real customer storefront, embedded via <iframe
// src="/?preview=1"> rather than mounting the real page components directly —
// Customerdashboard.tsx and its route guards actively redirect an admin/super-admin
// session away from the customer layout; isStorefrontPreview() (utils/preview.ts) is the
// one narrow exception, gated on both ?preview=1 AND actually being framed. Used by every
// tab in HomepageManager.tsx: each of the 8 content tabs passes `anchor` to scroll
// straight to the section being edited; the Theme tab omits it (whole-page view) and
// drives `previewThemeId` instead so swatch clicks preview instantly with no reload.

import React, { useEffect, useRef, useState } from "react";
import type { HomepageStudioDocument } from "../../types/homepageStudio";

export type StudioCanvasAction =
  | "move-up"
  | "move-down"
  | "duplicate"
  | "toggle-visible"
  | "delete";

interface StorefrontPreviewFrameProps {
  /** Section id to scroll to once the preview loads — matches the ids Customerdashboard.tsx
   * wraps its sections in (hero, banner, announcement, category, discount, carousel,
   * featured, footer). Omit for a full-page, no-scroll preview. */
  anchor?: string;
  /** Previews this theme instantly via postMessage, without saving it or reloading the
   * frame. Falls back to the tenant's saved theme when omitted. */
  previewThemeId?: string;
  previewButtonBg?: string | null;
  previewButtonText?: string | null;
  previewCategoryShape?: "square" | "circle";
  previewThemeLayout?: string;
  previewStudioDocument?: HomepageStudioDocument | null;
  selectedStudioSectionId?: string | null;
  onSelectStudioSection?: (sectionId: string) => void;
  onSelectStudioElement?: (sectionId: string, columnId: string, elementId: string) => void;
  onStudioAction?: (sectionId: string, action: StudioCanvasAction) => void;
  onStudioInlineEdit?: (sectionId: string, patch: Record<string, unknown>) => void;
  className?: string;
  /** Bump this (any changing value — a counter works well) after a save that changed
   * real storefront content (hero text, banners, footer, nav, ...). The frame's `src`
   * is otherwise fixed for its whole lifetime (see the comment below) so nothing else
   * would ever tell an already-mounted preview to go fetch the data it just saved —
   * this is that explicit signal. Re-navigates the iframe in place (same URL), which
   * re-fires onLoad, which re-sends the current anchor so scroll position is restored. */
  reloadToken?: number | string;
}

const StorefrontPreviewFrame: React.FC<StorefrontPreviewFrameProps> = ({
  anchor,
  previewThemeId,
  previewButtonBg,
  previewButtonText,
  previewCategoryShape,
  previewThemeLayout,
  previewStudioDocument,
  selectedStudioSectionId,
  onSelectStudioSection,
  onSelectStudioElement,
  onStudioAction,
  onStudioInlineEdit,
  className,
  reloadToken,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);

  const buildPreviewUrl = () => {
    const params = new URLSearchParams({ preview: "1" });
    if (previewThemeId) params.set("previewTheme", previewThemeId);
    if (previewCategoryShape) params.set("previewCategoryShape", previewCategoryShape);
    if (previewThemeLayout) params.set("previewThemeLayout", previewThemeLayout);
    return `/?${params.toString()}`;
  };

  // Computed once on mount so normal prop changes go through postMessage without
  // re-navigating on every keystroke; reloadToken navigates cleanly with current URL params.
  const [src] = useState(buildPreviewUrl);

  const postToFrame = (message: Record<string, unknown>) => {
    iframeRef.current?.contentWindow?.postMessage(message, window.location.origin);
  };

  useEffect(() => {
    if (!loaded) return;
    postToFrame({
      type: "STORRA_PREVIEW_THEME",
      themeId: previewThemeId,
      customButtonBg: previewButtonBg,
      customButtonText: previewButtonText,
      categoryShape: previewCategoryShape,
    });
    if (previewThemeLayout) {
      postToFrame({
        type: "STORRA_PREVIEW_THEME_LAYOUT",
        layoutId: previewThemeLayout,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, previewThemeId, previewButtonBg, previewButtonText, previewCategoryShape, previewThemeLayout]);

  useEffect(() => {
    if (!loaded || !anchor) return;
    postToFrame({ type: "STORRA_SCROLL_TO", anchor });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, anchor]);

  useEffect(() => {
    if (!loaded || !previewStudioDocument) return;
    postToFrame({
      type: "STORRA_STUDIO_PREVIEW_LAYOUT",
      doc: previewStudioDocument,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, previewStudioDocument]);

  useEffect(() => {
    if (!loaded) return;
    postToFrame({
      type: "STORRA_STUDIO_SELECT_SECTION",
      sectionId: selectedStudioSectionId || null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, selectedStudioSectionId]);

  useEffect(() => {
    const handleIncoming = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "STORRA_STUDIO_READY" && previewStudioDocument) {
        postToFrame({
          type: "STORRA_STUDIO_PREVIEW_LAYOUT",
          doc: previewStudioDocument,
        });
        if (selectedStudioSectionId) {
          postToFrame({
            type: "STORRA_STUDIO_SELECT_SECTION",
            sectionId: selectedStudioSectionId,
          });
        }
      }
      if (
        event.data?.type === "STORRA_STUDIO_SECTION_CLICKED" &&
        typeof event.data.sectionId === "string"
      ) {
        onSelectStudioSection?.(event.data.sectionId);
      }
      if (
        event.data?.type === "STORRA_STUDIO_SELECT_ELEMENT" &&
        typeof event.data.sectionId === "string" &&
        typeof event.data.columnId === "string" &&
        typeof event.data.elementId === "string"
      ) {
        onSelectStudioSection?.(event.data.sectionId);
        onSelectStudioElement?.(event.data.sectionId, event.data.columnId, event.data.elementId);
      }
      if (
        event.data?.type === "STORRA_STUDIO_ACTION" &&
        typeof event.data.sectionId === "string" &&
        typeof event.data.action === "string"
      ) {
        onStudioAction?.(event.data.sectionId, event.data.action);
      }
      if (
        event.data?.type === "STORRA_STUDIO_INLINE_EDIT" &&
        typeof event.data.sectionId === "string" &&
        event.data.patch &&
        typeof event.data.patch === "object"
      ) {
        onStudioInlineEdit?.(event.data.sectionId, event.data.patch);
      }
    };
    window.addEventListener("message", handleIncoming);
    return () => window.removeEventListener("message", handleIncoming);
  }, [previewStudioDocument, selectedStudioSectionId, onSelectStudioSection, onSelectStudioElement, onStudioAction, onStudioInlineEdit]);

  // Skip the token's initial value — only react to it actually changing (a real save),
  // not to this effect's own first run on mount.
  const isFirstReloadRef = useRef(true);
  useEffect(() => {
    if (isFirstReloadRef.current) {
      isFirstReloadRef.current = false;
      return;
    }
    if (reloadToken === undefined) return;
    setLoaded(false);
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.location.replace(buildPreviewUrl());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadToken]);

  return (
    <iframe
      ref={iframeRef}
      src={src}
      title="Storefront live preview"
      onLoad={() => setLoaded(true)}
      className={className ?? "w-full h-full border-0"}
    />
  );
};

export default StorefrontPreviewFrame;
