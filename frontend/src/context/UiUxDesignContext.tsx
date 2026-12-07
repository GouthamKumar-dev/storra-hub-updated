import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { UiUxStudioDocument } from "../types/uiUxStudio";
import api from "../utils/api";
import { isStorefrontPreview } from "../utils/preview";

const UiUxDesignContext = createContext<UiUxStudioDocument | null>(null);

export function useUiUxDesign() {
  return useContext(UiUxDesignContext);
}

export function UiUxDesignProvider({ children }: { children: ReactNode }) {
  const inPreview = isStorefrontPreview();
  const [serverDoc, setServerDoc] = useState<UiUxStudioDocument | null>(null);
  const [previewDoc, setPreviewDoc] = useState<UiUxStudioDocument | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.get("/home-banners/ui-ux-studio").then(({ data }) => {
      if (cancelled) return;
      const active = data?.betaEnabled ? (inPreview ? data.draft || data.published : data.published) : null;
      setServerDoc(active?.globalTokens && active?.pages ? active : null);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [inPreview]);

  useEffect(() => {
    if (!inPreview) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      if (event.data?.type === "STORRA_UIUX_PREVIEW_STATE" && event.data.doc?.globalTokens && event.data.doc?.pages) {
        setPreviewDoc(event.data.doc);
      }
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "STORRA_UIUX_READY" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, [inPreview]);

  return <UiUxDesignContext.Provider value={previewDoc ?? serverDoc}>{children}</UiUxDesignContext.Provider>;
}
