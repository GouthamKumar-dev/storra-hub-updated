// frontend/src/dashboard/ExtensionManagement.tsx
// Store extension catalog and setup workspace.

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Blocks,
  RefreshCw,
  CheckCircle2,
  Truck,
  MessageCircle,
  ReceiptText,
  BellRing,
  Copy,
  Check,
  ShieldCheck,
  PlugZap,
  Save,
  KeyRound,
  AlertCircle,
  Activity,
  Megaphone,
  MapPin,
  Gift,
  ChevronRight,
  ArrowLeft,
  Search,
  Sparkles,
  Cpu,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../utils/api";
import { triggerExtensionRuntimeRefresh } from "../utils/publicSettings";
import { useStaffPermissions } from "../context/StaffPermissionContext";
import CommerceExtensionPanels, {
  AnnouncementBarSettingsData,
  GiftOrderNotesSettingsData,
  PincodeGuardSettingsData,
} from "./components/CommerceExtensionPanels";

interface RegisteredExtension {
  id: string;
  name: string;
  version: string;
  description: string;
  mountPath: string | null;
  active: boolean;
}

interface ExtensionSettingsResponse {
  extensions: RegisteredExtension[];
  whatsapp: {
    phone: string;
    chatEnabled: boolean;
    notificationsEnabled: boolean;
  };
  postbus: {
    enabled: boolean;
    configured: boolean;
    apiUrl: string;
    apiKeyMasked: string;
    webhookSecretConfigured: boolean;
    autoSyncOnConfirm: boolean;
    autoBookOnConfirm: boolean;
    defaultWeightGrams: number;
    defaultServiceCode: string;
  };
  b2bTaxInvoice?: {
    enabled: boolean;
    configured: boolean;
    legalName: string;
    gstin: string;
    stateCode: string;
    defaultHsnCode: string;
    gstRatePercent: number;
    invoicePrefix: string;
    includeTaxBreakdown: boolean;
  };
  announcementBar?: AnnouncementBarSettingsData;
  pincodeGuard?: PincodeGuardSettingsData;
  giftOrderNotes?: GiftOrderNotesSettingsData;
}

interface ExtensionEventItem {
  id: string;
  extensionId: string;
  eventType: string;
  status: "SUCCESS" | "ERROR" | "INFO" | "SKIPPED";
  summary: string;
  orderId?: string;
  externalRef?: string;
  createdAt: string;
}

const getEventStatusBadge = (status: string) => {
  switch (status) {
    case "SUCCESS":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "ERROR":
      return "bg-rose-50 text-rose-700 border-rose-200";
    case "SKIPPED":
      return "bg-amber-50 text-amber-800 border-amber-200";
    default:
      return "bg-sky-50 text-sky-700 border-sky-200";
  }
};

interface ExtensionBrandMeta {
  shortName: string;
  category: string;
  bgClass: string;
  ringClass: string;
  icon: (sizeClass?: string) => React.ReactNode;
  slots: string[];
}

const EXTENSION_BRAND_META: Record<string, ExtensionBrandMeta> = {
  "whatsapp-business": {
    shortName: "WhatsApp",
    category: "CRM & Chat",
    bgClass: "bg-gradient-to-br from-emerald-500 to-green-600 text-white",
    ringClass: "border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/15",
    icon: (cls = "h-5 w-5") => <MessageCircle className={cls} />,
    slots: ["global:floating-widgets", "product:buy-box:cta", "order:confirmed"],
  },
  "b2b-tax-invoice": {
    shortName: "B2B GST Tax",
    category: "Compliance",
    bgClass: "bg-gradient-to-br from-indigo-500 to-violet-600 text-white",
    ringClass: "border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-500/15",
    icon: (cls = "h-5 w-5") => <ReceiptText className={cls} />,
    slots: ["checkout:custom-fields", "invoice:tax-summary", "checkout:validate"],
  },
  "postbus-india-post": {
    shortName: "PostBus Post",
    category: "Logistics",
    bgClass: "bg-gradient-to-br from-amber-500 to-orange-600 text-white",
    ringClass: "border-amber-500 bg-amber-50/40 ring-2 ring-amber-500/15",
    icon: (cls = "h-5 w-5") => <Truck className={cls} />,
    slots: ["admin:order-actions", "order:confirmed", "webhook:postbus"],
  },
  "announcement-bar": {
    shortName: "Promo Bar",
    category: "Marketing",
    bgClass: "bg-gradient-to-br from-sky-500 to-blue-600 text-white",
    ringClass: "border-sky-500 bg-sky-50/40 ring-2 ring-sky-500/15",
    icon: (cls = "h-5 w-5") => <Megaphone className={cls} />,
    slots: ["storefront:top-bar", "settings:public"],
  },
  "pincode-cod-guard": {
    shortName: "Pincode Guard",
    category: "Delivery SLA",
    bgClass: "bg-gradient-to-br from-teal-500 to-emerald-700 text-white",
    ringClass: "border-teal-500 bg-teal-50/40 ring-2 ring-teal-500/15",
    icon: (cls = "h-5 w-5") => <MapPin className={cls} />,
    slots: ["product:details:extra", "checkout:custom-fields", "checkout:validate"],
  },
  "gift-order-notes": {
    shortName: "Gift & Notes",
    category: "Checkout UX",
    bgClass: "bg-gradient-to-br from-rose-500 to-pink-600 text-white",
    ringClass: "border-rose-500 bg-rose-50/40 ring-2 ring-rose-500/15",
    icon: (cls = "h-5 w-5") => <Gift className={cls} />,
    slots: ["checkout:custom-fields", "admin:order-actions", "invoice:tax-summary"],
  },
  "sample-custom-alerts": {
    shortName: "Custom Alerts Example",
    category: "Developer example",
    bgClass: "bg-gradient-to-br from-slate-600 to-slate-800 text-white",
    ringClass: "border-slate-500 bg-slate-100/70 ring-2 ring-slate-500/15",
    icon: (cls = "h-5 w-5") => <BellRing className={cls} />,
    slots: ["order:confirmed"],
  },
};

