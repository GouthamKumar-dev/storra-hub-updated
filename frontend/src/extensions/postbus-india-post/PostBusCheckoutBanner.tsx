// frontend/src/extensions/postbus-india-post/PostBusCheckoutBanner.tsx
// Lightweight India Post (PostBus) delivery info widget injected into
// <Slot name="checkout:custom-fields" /> without modifying CheckoutPage.tsx.

import React from "react";
import { Truck, ShieldCheck } from "lucide-react";
import { FeatureGate } from "../../context/FeatureContext";

export const PostBusCheckoutBanner: React.FC = () => {
  return (
    <FeatureGate feature="FEATURE_POSTBUS_SHIPPING">
      <div className="my-4 rounded-2xl border border-amber-200/90 bg-amber-50/70 p-3.5 text-xs text-amber-950 shadow-2xs">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <Truck className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 font-bold text-amber-950">
              <span>India Post Dispatch (PostBus Tracked)</span>
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            </div>
            <p className="mt-0.5 text-[11px] leading-relaxed text-amber-900/80">
              Your consignment will be booked through PostBus for nationwide India Post pincode coverage with live AWB tracking updates.
            </p>
          </div>
        </div>
      </div>
    </FeatureGate>
  );
};

export default PostBusCheckoutBanner;
