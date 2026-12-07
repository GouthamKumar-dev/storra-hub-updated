// frontend/src/extensions/pincode-cod-guard/PincodeCheckerWidget.tsx
// Product page delivery ETA + COD eligibility checker (<Slot name="product:details:extra" />)
// and Checkout live pincode advisory notice (<Slot name="checkout:custom-fields" />).

import React, { useEffect, useState } from "react";
import { MapPin, CheckCircle2, XCircle, Zap, Truck } from "lucide-react";
import api from "../../utils/api";

const LAST_PINCODE_KEY = "storra_last_checked_pincode";

interface CheckResult {
  pincode: string;
  serviceable: boolean;
  codAvailable: boolean;
  tier: "EXPRESS" | "STANDARD" | "UNSERVICEABLE";
  etaText: string;
  reason?: string;
}

export const ProductPincodeCheckerWidget: React.FC<{ product?: { price?: number } }> = ({ product }) => {
  const [pincode, setPincode] = useState<string>(() => {
    try {
      return typeof window !== "undefined" ? localStorage.getItem(LAST_PINCODE_KEY) || "" : "";
    } catch {
      return "";
    }
  });
  const [result, setResult] = useState<CheckResult | null>(null);
  const [checking, setChecking] = useState(false);

  const runCheck = async (pin: string) => {
    const clean = pin.replace(/\D/g, "").slice(0, 6);
    if (clean.length !== 6) return;
    setChecking(true);
    try {
      const { data } = await api.get<CheckResult>(`/extensions/pincode-cod-guard/check/${clean}`, {
        params: product?.price ? { amount: product.price } : undefined,
      });
      setResult(data);
      try {
        localStorage.setItem(LAST_PINCODE_KEY, clean);
      } catch {}
    } catch {
      setResult(null);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (/^\d{6}$/.test(pincode)) {
      void runCheck(pincode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runCheck(pincode);
  };

  return (
    <div
      data-testid="pincode-checker-widget"
      className="my-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs"
    >
      <div className="flex items-center gap-2 font-bold text-slate-900 mb-2">
        <MapPin className="h-4 w-4 text-emerald-600" />
        <span>Check Delivery ETA &amp; COD Availability</span>
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={pincode}
          onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="Enter 6-digit pincode (e.g. 560001)"
          className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
        />
        <button
          type="submit"
          disabled={checking || pincode.length !== 6}
          className="rounded-xl bg-slate-900 hover:bg-slate-800 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
        >
          {checking ? "Checking..." : "Check"}
        </button>
      </form>

      {result && (
        <div className="mt-2.5 space-y-1 text-[11px]">
          {result.serviceable ? (
            <>
              <div className="flex items-center gap-1.5 font-semibold text-emerald-700">
                {result.tier === "EXPRESS" ? <Zap className="h-3.5 w-3.5 text-amber-500" /> : <Truck className="h-3.5 w-3.5" />}
                <span>
                  {result.tier === "EXPRESS" ? "Express Delivery" : "Standard Delivery"} to{" "}
                  <strong className="font-mono">{result.pincode}</strong>: Est. {result.etaText}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {result.codAvailable ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Pay on Delivery (COD) available
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                    <XCircle className="h-3.5 w-3.5" /> {result.reason || "Online / UPI Prepaid only"}
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-1.5 font-semibold text-rose-700">
              <XCircle className="h-3.5 w-3.5" />
              <span>{result.reason || "Delivery not available for this pincode."}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const CheckoutPincodeNoticeWidget: React.FC<{
  shippingAddress?: { pincode?: string; zipCode?: string };
  finalAmount?: number;
}> = ({ shippingAddress, finalAmount }) => {
  const zip = String(shippingAddress?.pincode || shippingAddress?.zipCode || "").replace(/\D/g, "");
  const [result, setResult] = useState<CheckResult | null>(null);

  useEffect(() => {
    if (!/^\d{6}$/.test(zip)) {
      setResult(null);
      return;
    }
    let active = true;
    api
      .get<CheckResult>(`/extensions/pincode-cod-guard/check/${zip}`, {
        params: finalAmount !== undefined ? { amount: finalAmount } : undefined,
      })
      .then((res) => {
        if (active) setResult(res.data);
      })
      .catch(() => {
        if (active) setResult(null);
      });
    return () => {
      active = false;
    };
  }, [zip, finalAmount]);

  if (!result) return null;

  return (
    <div
      data-testid="checkout-pincode-advisory"
      className={`my-3 rounded-2xl border px-3.5 py-2.5 text-xs ${
        !result.serviceable
          ? "border-rose-200 bg-rose-50 text-rose-900"
          : !result.codAvailable
            ? "border-amber-200 bg-amber-50 text-amber-950"
            : "border-emerald-200 bg-emerald-50/70 text-emerald-950"
      }`}
    >
      {result.serviceable ? (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="font-semibold">
            {result.tier === "EXPRESS" ? "⚡ Express" : "🚚 Standard"} ETA ({result.pincode}): {result.etaText}
          </span>
          {!result.codAvailable && (
            <span className="text-[11px] font-bold text-amber-800">{result.reason}</span>
          )}
        </div>
      ) : (
        <span className="font-semibold">{result.reason}</span>
      )}
    </div>
  );
};
