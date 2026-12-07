// frontend/src/context/ThemeLayoutContext.tsx
// Storefront Theme Layout Context
// Resolves active layout from MongoDB AppSetting, query params (for live iframe preview),
// or VITE_THEME_LAYOUT, and supplies pluggable views to AppRoutes and MainLayout.

import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useMemo, ReactNode } from "react";
import { IStorefrontThemeLayout, HeaderProps, ProductCardProps } from "../themes/types";
import { getThemeLayout, listThemeLayouts, DEFAULT_THEME_LAYOUT_ID } from "../themes/registry";
import { fetchPublicStoreSettings } from "../utils/publicSettings";

interface ThemeLayoutContextValue {
  layoutId: string;
  activeLayout: IStorefrontThemeLayout;
  setLayoutId: (id: string) => void;
  availableLayouts: IStorefrontThemeLayout[];
  HeaderComponent: React.ComponentType<HeaderProps>;
  FooterComponent: React.ComponentType;
  BottomNavComponent?: React.ComponentType;
  HomePageComponent: React.ComponentType;
  ProductCardComponent: React.ComponentType<ProductCardProps>;
  ProductDetailPageComponent?: React.ComponentType;
  CategoryPageComponent?: React.ComponentType;
}

const ThemeLayoutContext = createContext<ThemeLayoutContextValue | undefined>(undefined);

const CACHE_KEY = "storra_theme_layout_cache";

export const useStorefrontThemeLayout = (): ThemeLayoutContextValue => {
  const ctx = useContext(ThemeLayoutContext);
  if (!ctx) {
    throw new Error("useStorefrontThemeLayout must be used inside <ThemeLayoutProvider>");
  }
  return ctx;
};

export const ThemeLayoutProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [layoutId, setLayoutIdState] = useState<string>(() => {
    // 1. Query parameter override (for HomepageManager iframe preview)
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const queryLayout = params.get("themeLayout") || params.get("previewThemeLayout");
      if (queryLayout) return queryLayout;

      // 2. Local cache
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) return cached;
    }

    // 3. Env build-time fallback
    return (import.meta.env.VITE_THEME_LAYOUT as string) || DEFAULT_THEME_LAYOUT_ID;
  });

  // Fetch server-configured theme layout from DB AppSetting
  useEffect(() => {
    let isMounted = true;
    const fetchLayoutSetting = async () => {
      try {
        const data = await fetchPublicStoreSettings();
        const serverLayoutId = data?.themeLayoutId || data?.settings?.THEME_LAYOUT_ID;
        if (serverLayoutId && isMounted) {
          // If query param is not pinning preview, apply server setting
          const params = new URLSearchParams(window.location.search);
          if (!params.get("themeLayout") && !params.get("previewThemeLayout")) {
            setLayoutIdState(serverLayoutId);
            localStorage.setItem(CACHE_KEY, serverLayoutId);
          }
        }
      } catch {
        // Fallback gracefully to current layout
      }
    };
    fetchLayoutSetting();
    return () => {
      isMounted = false;
    };
  }, []);

  // Listen for live postMessage preview from HomepageManager's StorefrontPreviewFrame
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      if (e.data && e.data.type === "STORRA_PREVIEW_THEME_LAYOUT" && e.data.layoutId) {
        setLayoutIdState(e.data.layoutId);
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  const setLayoutId = (id: string) => {
    setLayoutIdState(id);
    localStorage.setItem(CACHE_KEY, id);
  };

  const activeLayout = useMemo(() => getThemeLayout(layoutId), [layoutId]);
  const defaultLayout = useMemo(() => getThemeLayout(DEFAULT_THEME_LAYOUT_ID), []);

  // Classic uses a fixed-position Navbar that publishes its measured height to --app-header-h.
  // Sticky-header layouts (quick-grocery, b2b-wholesale) sit in normal document flow, so leaving
  // App.css's default 112px --app-header-h active would push AnnouncementBar/main content downward
  // into a blank gap and pull sections behind negative margins.
  useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    if (activeLayout.id === "classic") {
      document.documentElement.style.removeProperty("--app-header-h");
    } else {
      document.documentElement.style.setProperty("--app-header-h", "0px");
    }
  }, [activeLayout.id]);

  // Resolved components with safe fallback to classic defaults
  const HeaderComponent = activeLayout.Header || defaultLayout.Header!;
  const FooterComponent = activeLayout.Footer || defaultLayout.Footer!;
  const BottomNavComponent = activeLayout.BottomNav;
  const HomePageComponent = activeLayout.HomePage || defaultLayout.HomePage!;
  const ProductCardComponent = activeLayout.ProductCard || defaultLayout.ProductCard!;
  const ProductDetailPageComponent = activeLayout.ProductDetailPage || defaultLayout.ProductDetailPage;
  const CategoryPageComponent = activeLayout.CategoryPage || defaultLayout.CategoryPage;

  const availableLayouts = useMemo(() => listThemeLayouts(), []);

  const value = useMemo(
    () => ({
      layoutId,
      activeLayout,
      setLayoutId,
      availableLayouts,
      HeaderComponent,
      FooterComponent,
      BottomNavComponent,
      HomePageComponent,
      ProductCardComponent,
      ProductDetailPageComponent,
      CategoryPageComponent,
    }),
    [layoutId, activeLayout, availableLayouts, HeaderComponent, FooterComponent, BottomNavComponent, HomePageComponent, ProductCardComponent, ProductDetailPageComponent, CategoryPageComponent]
  );

  return <ThemeLayoutContext.Provider value={value}>{children}</ThemeLayoutContext.Provider>;
};

export default ThemeLayoutProvider;
