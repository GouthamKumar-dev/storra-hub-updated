// frontend/src/dashboard/FeatureManagement.tsx
// Super Admin Feature Matrix & Client Customization Dashboard.
// Allows instantaneous toggling of platform features without code modifications or redeploys.

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Sliders,
  Layers,
  ShoppingCart,
  Megaphone,
  Wrench,
  Search,
  CheckCircle2,
  XCircle,
  Sparkles,
  Info,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import api from "../utils/api";
import toast from "react-hot-toast";
import { triggerExtensionRuntimeRefresh } from "../utils/publicSettings";

interface FeatureItem {
  key: string;
  name: string;
  category: "Catalog" | "Checkout" | "Marketing" | "Operations";
  description: string;
  default: boolean;
  enabled: boolean;
  isAddon?: boolean;
  extensionId?: string | null;
  adjustable?: boolean;
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  All: <Layers className="h-4 w-4" />,
  Catalog: <Layers className="h-4 w-4" />,
  Checkout: <ShoppingCart className="h-4 w-4" />,
  Marketing: <Megaphone className="h-4 w-4" />,
  Operations: <Wrench className="h-4 w-4" />,
};

const CATEGORY_COLORS: Record<string, { bg: string; text: string; ring: string }> = {
  Catalog: { bg: "bg-blue-50", text: "text-blue-700", ring: "ring-blue-600/20" },
  Checkout: { bg: "bg-emerald-50", text: "text-emerald-700", ring: "ring-emerald-600/20" },
  Marketing: { bg: "bg-purple-50", text: "text-purple-700", ring: "ring-purple-600/20" },
  Operations: { bg: "bg-amber-50", text: "text-amber-700", ring: "ring-amber-600/20" },
};

