// frontend/src/extensions/gift-order-notes/GiftOrderWidgets.tsx
// Gift wrap & personalized delivery instruction widgets across Checkout, Admin Order Drawer & Invoice.

import React from "react";
import { Gift, MessageSquareHeart, PackageCheck } from "lucide-react";
import { useExtensionRuntime } from "../../core/Slot";

export interface GiftNotesMetadata {
  isGift?: boolean;
  recipientName?: string;
  giftMessage?: string;
  hidePricesOnSlip?: boolean;
  deliveryInstructions?: string;
}

export const GiftOrderCheckoutWidget: React.FC<{
  customMetadata?: Record<string, any>;
  onCustomMetadataChange?: (extId: string, patch: Record<string, any> | null) => void;
}> = ({ customMetadata, onCustomMetadataChange }) => {
  const { giftOrderNotes } = useExtensionRuntime();
  const cfg = giftOrderNotes;
  const current = (customMetadata?.["gift-order-notes"] || {}) as GiftNotesMetadata;

  const isGift = Boolean(current.isGift);
  const recipientName = String(current.recipientName || "");
  const giftMessage = String(current.giftMessage || "");
  const hidePricesOnSlip =
    current.hidePricesOnSlip !== undefined
      ? Boolean(current.hidePricesOnSlip)
      : cfg?.defaultHidePricesOnGift !== false;
  const deliveryInstructions = String(current.deliveryInstructions || "");

  const update = (patch: Partial<GiftNotesMetadata>) => {
    const merged: GiftNotesMetadata = {
      isGift,
      recipientName,
      giftMessage,
      hidePricesOnSlip,
      deliveryInstructions,
      ...patch,
    };
    const hasContent =
      Boolean(merged.isGift) ||
      Boolean(merged.giftMessage?.trim()) ||
      Boolean(merged.deliveryInstructions?.trim());

    onCustomMetadataChange?.("gift-order-notes", hasContent ? merged : null);
  };

  const maxLen = cfg?.maxMessageLength ?? 200;

  return (
    <div
      data-testid="gift-order-notes-checkout"
      className="my-4 rounded-2xl border border-rose-200/80 bg-rose-50/35 p-4 text-xs space-y-3"
    >
      {(cfg?.allowGiftWrapOption ?? true) && (
        <label className="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isGift}
            onChange={(e) => update({ isGift: e.target.checked })}
            className="mt-0.5 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
          />
          <div>
            <span className="flex items-center gap-1.5 font-bold text-rose-950">
              <Gift className="h-3.5 w-3.5 text-rose-600" />
              This is a gift order
            </span>
            <span className="block mt-0.5 text-[11px] text-rose-900/75">
              {cfg?.giftWrapLabel || "Include complimentary gift wrapping & printed gift card"}
            </span>
          </div>
        </label>
      )}

      {isGift && (cfg?.allowGiftMessage ?? true) && (
        <div className="space-y-2.5 border-t border-rose-200/60 pt-3">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-rose-900 mb-1">
              Recipient Name (Optional)
            </label>
            <input
              type="text"
              value={recipientName}
              onChange={(e) => update({ recipientName: e.target.value })}
              placeholder="Recipient name for gift card"
              className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-bold uppercase tracking-wider text-rose-900">
                Gift Card Message
              </label>
              <span className="text-[10px] font-mono text-rose-700">
                {giftMessage.length}/{maxLen}
              </span>
            </div>
            <textarea
              rows={2}
              maxLength={maxLen}
              value={giftMessage}
              onChange={(e) => update({ giftMessage: e.target.value })}
              placeholder="Write a personal note to print inside the package..."
              className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
            />
          </div>
          <label className="flex items-center gap-2 text-[11px] text-rose-900 cursor-pointer">
            <input
              type="checkbox"
              checked={hidePricesOnSlip}
              onChange={(e) => update({ hidePricesOnSlip: e.target.checked })}
              className="rounded border-rose-300 text-rose-600 focus:ring-rose-500"
            />
            Hide item prices on printed gift packing slip
          </label>
        </div>
      )}

      {(cfg?.allowDeliveryInstructions ?? true) && (
        <div className={isGift ? "pt-2 border-t border-rose-200/60" : ""}>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
            Delivery Instructions (Optional)
          </label>
          <input
            type="text"
            maxLength={180}
            value={deliveryInstructions}
            onChange={(e) => update({ deliveryInstructions: e.target.value })}
            placeholder="e.g. Call on arrival, leave with security desk"
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
          />
        </div>
      )}
    </div>
  );
};

export const GiftOrderAdminBanner: React.FC<{
  order?: { customMetadata?: Record<string, any> } | null;
}> = ({ order }) => {
  const gift = order?.customMetadata?.["gift-order-notes"] as GiftNotesMetadata | undefined;
  if (!gift || (!gift.isGift && !gift.giftMessage && !gift.deliveryInstructions)) return null;

  return (
    <section
      data-testid="gift-order-admin-banner"
      className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50/50 p-4 text-xs text-rose-950"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[11px]">
          <Gift className="h-4 w-4 text-rose-600" />
          Gift &amp; Packing Slip Instructions
        </span>
        {gift.hidePricesOnSlip && (
          <span className="rounded-full bg-rose-100 border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-800">
            Hide Prices on Slip
          </span>
        )}
      </div>

      {gift.recipientName && (
        <p>
          <strong className="text-rose-800">Recipient:</strong> {gift.recipientName}
        </p>
      )}
      {gift.giftMessage && (
        <p className="rounded-xl border border-rose-200/70 bg-white px-3 py-2 italic text-slate-800">
          &ldquo;{gift.giftMessage}&rdquo;
        </p>
      )}
      {gift.deliveryInstructions && (
        <p className="flex items-start gap-1.5 text-slate-700">
          <PackageCheck className="h-4 w-4 text-slate-500 shrink-0 mt-0.5" />
          <span>
            <strong>Courier Note:</strong> {gift.deliveryInstructions}
          </span>
        </p>
      )}
    </section>
  );
};

export const GiftSlipInvoiceNote: React.FC<{
  order?: { customMetadata?: Record<string, any> } | null;
}> = ({ order }) => {
  const gift = order?.customMetadata?.["gift-order-notes"] as GiftNotesMetadata | undefined;
  if (!gift || (!gift.isGift && !gift.giftMessage && !gift.deliveryInstructions)) return null;

  return (
    <div
      data-testid="gift-invoice-note"
      className="mx-8 mb-6 rounded-2xl border border-rose-200/80 bg-rose-50/30 p-4 text-xs text-gray-800 space-y-1.5"
    >
      <p className="font-bold text-rose-800 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
        <MessageSquareHeart className="h-3.5 w-3.5" /> Gift &amp; Delivery Note
      </p>
      {gift.recipientName && (
        <p>
          <span className="font-semibold">For:</span> {gift.recipientName}
        </p>
      )}
      {gift.giftMessage && <p className="italic text-gray-700">&ldquo;{gift.giftMessage}&rdquo;</p>}
      {gift.deliveryInstructions && (
        <p className="text-gray-600">
          <span className="font-semibold">Delivery Note:</span> {gift.deliveryInstructions}
        </p>
      )}
    </div>
  );
};
