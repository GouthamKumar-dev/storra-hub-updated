import { useEffect, useState } from "react";
import { isUiUxStudioPreview } from "../utils/preview";

type StoreSection = "hero" | "navbar" | "footer" | "promo";

export function useUiUxSectionPreview<T>(section: StoreSection): T | null {
  const [config, setConfig] = useState<T | null>(null);

  useEffect(() => {
    if (!isUiUxStudioPreview()) return;

    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== window.location.origin) return;
      if (event.data?.type !== "STORRA_UIUX_SECTION_PREVIEW") return;

      const next = event.data.sections?.[section];
      const valid = section === "promo" ? typeof next?.message === "string" : Number.isInteger(next?.activeTemplate);
      setConfig(valid ? next as T : null);
    };

    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "STORRA_UIUX_REQUEST_SECTION_PREVIEW" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, [section]);

  return config;
}