const FeatureManagement: React.FC = () => {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");

  const {
    data: features = [],
    isLoading,
    isRefetching,
    isError,
    refetch,
  } = useQuery<FeatureItem[]>({
    queryKey: ["super-admin-features"],
    queryFn: async () => {
      const res = await api.get("/super-admin/features");
      if (!Array.isArray(res.data)) throw new Error("Invalid feature response");
      return res.data.map((feature: Omit<FeatureItem, "enabled"> & { isEnabled: boolean }) => ({
        ...feature,
        enabled: feature.isEnabled,
      }));
    },
    staleTime: 60 * 1000,
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ key, enabled }: { key: string; enabled: boolean }) => {
      const res = await api.patch(`/super-admin/features/${key}`, { isEnabled: enabled });
      return res.data;
    },
    onMutate: async ({ key, enabled }) => {
      await queryClient.cancelQueries({ queryKey: ["super-admin-features"] });
      const previousFeatures = queryClient.getQueryData<FeatureItem[]>(["super-admin-features"]);

      if (previousFeatures) {
        queryClient.setQueryData<FeatureItem[]>(["super-admin-features"], (old) =>
          old?.map((f) => (f.key === key ? { ...f, enabled } : f))
        );
      }

      return { previousFeatures };
    },
    onError: (err, variables, context) => {
      if (context?.previousFeatures) {
        queryClient.setQueryData(["super-admin-features"], context.previousFeatures);
      }
      toast.error(`Failed to update ${variables.key}`);
    },
    onSuccess: (data, variables) => {
      const target = features.find((f) => f.key === variables.key);
      toast.success(
        `${target?.name || variables.key} is now ${variables.enabled ? "ENABLED" : "DISABLED"}`
      );
      // Invalidate both admin and public caches
      queryClient.invalidateQueries({ queryKey: ["super-admin-features"] });
      queryClient.invalidateQueries({ queryKey: ["public-features"] });
      triggerExtensionRuntimeRefresh();
    },
  });

  const handleToggle = (feature: FeatureItem) => {
    toggleMutation.mutate({
      key: feature.key,
      enabled: !feature.enabled,
    });
  };

  const categories = ["All", "Catalog", "Checkout", "Marketing", "Operations"];

  const coreFeatures = features.filter((feature) => !feature.extensionId && !feature.isAddon && feature.adjustable === true);
  const filteredFeatures = coreFeatures.filter((item) => {
    const matchesCategory = selectedCategory === "All" || item.category === selectedCategory;
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.key.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const totalCount = coreFeatures.length;
  const activeCount = coreFeatures.filter((f) => f.enabled).length;
  const inactiveCount = totalCount - activeCount;

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* ── Page Header ────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
              <Sliders className="h-6 w-6" />
            </span>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Feature Matrix</h1>
            <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-500" /> Super Admin Only
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Turn store features on or off.
          </p>
        </div>

        <button
          onClick={() => refetch()}
          disabled={isRefetching}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`h-4 w-4 ${isRefetching ? "animate-spin text-indigo-600" : ""}`} />
          Sync Registry
        </button>
      </div>

      {/* ── Metric Summary Cards ───────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Features</p>
          <p className="mt-2 text-3xl font-extrabold text-slate-900 font-mono">{totalCount}</p>
          <p className="mt-1 text-xs text-slate-400">All categories</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm border-l-4 border-l-emerald-500">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Enabled switches</p>
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-emerald-600 font-mono">{activeCount}</p>
          <p className="mt-1 text-xs text-slate-400">Across all categories</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm border-l-4 border-l-slate-300">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Disabled switches</p>
            <XCircle className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-2 text-3xl font-extrabold text-slate-600 font-mono">{inactiveCount}</p>
          <p className="mt-1 text-xs text-slate-400">Unavailable to customers</p>
        </div>
      </div>

      {/* ── Architecture Note Banner ───────────────────────────────────────── */}
      <div className="flex items-start gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs">
        <Info className="h-4 w-4 text-indigo-600 mt-0.5 shrink-0" />
        <div>
          Manage WhatsApp, PostBus and other extensions in the <a href="/super-admin-dashboard/extensions" className="font-semibold text-indigo-700 underline">Extension Marketplace</a>.
        </div>
      </div>

      {/* ── Filters & Search ────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
        {/* Category Pill Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100/80 rounded-xl overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                selectedCategory === cat
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {CATEGORY_ICONS[cat]}
              {cat}
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative min-w-[260px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search feature or key..."
            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
        </div>
      </div>

      {/* ── Feature Cards Grid ─────────────────────────────────────────────── */}
      {isLoading ? (
        <div className="py-16 text-center text-sm text-slate-400">Loading feature registry...</div>
      ) : isError ? (
        <div role="alert" className="py-8 text-center text-sm text-red-700 bg-white rounded-2xl border border-red-200">
          Could not load features. <button type="button" className="underline" onClick={() => void refetch()}>Try again</button>
        </div>
      ) : filteredFeatures.length === 0 ? (
        <div className="py-16 text-center text-sm text-slate-400 bg-white rounded-2xl border border-slate-200">
          No features match your current filter or search query.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredFeatures.map((feature) => {
            const catColor = CATEGORY_COLORS[feature.category] || {
              bg: "bg-slate-50",
              text: "text-slate-700",
              ring: "ring-slate-600/20",
            };

            return (
              <div
                key={feature.key}
                className={`relative bg-white rounded-2xl border p-5 shadow-sm transition-all hover:shadow-md ${
                  feature.enabled
                    ? "border-slate-200"
                    : "border-slate-200/60 bg-slate-50/40 opacity-80"
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ring-1 ring-inset ${catColor.bg} ${catColor.text} ${catColor.ring}`}
                      >
                        {CATEGORY_ICONS[feature.category]}
                        {feature.category}
                      </span>

                      {feature.isAddon && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20">
                          <Sparkles className="h-3 w-3" /> Bespoke Add-on
                        </span>
                      )}

                    </div>

                    <h3 className="text-base font-semibold text-slate-900 tracking-tight">
                      {feature.name}
                    </h3>

                    <p className="text-xs text-slate-500 leading-relaxed">
                      {feature.description}
                    </p>
                  </div>

                  {/* Toggle Switch */}
                  <div className="flex flex-col items-end gap-1 shrink-0 pt-1">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={feature.enabled}
                      disabled={toggleMutation.isPending}
                      onClick={() => handleToggle(feature)}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:ring-offset-2 ${
                        feature.enabled ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                    >
                      <span className="sr-only">Toggle {feature.name}</span>
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                          feature.enabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        feature.enabled ? "text-emerald-600" : "text-slate-400"
                      }`}
                    >
                      {feature.enabled ? "Active" : "Disabled"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default FeatureManagement;