const getBrandMeta = (id: string, fallbackName: string): ExtensionBrandMeta =>
  EXTENSION_BRAND_META[id] || {
    shortName: fallbackName,
    category: "Extension",
    bgClass: "bg-gradient-to-br from-slate-600 to-slate-800 text-white",
    ringClass: "border-indigo-500 bg-indigo-50/30 ring-2 ring-indigo-500/15",
    icon: (cls = "h-5 w-5") => <Blocks className={cls} />,
    slots: [],
  };

export const ExtensionManagement: React.FC = () => {
  const queryClient = useQueryClient();
  const { hasPermission } = useStaffPermissions();
  const canManageExtensions = hasPermission("EXTENSIONS_MANAGE");

  const [data, setData] = useState<ExtensionSettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [catalogFilter, setCatalogFilter] = useState<"all" | "active">("all");
  const [loadError, setLoadError] = useState(false);
  const [eventsError, setEventsError] = useState(false);
  const [selectedExtensionId, setSelectedExtensionId] = useState<string>(() =>
    new URLSearchParams(window.location.search).get("extension") || "",
  );

  // WhatsApp config form state
  const [waPhone, setWaPhone] = useState("");
  const [waChatEnabled, setWaChatEnabled] = useState(false);
  const [waNotificationsEnabled, setWaNotificationsEnabled] = useState(false);
  const [savingWa, setSavingWa] = useState(false);

  // PostBus config form state
  const [pbApiUrl, setPbApiUrl] = useState("https://www.postbus.in/api/merchant/v1");
  const [pbApiKey, setPbApiKey] = useState("");
  const [pbWebhookSecret, setPbWebhookSecret] = useState("");
  const [pbAutoSync, setPbAutoSync] = useState(false);
  const [pbAutoBook, setPbAutoBook] = useState(false);
  const [pbDefaultWeight, setPbDefaultWeight] = useState("500");
  const [pbDefaultService, setPbDefaultService] = useState("");
  const [savingPb, setSavingPb] = useState(false);
  const [testingPb, setTestingPb] = useState(false);
  const [pbTestResult, setPbTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  // B2B Tax Invoice config form state
  const [b2bLegalName, setB2bLegalName] = useState("");
  const [b2bGstin, setB2bGstin] = useState("");
  const [b2bStateCode, setB2bStateCode] = useState("");
  const [b2bDefaultHsn, setB2bDefaultHsn] = useState("");
  const [b2bGstRate, setB2bGstRate] = useState("18");
  const [b2bInvoicePrefix, setB2bInvoicePrefix] = useState("TAX-");
  const [b2bIncludeTaxBreakdown, setB2bIncludeTaxBreakdown] = useState(true);
  const [savingB2b, setSavingB2b] = useState(false);

  // Activity & Webhook delivery logs state
  const [events, setEvents] = useState<ExtensionEventItem[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [logsScope, setLogsScope] = useState<"SELECTED" | "ALL">("SELECTED");
  const [eventStatusFilter, setEventStatusFilter] = useState("");

  const syncFormState = useCallback((payload: ExtensionSettingsResponse) => {
    setData(payload);
    setWaPhone(payload.whatsapp?.phone || "");
    setWaChatEnabled(Boolean(payload.whatsapp?.chatEnabled));
    setWaNotificationsEnabled(Boolean(payload.whatsapp?.notificationsEnabled));

    setPbApiUrl(payload.postbus?.apiUrl || "https://www.postbus.in/api/merchant/v1");
    setPbAutoSync(Boolean(payload.postbus?.autoSyncOnConfirm));
    setPbAutoBook(Boolean(payload.postbus?.autoBookOnConfirm));
    setPbDefaultWeight(String(payload.postbus?.defaultWeightGrams || 500));
    setPbDefaultService(payload.postbus?.defaultServiceCode || "");
    setPbApiKey("");
    setPbWebhookSecret("");

    if (payload.b2bTaxInvoice) {
      setB2bLegalName(payload.b2bTaxInvoice.legalName || "");
      setB2bGstin(payload.b2bTaxInvoice.gstin || "");
      setB2bStateCode(payload.b2bTaxInvoice.stateCode || "");
      setB2bDefaultHsn(payload.b2bTaxInvoice.defaultHsnCode || "");
      setB2bGstRate(String(payload.b2bTaxInvoice.gstRatePercent ?? 18));
      setB2bInvoicePrefix(payload.b2bTaxInvoice.invoicePrefix || "TAX-");
      setB2bIncludeTaxBreakdown(payload.b2bTaxInvoice.includeTaxBreakdown !== false);
    }

    const list = payload.extensions || [];
    setSelectedExtensionId((prev) => prev && list.some((e) => e.id === prev) ? prev : "");
  }, []);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await api.get<ExtensionSettingsResponse>("/settings/extensions");
      syncFormState(res.data);
    } catch (err: any) {
      setLoadError(true);
      toast.error(err?.response?.data?.message || "Failed to load extension settings");
    } finally {
      setLoading(false);
    }
  }, [syncFormState]);

  const fetchEvents = useCallback(async () => {
    setEventsLoading(true);
    setEventsError(false);
    try {
      const params: Record<string, string | number> = { limit: 40 };
      if (logsScope === "SELECTED" && selectedExtensionId) {
        params.extensionId = selectedExtensionId;
      }
      if (eventStatusFilter) params.status = eventStatusFilter;
      const res = await api.get<{ events: ExtensionEventItem[] }>("/settings/extensions/events", {
        params,
      });
      setEvents(Array.isArray(res.data?.events) ? res.data.events : []);
    } catch {
      setEvents([]);
      setEventsError(true);
    } finally {
      setEventsLoading(false);
    }
  }, [logsScope, selectedExtensionId, eventStatusFilter]);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (selectedExtensionId) {
      setEvents([]);
      void fetchEvents();
    }
  }, [fetchEvents, selectedExtensionId]);

  const propagateRuntimeRefresh = useCallback(() => {
    triggerExtensionRuntimeRefresh();
    void queryClient.invalidateQueries({ queryKey: ["public-features"] });
  }, [queryClient]);

  const handleToggleExtension = async (ext: RegisteredExtension) => {
    if (!data) return;
    setTogglingId(ext.id);
    const nextActive = !ext.active;

    try {
      const featureParamMap: Record<string, string> = {
        "postbus-india-post": "featurePostbusShipping",
        "whatsapp-business": "featureWhatsappChat",
        "b2b-tax-invoice": "featureB2bTaxInvoice",
        "announcement-bar": "featureAnnouncementBar",
        "pincode-cod-guard": "featurePincodeCodGuard",
        "gift-order-notes": "featureGiftOrderNotes",
      };
      const payload: Record<string, any> = {
        extensionId: ext.id,
        active: nextActive,
      };
      if (featureParamMap[ext.id]) {
        payload[featureParamMap[ext.id]] = nextActive;
      }

      const res = await api.put<ExtensionSettingsResponse>("/settings/extensions", payload);
      syncFormState(res.data);
      propagateRuntimeRefresh();
      toast.success(`${ext.name} ${nextActive ? "added to your store" : "deactivated"}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || `Failed to update ${ext.name}`);
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingWa(true);
    try {
      const res = await api.put<ExtensionSettingsResponse>("/settings/extensions", {
        extensionId: "whatsapp-business",
        active: waChatEnabled || waNotificationsEnabled,
        whatsappPhone: waPhone.trim(),
        featureWhatsappChat: waChatEnabled,
        featureWhatsappNotifications: waNotificationsEnabled,
      });
      syncFormState(res.data);
      propagateRuntimeRefresh();
      toast.success("WhatsApp Business extension configuration saved");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save WhatsApp settings");
    } finally {
      setSavingWa(false);
    }
  };

  const handleSavePostBus = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPb(true);
    setPbTestResult(null);
    try {
      if (!data?.postbus?.enabled) {
        await api.put("/settings/extensions", {
          extensionId: "postbus-india-post",
          active: true,
          featurePostbusShipping: true,
        });
      }

      await api.put("/extensions/postbus/config", {
        apiUrl: pbApiUrl.trim(),
        ...(pbApiKey.trim() ? { apiKey: pbApiKey.trim() } : {}),
        ...(pbWebhookSecret.trim() ? { webhookSecret: pbWebhookSecret.trim() } : {}),
        autoSyncOnConfirm: pbAutoSync,
        autoBookOnConfirm: pbAutoBook,
        defaultWeightGrams: Math.max(1, Number(pbDefaultWeight) || 500),
        defaultServiceCode: pbDefaultService.trim(),
      });

      await fetchSettings();
      propagateRuntimeRefresh();
      toast.success("PostBus India Post credentials & defaults saved");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save PostBus configuration");
    } finally {
      setSavingPb(false);
    }
  };

  const handleSaveB2b = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingB2b(true);
    try {
      if (!data?.b2bTaxInvoice?.enabled) {
        await api.put("/settings/extensions", {
          extensionId: "b2b-tax-invoice",
          active: true,
          featureB2bTaxInvoice: true,
        });
      }

      const cleanGstin = b2bGstin.trim().toUpperCase();
      await api.put("/extensions/b2b-tax-invoice/config", {
        legalName: b2bLegalName.trim(),
        gstin: cleanGstin,
        stateCode: b2bStateCode.trim() || (cleanGstin.length >= 2 ? cleanGstin.slice(0, 2) : ""),
        defaultHsnCode: b2bDefaultHsn.trim(),
        gstRatePercent: Math.min(28, Math.max(0, Number(b2bGstRate) || 0)),
        invoicePrefix: b2bInvoicePrefix.trim() || "TAX-",
        includeTaxBreakdown: b2bIncludeTaxBreakdown,
      });

      await fetchSettings();
      propagateRuntimeRefresh();
      toast.success("B2B GST Tax Invoice settings saved");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save B2B GST settings");
    } finally {
      setSavingB2b(false);
    }
  };

  const handleTestPostBus = async () => {
    setTestingPb(true);
    setPbTestResult(null);
    try {
      const res = await api.get("/extensions/postbus/status");
      const merchant = res.data?.merchant;
      if (merchant?.connected) {
        setPbTestResult({ ok: true, message: "Connected cleanly to PostBus Merchant API v1" });
        toast.success("PostBus API connection verified");
      } else if (!res.data?.configured) {
        setPbTestResult({ ok: false, message: "Save a valid PostBus Merchant API key first." });
      } else {
        setPbTestResult({
          ok: false,
          message: merchant?.error || "PostBus API verification returned an error.",
        });
      }
    } catch (err: any) {
      const msg =
        err?.response?.status === 404
          ? "Enable PostBus extension first before testing live API connection."
          : err?.response?.data?.message || "PostBus status request failed.";
      setPbTestResult({ ok: false, message: msg });
    } finally {
      setTestingPb(false);
    }
  };

  const webhookUrl = useMemo(() => {
    if (typeof window === "undefined") return "/api/extensions/postbus/webhook";
    return `${window.location.origin}/api/extensions/postbus/webhook`;
  }, []);

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      toast.success("PostBus webhook URL copied");
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      toast.error("Copy failed — select and copy manually");
    }
  };

  const extensions = data?.extensions || [];
  const activeCount = extensions.filter((e) => e.active).length;
  const selectedExt = extensions.find((e) => e.id === selectedExtensionId) || null;
  const selectedMeta = selectedExt ? getBrandMeta(selectedExt.id, selectedExt.name) : null;
  const descriptions: Record<string, string> = {
    "whatsapp-business": "Let customers reach your store and order through WhatsApp.",
    "postbus-india-post": "Connect your PostBus account to manage shipments and tracking.",
    "b2b-tax-invoice": "Add business details and GST information to customer invoices.",
    "announcement-bar": "Share promotions and timely updates across your storefront.",
    "pincode-cod-guard": "Show delivery estimates and manage cash-on-delivery availability.",
    "gift-order-notes": "Collect gift messages and delivery instructions at checkout.",
    "sample-custom-alerts": "Explore a developer example of an order event handler.",
  };
  const visibleExtensions = extensions.filter((ext) => {
    const meta = getBrandMeta(ext.id, ext.name);
    const matchesSearch = `${ext.name} ${meta.shortName} ${meta.category} ${descriptions[ext.id] || ext.description}`.toLowerCase().includes(search.trim().toLowerCase());
    return matchesSearch && (catalogFilter === "all" || ext.active);
  });
  const needsSetup = (ext: RegisteredExtension) => ext.active && ext.id === "postbus-india-post" && !data?.postbus?.configured;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      {!selectedExt && (
        <>
          <div className="relative overflow-hidden rounded-3xl bg-slate-950 px-6 py-8 text-white sm:px-9 sm:py-10">
            <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-24 h-72 w-72 rounded-full bg-indigo-500/25 blur-3xl" />
            <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-2xl">
                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-indigo-100"><Sparkles className="h-3.5 w-3.5" /> Made for your store</div>
                <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Make your store do more.</h1>
                <p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">Discover tools for shipping, marketing, checkout and more. Add the ones that fit your business and set them up in a few steps.</p>
              </div>
              <div className="flex shrink-0 items-center gap-5 rounded-2xl border border-white/10 bg-white/5 px-5 py-4">
                <div><div className="text-2xl font-bold">{extensions.length}</div><div className="text-xs text-slate-400">Available tools</div></div>
                <div className="h-9 w-px bg-white/15" />
                <div><div className="text-2xl font-bold">{activeCount}</div><div className="text-xs text-slate-400">Active in your store</div></div>
              </div>
            </div>
          </div>
          {!canManageExtensions && <div data-testid="extensions-readonly-banner" className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><ShieldCheck className="h-4 w-4 shrink-0" /> You can browse extensions. Ask an administrator to add or configure them.</div>}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Your extension library</p><h2 className="mt-1 text-xl font-bold text-slate-900">Find your next tool</h2><p className="mt-1 text-sm text-slate-500">Browse the tools available for this store.</p></div>
            <button type="button" onClick={() => void fetchSettings()} disabled={loading} className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh</button>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex w-fit rounded-xl bg-slate-100 p-1" aria-label="Extension filter">
              <button type="button" aria-pressed={catalogFilter === "all"} onClick={() => setCatalogFilter("all")} className={`rounded-lg px-4 py-2 text-sm font-semibold ${catalogFilter === "all" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>All tools <span className="ml-1 text-xs text-slate-400">{extensions.length}</span></button>
              <button type="button" aria-pressed={catalogFilter === "active"} onClick={() => setCatalogFilter("active")} className={`rounded-lg px-4 py-2 text-sm font-semibold ${catalogFilter === "active" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}>Active <span className="ml-1 text-xs text-slate-400">{activeCount}</span></button>
            </div>
            <label className="relative block w-full sm:max-w-xs"><Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><span className="sr-only">Search extensions</span><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search extensions" className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" /></label>
          </div>
          {loadError && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">Could not load extensions. <button type="button" className="font-semibold underline" onClick={() => void fetchSettings()}>Try again</button></div>}
          {loading && !data && <div role="status" className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">Loading extensions?</div>}
          {!loading && !loadError && visibleExtensions.length === 0 && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><Blocks className="mx-auto h-7 w-7 text-slate-400" /><p className="mt-3 font-semibold text-slate-700">No extensions found</p><p className="mt-1 text-sm text-slate-500">{search ? "Try a different search." : catalogFilter === "active" ? "Add an extension to see it here." : "No extensions are available for this store."}</p></div>}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleExtensions.map((ext) => {
              const meta = getBrandMeta(ext.id, ext.name);
              return <button key={ext.id} type="button" onClick={() => setSelectedExtensionId(ext.id)} data-testid={`extension-card-${ext.id}`} className="group flex min-h-[220px] flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600">
                <div className="flex w-full items-start justify-between gap-3"><span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm ${meta.bgClass}`}>{meta.icon("h-6 w-6")}</span><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${needsSetup(ext) ? "bg-amber-50 text-amber-700" : ext.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{needsSetup(ext) ? "Setup needed" : ext.active ? "Active" : "Available"}</span></div>
                <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-400">{meta.category}</p><h3 className="mt-1 text-base font-bold text-slate-900">{meta.shortName}</h3><p className="mt-2 flex-1 text-sm leading-5 text-slate-500">{descriptions[ext.id] || ext.description}</p>
                <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-indigo-600">{ext.active ? "Manage extension" : "Explore extension"}<ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></span>
              </button>;
            })}
          </div>
        </>
      )}

      {/* Selected Extension Details Workspace */}
      {selectedExt && selectedMeta && (
        <div
          data-testid="selected-extension-detail"
          className="space-y-6 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-6"
        >
          <button type="button" onClick={() => setSelectedExtensionId("")} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-indigo-600"><ArrowLeft className="h-4 w-4" /> Back to extensions</button>
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-5 p-5 sm:p-7 md:flex-row md:items-start md:justify-between">
              <div className="flex min-w-0 gap-4">
                <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl shadow-sm ${selectedMeta.bgClass}`}>{selectedMeta.icon("h-8 w-8")}</div>
                <div><p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">{selectedMeta.category}</p><h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">{selectedExt.name}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{descriptions[selectedExt.id] || selectedExt.description}</p><div className="mt-3 flex flex-wrap items-center gap-2"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${needsSetup(selectedExt) ? "bg-amber-50 text-amber-700" : selectedExt.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{needsSetup(selectedExt) ? "Setup needed" : selectedExt.active ? "Active in your store" : "Available to add"}</span><span className="text-xs text-slate-400">Version {selectedExt.version}</span></div></div>
              </div>
              <button type="button" disabled={Boolean(togglingId) || !canManageExtensions} onClick={() => void handleToggleExtension(selectedExt)} className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${selectedExt.active ? "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50" : "bg-indigo-600 text-white hover:bg-indigo-700"}`}>{togglingId === selectedExt.id ? <RefreshCw className="h-4 w-4 animate-spin" /> : selectedExt.active ? <CheckCircle2 className="h-4 w-4" /> : <PlugZap className="h-4 w-4" />}{togglingId === selectedExt.id ? "Updating?" : selectedExt.active ? "Deactivate" : "Add to store"}</button>
            </div>
            <div className="grid gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-4 text-sm text-slate-600 sm:grid-cols-3 sm:px-7"><div><span className="mr-2 font-bold text-indigo-600">01</span>Add to your store</div><div><span className="mr-2 font-bold text-indigo-600">02</span>Configure your settings</div><div><span className="mr-2 font-bold text-indigo-600">03</span>Start using the tool</div></div>
          </div>
          {!canManageExtensions && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">You have view-only access. Ask an administrator to add or configure this extension.</div>}
          {!selectedExt.active && <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-5 text-sm leading-6 text-indigo-900"><strong>Ready when you are.</strong> Add this extension to activate it for your store, then complete any settings below. If it was used before, its saved settings will be retained and may resume automation.</div>}
          {needsSetup(selectedExt) && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><strong>Finish setup.</strong> Add your PostBus credentials below and test the connection before using this integration.</div>}

          {/* Dedicated Config View for the Currently Selected Extension */}
          {selectedExt.active && selectedExt.id === "postbus-india-post" && (
            <form
              onSubmit={handleSavePostBus}
              data-testid="postbus-config-panel"
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-xl bg-amber-50 text-amber-700">
                    <Truck className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      PostBus India Post Settings
                    </h3>
                    <p className="text-xs text-slate-500">
                      Merchant API v1 credentials, booking defaults &amp; signed webhook endpoint
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                    data?.postbus?.configured
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  <KeyRound className="h-3 w-3" />
                  {data?.postbus?.configured
                    ? `Key: ${data.postbus.apiKeyMasked}`
                    : "API Key Not Set"}
                </span>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    PostBus API Base URL
                  </label>
                  <input
                    type="url"
                    value={pbApiUrl}
                    onChange={(e) => setPbApiUrl(e.target.value)}
                    placeholder="https://www.postbus.in/api/merchant/v1"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Merchant API Key {data?.postbus?.configured ? "(leave blank to keep)" : ""}
                    </label>
                    <input
                      type="password"
                      value={pbApiKey}
                      onChange={(e) => setPbApiKey(e.target.value)}
                      placeholder={data?.postbus?.apiKeyMasked || "pb_live_..."}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Webhook Signing Secret{" "}
                      {data?.postbus?.webhookSecretConfigured ? "(configured)" : ""}
                    </label>
                    <input
                      type="password"
                      value={pbWebhookSecret}
                      onChange={(e) => setPbWebhookSecret(e.target.value)}
                      placeholder={data?.postbus?.webhookSecretConfigured ? "••••••••" : "whsec_..."}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Signed Webhook Receiver URL (configure in PostBus dashboard)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={webhookUrl}
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-mono text-slate-600"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopyWebhook()}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      {copiedWebhook ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedWebhook ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Default Parcel Weight (grams)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={pbDefaultWeight}
                      onChange={(e) => setPbDefaultWeight(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Default Service Code (optional)
                    </label>
                    <input
                      type="text"
                      value={pbDefaultService}
                      onChange={(e) => setPbDefaultService(e.target.value)}
                      placeholder="e.g. SP (Speed Post)"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    />
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
                  <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pbAutoSync}
                      onChange={(e) => setPbAutoSync(e.target.checked)}
                      className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span>
                      Auto-sync Storra order to PostBus when order becomes <strong>CONFIRMED</strong>
                    </span>
                  </label>
                  <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pbAutoBook}
                      onChange={(e) => setPbAutoBook(e.target.checked)}
                      className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    <span>
                      Also auto-book India Post shipment immediately after sync
                    </span>
                  </label>
                </div>

                {pbTestResult && (
                  <div
                    className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${
                      pbTestResult.ok
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {pbTestResult.ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    )}
                    <span>{pbTestResult.message}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={testingPb}
                  onClick={() => void handleTestPostBus()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 disabled:opacity-50 cursor-pointer transition-colors"
                >
                  <PlugZap className="h-3.5 w-3.5 text-amber-700" />
                  {testingPb ? "Testing..." : "Test Connection"}
                </button>

                <button
                  type="submit"
                  disabled={savingPb || !canManageExtensions}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingPb ? "Saving..." : "Save PostBus Settings"}
                </button>
              </div>
            </form>
          )}

          {selectedExt.active && selectedExt.id === "whatsapp-business" && (
            <form
              onSubmit={handleSaveWhatsApp}
              data-testid="whatsapp-config-panel"
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between gap-5"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                      <MessageCircle className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        WhatsApp Business Settings
                      </h3>
                      <p className="text-xs text-slate-500">
                        Choose which WhatsApp services to offer.
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                      waChatEnabled
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                    }`}
                  >
                    {waChatEnabled ? "Storefront Active" : "Storefront Off"}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp Support Number (with country code)
                  </label>
                  <input
                    type="text"
                    value={waPhone}
                    onChange={(e) => setWaPhone(e.target.value)}
                    placeholder="+919876543210"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  />
                  <p className="mt-1 text-[11px] text-slate-400">
                    Customers use this number to contact your store.
                  </p>
                </div>

                <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4">
                  <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={waChatEnabled}
                      onChange={(e) => setWaChatEnabled(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>
                      <strong className="block text-slate-900">
                        Storefront Chat &amp; 1-Click Product Order
                      </strong>
                      <span className="text-slate-500">
                        Shows chat and order buttons on the storefront.
                      </span>
                    </span>
                  </label>

                  <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-2 border-t border-slate-200/60">
                    <input
                      type="checkbox"
                      checked={waNotificationsEnabled}
                      onChange={(e) => setWaNotificationsEnabled(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>
                      <strong className="block text-slate-900">
                        Automated WhatsApp Order &amp; Dispatch Alerts
                      </strong>
                      <span className="text-slate-500">
                        Sends order and delivery updates when your messaging service is configured.
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end pt-3 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={savingWa || !canManageExtensions}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingWa ? "Saving..." : "Save WhatsApp Settings"}
                </button>
              </div>
            </form>
          )}

          {selectedExt.active && selectedExt.id === "b2b-tax-invoice" && (
            <form
              onSubmit={handleSaveB2b}
              data-testid="b2b-config-panel"
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                    <ReceiptText className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      B2B GST Tax Invoice Settings
                    </h3>
                    <p className="text-xs text-slate-500">
                      Configure store GSTIN, legal business name, HSN/SAC defaults, and CGST/SGST/IGST invoice breakdown
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                    data?.b2bTaxInvoice?.configured
                      ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                      : "bg-slate-100 text-slate-600 border-slate-200"
                  }`}
                >
                  {data?.b2bTaxInvoice?.gstin
                    ? `GSTIN: ${data.b2bTaxInvoice.gstin}`
                    : data?.b2bTaxInvoice?.configured
                      ? "Seller Profile Set"
                      : "GSTIN Not Set"}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label
                    htmlFor="b2b-legal-name"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Seller Legal / Trade Name
                  </label>
                  <input
                    id="b2b-legal-name"
                    name="legalName"
                    type="text"
                    value={b2bLegalName}
                    onChange={(e) => setB2bLegalName(e.target.value)}
                    placeholder="e.g. Storra Commerce Private Limited"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="b2b-gstin"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Store GSTIN (15 chars)
                  </label>
                  <input
                    id="b2b-gstin"
                    name="gstin"
                    type="text"
                    maxLength={15}
                    value={b2bGstin}
                    onChange={(e) => {
                      const upper = e.target.value.toUpperCase();
                      setB2bGstin(upper);
                      if (upper.length >= 2 && /^\d{2}$/.test(upper.slice(0, 2)) && !b2bStateCode) {
                        setB2bStateCode(upper.slice(0, 2));
                      }
                    }}
                    placeholder="29ABCDE1234F1Z5"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="b2b-state-code"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Seller GST State Code
                  </label>
                  <input
                    id="b2b-state-code"
                    name="stateCode"
                    type="text"
                    maxLength={2}
                    value={b2bStateCode}
                    onChange={(e) => setB2bStateCode(e.target.value)}
                    placeholder="e.g. 29 (KA), 32 (KL)"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="b2b-default-hsn"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Default HSN / SAC Code
                  </label>
                  <input
                    id="b2b-default-hsn"
                    name="defaultHsnCode"
                    type="text"
                    value={b2bDefaultHsn}
                    onChange={(e) => setB2bDefaultHsn(e.target.value)}
                    placeholder="e.g. 0904"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="b2b-gst-rate"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      GST Rate (%)
                    </label>
                    <input
                      id="b2b-gst-rate"
                      name="gstRatePercent"
                      type="number"
                      min={0}
                      max={28}
                      step="0.5"
                      value={b2bGstRate}
                      onChange={(e) => setB2bGstRate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="b2b-invoice-prefix"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Invoice Prefix
                    </label>
                    <input
                      id="b2b-invoice-prefix"
                      name="invoicePrefix"
                      type="text"
                      value={b2bInvoicePrefix}
                      onChange={(e) => setB2bInvoicePrefix(e.target.value)}
                      placeholder="TAX-"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={b2bIncludeTaxBreakdown}
                  onChange={(e) => setB2bIncludeTaxBreakdown(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <span>
                  <strong className="block text-slate-900">
                    Show CGST/SGST or IGST Tax Breakdown &amp; Buyer GSTIN Block on Invoices
                  </strong>
                  <span className="text-slate-500">
                    Automatically splits intra-state vs inter-state GST breakdown and prints buyer GSTIN / PO numbers on invoices.
                  </span>
                </span>
              </label>

              <div className="flex items-center justify-end pt-3 border-t border-slate-100">
                <button
                  type="submit"
                  disabled={savingB2b || !canManageExtensions}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingB2b ? "Saving..." : "Save B2B Invoice Settings"}
                </button>
              </div>
            </form>
          )}

          {selectedExt.active && (selectedExt.id === "announcement-bar" ||
            selectedExt.id === "pincode-cod-guard" ||
            selectedExt.id === "gift-order-notes") && (
            <CommerceExtensionPanels
              selectedExtensionId={selectedExt.id}
              activeIds={extensions.filter((e) => e.active).map((e) => e.id)}
              canManage={canManageExtensions}
              announcementBar={data?.announcementBar}
              pincodeGuard={data?.pincodeGuard}
              giftOrderNotes={data?.giftOrderNotes}
              onSaved={async () => {
                await fetchSettings();
                propagateRuntimeRefresh();
              }}
            />
          )}

          {selectedExt.active && selectedExt.id === "sample-custom-alerts" && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex items-start gap-4">
              <span className="p-2.5 rounded-xl bg-slate-100 text-slate-700 shrink-0">
                <Cpu className="h-5 w-5" />
              </span>
              <div className="space-y-1.5 text-xs text-slate-600">
                <h3 className="text-sm font-bold text-slate-900">
                  Hook Architecture Reference Module
                </h3>
                <p>
                  This extension requires no API keys or store settings. When enabled, it subscribes safely to the{" "}
                  <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-slate-800">
                    order:confirmed
                  </code>{" "}
                  lifecycle hook behind Storra&apos;s 8-second fault-isolation circuit breaker.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Activity & Webhook Delivery Logs */}
      {selectedExt && <section
        data-testid="extension-events-panel"
        className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-slate-100 text-slate-700">
              <Activity className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {logsScope === "SELECTED" && selectedMeta
                  ? `${selectedMeta.shortName} Activity Logs`
                  : "All Extension Activity & Webhook Logs"}
              </h3>
              <p className="text-xs text-slate-500">
                Live audit trail of syncs, webhook deliveries, pincode blocks, gift captures &amp; B2B invoice events (30-day retention)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setLogsScope("SELECTED")}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  logsScope === "SELECTED"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Selected Only
              </button>
              <button
                type="button"
                onClick={() => setLogsScope("ALL")}
                className={`px-3 py-1 rounded-lg font-semibold transition-colors cursor-pointer ${
                  logsScope === "ALL"
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                All Extensions
              </button>
            </div>

            <select
              aria-label="Filter logs by status"
              value={eventStatusFilter}
              onChange={(e) => setEventStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="">All Statuses</option>
              <option value="SUCCESS">SUCCESS</option>
              <option value="ERROR">ERROR</option>
              <option value="INFO">INFO</option>
              <option value="SKIPPED">SKIPPED</option>
            </select>

            <button
              type="button"
              onClick={() => void fetchEvents()}
              disabled={eventsLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${eventsLoading ? "animate-spin text-indigo-600" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {eventsError ? (
          <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">Could not load extension activity. Try refreshing.</p>
        ) : events.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-8 text-center text-xs text-slate-500">
            {eventsLoading
              ? "Loading recent extension events..."
              : `No recent events logged for ${
                  logsScope === "SELECTED" && selectedExt ? selectedExt.id : "this filter"
                }.`}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Extension</th>
                  <th className="py-2 pr-3">Event</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Summary</th>
                  <th className="py-2">Order / Ref</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {events.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(ev.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-slate-700 whitespace-nowrap">
                      {ev.extensionId}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-800 whitespace-nowrap">
                      {ev.eventType}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${getEventStatusBadge(
                          ev.status
                        )}`}
                      >
                        {ev.status}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700 max-w-md">{ev.summary}</td>
                    <td className="py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {ev.externalRef || (ev.orderId ? `#${ev.orderId.slice(-8)}` : "—")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>}
    </div>
  );
};

export default ExtensionManagement;
