// frontend/src/extensions/postbus-india-post/PostBusOrderActions.tsx
// Admin order drawer widget injected via <Slot name="admin:order-actions" />
// when the postbus-india-post extension is enabled.

import React, { useCallback, useEffect, useState } from "react";
import { Truck, RefreshCw, FileDown, UploadCloud, Send, AlertCircle, CheckCircle2 } from "lucide-react";
import toast from "react-hot-toast";
import api from "../../utils/api";
import { useStaffPermissions } from "../../context/StaffPermissionContext";

interface PostBusOrderMetadata {
  postbusOrderId?: string;
  postbusOrderNumber?: string;
  shipmentId?: string;
  awb?: string;
  serviceCode?: string;
  serviceName?: string;
  trackingUrl?: string;
  status?: string;
  lastError?: string;
  syncedAt?: string;
  bookedAt?: string;
  updatedAt?: string;
}

export interface PostBusOrderActionsProps {
  order?: {
    id: string;
    orderStatus?: string;
    trackingId?: string;
    trackingLink?: string;
    deliveryPartnerName?: string;
    customMetadata?: Record<string, any>;
  } | null;
  onOrderUpdated?: () => Promise<void> | void;
}

const getStatusBadgeClasses = (status?: string) => {
  const upper = String(status || "").toUpperCase();
  if (upper.includes("DELIVERED")) return "bg-emerald-100 text-emerald-800 border-emerald-200";
  if (upper.includes("BOOKED") || upper.includes("DISPATCH") || upper.includes("TRANSIT")) {
    return "bg-indigo-100 text-indigo-800 border-indigo-200";
  }
  if (upper.includes("QUEUED") || upper.includes("READY")) {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  if (upper.includes("FAIL") || upper.includes("SKIP")) {
    return "bg-rose-100 text-rose-800 border-rose-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
};

export const PostBusOrderActions: React.FC<PostBusOrderActionsProps> = ({
  order,
  onOrderUpdated,
}) => {
  const { hasPermission } = useStaffPermissions();
  const canUpdateOrder = hasPermission("ORDER_UPDATE");
  const initialMeta = (order?.customMetadata?.["postbus-india-post"] || null) as PostBusOrderMetadata | null;
  const [meta, setMeta] = useState<PostBusOrderMetadata | null>(initialMeta);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showBookOptions, setShowBookOptions] = useState(false);
  const [weightGrams, setWeightGrams] = useState<string>("500");
  const [serviceCode, setServiceCode] = useState<string>("");
  const [trackingInfo, setTrackingInfo] = useState<any>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadOrderState = useCallback(async () => {
    if (!order?.id) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/extensions/postbus/orders/${order.id}`);
      if (data?.postbus) {
        setMeta(data.postbus);
      } else {
        setMeta((order.customMetadata?.["postbus-india-post"] || null) as PostBusOrderMetadata | null);
      }
    } catch {
      // Fall back quietly to inline customMetadata if endpoint is unavailable
      setMeta((order?.customMetadata?.["postbus-india-post"] || null) as PostBusOrderMetadata | null);
    } finally {
      setLoading(false);
    }
  }, [order?.id, order?.customMetadata]);

  useEffect(() => {
    setTrackingInfo(null);
    setActionError(null);
  }, [order?.id]);

  useEffect(() => {
    void loadOrderState();
  }, [loadOrderState]);

  if (!order?.id) return null;

  const handleSync = async () => {
    setBusyAction("sync");
    setActionError(null);
    try {
      const { data } = await api.post(`/extensions/postbus/orders/${order.id}/sync`);
      if (data?.postbus) setMeta(data.postbus);
      toast.success("Order synced to PostBus India Post");
      await onOrderUpdated?.();
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Failed to sync order to PostBus";
      setActionError(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleBook = async () => {
    setBusyAction("book");
    setActionError(null);
    try {
      const parsedWeight = Number(weightGrams);
      const payload: Record<string, any> = {};
      if (!Number.isNaN(parsedWeight) && parsedWeight > 0) {
        payload.weight_grams = parsedWeight;
      }
      if (serviceCode.trim()) {
        payload.service_code = serviceCode.trim();
      }
      const { data } = await api.post(`/extensions/postbus/orders/${order.id}/book`, payload);
      if (data?.postbus) setMeta(data.postbus);
      setShowBookOptions(false);
      toast.success("India Post shipment booking requested via PostBus");
      await onOrderUpdated?.();
    } catch (err: any) {
      const msg = err?.response?.data?.message || "PostBus shipment booking failed";
      setActionError(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRefreshTracking = async () => {
    if (!meta?.shipmentId) return;
    setBusyAction("tracking");
    setActionError(null);
    try {
      const { data } = await api.get(`/extensions/postbus/shipments/${meta.shipmentId}/tracking`);
      setTrackingInfo(data?.tracking || data);
      await loadOrderState();
      await onOrderUpdated?.();
      toast.success("PostBus tracking refreshed");
    } catch (err: any) {
      const msg = err?.response?.data?.message || "Could not refresh PostBus tracking";
      setActionError(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadLabel = async () => {
    if (!meta?.shipmentId) return;
    setBusyAction("label");
    setActionError(null);
    try {
      const res = await api.get(`/extensions/postbus/shipments/${meta.shipmentId}/label`, {
        responseType: "blob",
      });
      const blobUrl = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      window.open(blobUrl, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err: any) {
      const msg = err?.response?.data?.message || "India Post shipping label not available yet";
      setActionError(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section
      data-testid="postbus-order-actions"
      className="space-y-3 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/60 to-white p-5"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-lg bg-amber-100 text-amber-800">
            <Truck className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-900">
              PostBus — India Post Fulfillment
            </p>
            <p className="text-[11px] text-slate-500">
              Sync order, book Speed Post / Parcel, inspect tracking & print PDF label
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadgeClasses(
            meta?.status
          )}`}
        >
          {meta?.awb ? <CheckCircle2 className="h-3 w-3" /> : null}
          {loading ? "CHECKING..." : meta?.status || "NOT SYNCED"}
        </span>
      </div>

      {(actionError || meta?.lastError) && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{actionError || meta?.lastError}</span>
        </div>
      )}

      {meta && (meta.postbusOrderNumber || meta.postbusOrderId || meta.awb || meta.shipmentId) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200/70 bg-white p-3.5 text-xs">
          <div>
            <p className="text-[10px] font-semibold uppercase text-slate-400">PostBus Order</p>
            <p className="font-mono font-semibold text-slate-800 break-all">
              {meta.postbusOrderNumber || meta.postbusOrderId || "—"}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase text-slate-400">Shipment ID</p>
            <p className="font-mono font-semibold text-slate-800 break-all">{meta.shipmentId || "—"}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase text-slate-400">AWB / Consignment</p>
            <p className="font-mono font-semibold text-indigo-700 break-all">{meta.awb || "Pending"}</p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase text-slate-400">Service</p>
            <p className="font-semibold text-slate-800 break-words">
              {meta.serviceName || meta.serviceCode || "India Post"}
            </p>
          </div>
        </div>
      )}

      {trackingInfo && (
        <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/40 px-3 py-2 text-xs text-slate-700">
          <span className="font-semibold text-indigo-900">Latest Scan: </span>
          <span>
            {trackingInfo.current_status || trackingInfo.status || JSON.stringify(trackingInfo).slice(0, 140)}
          </span>
        </div>
      )}

      {showBookOptions && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-white p-3">
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              Weight (grams)
            </label>
            <input
              type="number"
              min={1}
              value={weightGrams}
              onChange={(e) => setWeightGrams(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              Service Code (optional)
            </label>
            <input
              type="text"
              placeholder="e.g. SP, BP"
              value={serviceCode}
              onChange={(e) => setServiceCode(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/30"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleBook}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {busyAction === "book" ? "Booking..." : "Confirm Book"}
            </button>
            <button
              type="button"
              onClick={() => setShowBookOptions(false)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {canUpdateOrder && !meta?.postbusOrderId && (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleSync}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <UploadCloud className="h-3.5 w-3.5 text-amber-700" />
            {busyAction === "sync" ? "Syncing..." : "Sync Order to PostBus"}
          </button>
        )}

        {canUpdateOrder && !meta?.awb && (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => setShowBookOptions((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Truck className="h-3.5 w-3.5" />
            Book India Post Shipment
          </button>
        )}

        {meta?.shipmentId && (
          <>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleRefreshTracking}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${busyAction === "tracking" ? "animate-spin" : ""}`} />
              Refresh Tracking
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleDownloadLabel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 text-xs font-semibold text-indigo-800 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <FileDown className="h-3.5 w-3.5" />
              {busyAction === "label" ? "Downloading..." : "Shipping Label PDF"}
            </button>
          </>
        )}
      </div>
    </section>
  );
};

export default PostBusOrderActions;
