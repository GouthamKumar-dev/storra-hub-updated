// frontend/src/core/Slot.tsx
// Pluggable UI Slot pattern for multi-client storefront customization.
// Supports both build-time VITE_ENABLED_EXTENSIONS and runtime resolution from
// /api/settings/public so universal pre-built bundles adapt per client store.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from "react";
import {
  AnnouncementBarPublicConfig,
  B2bSellerPublicConfig,
  fetchPublicStoreSettings,
  invalidatePublicStoreSettingsCache,
  GiftOrderNotesPublicConfig,
  PincodeGuardPublicConfig,
} from "../utils/publicSettings";

export interface ExtensionRuntimeConfig {
  enabledExtensions: string[];
  whatsappPhone: string;
  b2bSeller?: B2bSellerPublicConfig | null;
  announcementBar?: AnnouncementBarPublicConfig | null;
  pincodeGuard?: PincodeGuardPublicConfig | null;
  giftOrderNotes?: GiftOrderNotesPublicConfig | null;
}

interface SlotContextType {
  slots: Record<string, ReactNode | ReactNode[]>;
  runtime: ExtensionRuntimeConfig;
  refreshRuntime: () => Promise<void>;
}

const DEFAULT_RUNTIME: ExtensionRuntimeConfig = {
  enabledExtensions: [],
  whatsappPhone: "",
  b2bSeller: null,
};

const EXT_CACHE_KEY = "storra_runtime_extensions_cache";
const WA_PHONE_CACHE_KEY = "storra_runtime_wa_phone_cache";
const B2B_SELLER_CACHE_KEY = "storra_runtime_b2b_seller_cache";

const SlotContext = createContext<SlotContextType>({
  slots: {},
  runtime: DEFAULT_RUNTIME,
  refreshRuntime: async () => {},
});

export interface SlotProviderProps {
  /** Static slot map override (for isolated tests or custom callers). */
  slots?: Record<string, ReactNode | ReactNode[]>;
  /** Dynamic slot resolver invoked whenever active extension IDs change. */
  resolveSlots?: (enabledExtensionIds?: string[]) => Record<string, ReactNode | ReactNode[]>;
  children: ReactNode;
}

const parseBuildTimeExtensions = (): string[] => {
  const envVal = ((import.meta as any).env?.VITE_ENABLED_EXTENSIONS as string) || "";
  return envVal
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
};

/**
 * Provides client-specific custom UI slots and runtime extension metadata to the application.
 */
