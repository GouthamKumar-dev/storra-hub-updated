// frontend/src/context/FeatureContext.tsx
// Central Feature Flag Context for Storra Frontend.
// Provides dynamic feature checks and declarative <FeatureGate /> rendering.

import React, { createContext, useContext, useEffect, ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import api from "../utils/api";

interface FeatureContextValue {
  features: Record<string, boolean>;
  isLoading: boolean;
  isError: boolean;
  isFeatureEnabled: (key: string, defaultValue?: boolean) => boolean;
  refetchFeatures: () => Promise<void>;
}

const FeatureContext = createContext<FeatureContextValue | undefined>(undefined);

export const FeatureProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();

  const {
    data: features = {},
    isLoading,
    isError,
  } = useQuery<Record<string, boolean>>({
    queryKey: ["public-features"],
    queryFn: async () => {
      try {
        const res = await api.get("/settings/features");
        const raw = res.data?.features ?? res.data;
        return raw && typeof raw === "object" ? raw : {};
      } catch (err) {
        console.warn("Failed to load feature flags, falling back to defaults", err);
        return {};
      }
    },
    staleTime: 5 * 60 * 1000, // 5 min cache
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    const refresh = () => { void queryClient.invalidateQueries({ queryKey: ["public-features"] }); };
    const onStorage = (event: StorageEvent) => {
      if (event.key === "storra:extensions-revision") refresh();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("storra:extensions-updated", refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("storra:extensions-updated", refresh);
    };
  }, [queryClient]);

  const isFeatureEnabled = (key: string, defaultValue = true): boolean => {
    if (isLoading) return defaultValue;
    if (features[key] !== undefined) {
      return Boolean(features[key]);
    }
    return defaultValue;
  };

  const refetchFeatures = async () => {
    await queryClient.invalidateQueries({ queryKey: ["public-features"] });
  };

  return (
    <FeatureContext.Provider
      value={{
        features,
        isLoading,
        isError,
        isFeatureEnabled,
        refetchFeatures,
      }}
    >
      {children}
    </FeatureContext.Provider>
  );
};

/**
 * Hook to query whether a specific feature flag is active.
 *
 * @example
 * const hasCoupons = useFeature("FEATURE_COUPONS");
 */
export const useFeature = (featureKey: string, defaultValue = true): boolean => {
  const context = useContext(FeatureContext);
  if (!context) {
    return defaultValue;
  }
  return context.isFeatureEnabled(featureKey, defaultValue);
};

/**
 * Hook to access the full feature state object and refetch helper.
 */
export const useAllFeatures = () => {
  const context = useContext(FeatureContext);
  if (!context) {
    return {
      features: {} as Record<string, boolean>,
      isLoading: false,
      isError: false,
      isFeatureEnabled: () => true,
      refetchFeatures: async () => {},
    };
  }
  return context;
};

interface FeatureGateProps {
  feature: string;
  fallback?: ReactNode;
  children: ReactNode;
  defaultEnabled?: boolean;
}

/**
 * Declarative component for conditional feature rendering.
 *
 * @example
 * <FeatureGate feature="FEATURE_REVIEWS" fallback={<p>Reviews disabled</p>}>
 *   <ProductReviewsSection />
 * </FeatureGate>
 */
export const FeatureGate: React.FC<FeatureGateProps> = ({
  feature,
  fallback = null,
  children,
  defaultEnabled = true,
}) => {
  const enabled = useFeature(feature, defaultEnabled);

  if (!enabled) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
};

export default FeatureContext;