export const SlotProvider = ({ slots: staticSlots, resolveSlots, children }: SlotProviderProps) => {
  const [runtime, setRuntime] = useState<ExtensionRuntimeConfig>(() => {
    const buildIds = parseBuildTimeExtensions();
    const buildPhone = ((import.meta as any).env?.VITE_WHATSAPP_PHONE as string) || "";

    if (typeof window !== "undefined") {
      try {
        const cachedRaw = localStorage.getItem(EXT_CACHE_KEY);
        const cachedPhone = localStorage.getItem(WA_PHONE_CACHE_KEY) || "";
        const cachedB2bRaw = localStorage.getItem(B2B_SELLER_CACHE_KEY);
        const cachedIds = cachedRaw ? (JSON.parse(cachedRaw) as string[]) : [];
        const cachedB2b = cachedB2bRaw ? (JSON.parse(cachedB2bRaw) as B2bSellerPublicConfig) : null;
        const merged = cachedRaw && Array.isArray(cachedIds) ? cachedIds : buildIds;
        return {
          enabledExtensions: merged,
          whatsappPhone: cachedPhone || buildPhone,
          b2bSeller: cachedB2b,
        };
      } catch {
        // Ignore malformed localStorage cache
      }
    }

    return {
      enabledExtensions: buildIds,
      whatsappPhone: buildPhone,
    };
  });

  const applyPublicSettings = useCallback(async () => {
    if (staticSlots !== undefined) return;
    try {
      const data = await fetchPublicStoreSettings();
      const serverIds = Array.isArray(data?.enabledExtensions)
        ? data.enabledExtensions.map((s) => String(s).trim().toLowerCase()).filter(Boolean)
        : [];
      const resolvedPhone = String(
        data?.whatsappPhone ||
          data?.settings?.WHATSAPP_PHONE ||
          ((import.meta as any).env?.VITE_WHATSAPP_PHONE as string) ||
          ""
      ).trim();

      const b2bSeller = data?.b2bSeller || null;
      const announcementBar = data?.announcementBar || null;
      const pincodeGuard = data?.pincodeGuard || null;
      const giftOrderNotes = data?.giftOrderNotes || null;

      setRuntime({
        enabledExtensions: serverIds,
        whatsappPhone: resolvedPhone,
        b2bSeller,
        announcementBar,
        pincodeGuard,
        giftOrderNotes,
      });

      if (typeof window !== "undefined") {
        try {
          localStorage.setItem(EXT_CACHE_KEY, JSON.stringify(serverIds));
          if (resolvedPhone) localStorage.setItem(WA_PHONE_CACHE_KEY, resolvedPhone);
          else localStorage.removeItem(WA_PHONE_CACHE_KEY);
          if (b2bSeller) localStorage.setItem(B2B_SELLER_CACHE_KEY, JSON.stringify(b2bSeller));
          else localStorage.removeItem(B2B_SELLER_CACHE_KEY);
        } catch {}
      }
    } catch {
      // Keep build-time / cached defaults on offline fallback
    }
  }, [staticSlots]);

  useEffect(() => {
    // Skip network fetch when caller explicitly pins static slots (e.g. unit tests)
    if (staticSlots !== undefined) return;

    void applyPublicSettings();

    const handleRefresh = () => {
      void applyPublicSettings();
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === "storra:extensions-revision") {
        invalidatePublicStoreSettingsCache();
        void applyPublicSettings();
      }
    };
    if (typeof window !== "undefined") {
      window.addEventListener("storra:extensions-updated", handleRefresh);
      window.addEventListener("storage", handleStorage);
    }
    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("storra:extensions-updated", handleRefresh);
        window.removeEventListener("storage", handleStorage);
      }
    };
  }, [staticSlots, applyPublicSettings]);

  const resolvedSlots = useMemo(() => {
    if (staticSlots !== undefined) return staticSlots;
    if (resolveSlots) return resolveSlots(runtime.enabledExtensions);
    return {};
  }, [staticSlots, resolveSlots, runtime.enabledExtensions]);

  const contextValue = useMemo(
    () => ({ slots: resolvedSlots, runtime, refreshRuntime: applyPublicSettings }),
    [resolvedSlots, runtime, applyPublicSettings]
  );

  return <SlotContext.Provider value={contextValue}>{children}</SlotContext.Provider>;
};

export const useExtensionRuntime = (): ExtensionRuntimeConfig => {
  return useContext(SlotContext).runtime;
};

export interface SlotProps {
  name: string;
  defaultContent?: ReactNode;
  slotProps?: Record<string, any>;
}

const injectSlotProps = (node: ReactNode, slotProps?: Record<string, any>): ReactNode => {
  if (!slotProps) return node;
  if (typeof node === "function") {
    return (node as (props: Record<string, any>) => ReactNode)(slotProps);
  }
  if (React.isValidElement(node)) {
    if (node.type === React.Fragment) {
      const fragProps = node.props as { children?: ReactNode };
      return React.cloneElement(
        node as React.ReactElement<any>,
        undefined,
        React.Children.map(fragProps.children, (child) => injectSlotProps(child, slotProps))
      );
    }
    if (typeof node.type !== "string") {
      return React.cloneElement(node as React.ReactElement<any>, slotProps);
    }
  }
  return node;
};

/**
 * Component slot where custom extensions can inject UI.
 * If multiple extensions inject into the same slot, all are rendered sequentially.
 * If no custom UI is registered for this slot name, defaultContent is rendered.
 */
export const Slot = ({ name, defaultContent = null, slotProps }: SlotProps) => {
  const { slots } = useContext(SlotContext);
  const content = slots[name];
  if (Array.isArray(content)) {
    return content.length > 0 ? (
      <>
        {content.map((item, idx) => (
          <React.Fragment key={idx}>{injectSlotProps(item, slotProps)}</React.Fragment>
        ))}
      </>
    ) : (
      <>{defaultContent}</>
    );
  }
  if (content === undefined || content === null) {
    return <>{defaultContent}</>;
  }
  return <>{injectSlotProps(content, slotProps)}</>;
};

export default Slot;
