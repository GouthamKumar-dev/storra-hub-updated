// frontend/src/extensions/b2b-tax-invoice/B2bTaxInvoiceCheckoutWidget.tsx
// Interactive B2B GST & PO capture widget injected into <Slot name="checkout:custom-fields" />.
// Persists buyer GSTIN / legal name / PO number into Order.customMetadata["b2b-tax-invoice"].

import React from "react";
import { Building2, CheckCircle2, FileText } from "lucide-react";
import { useExtensionRuntime } from "../../core/Slot";

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export interface B2bCheckoutMetadata {
  requestTaxInvoice?: boolean;
  buyerGstin?: string;
  buyerLegalName?: string;
  poNumber?: string;
}

export interface B2bTaxInvoiceCheckoutWidgetProps {
  customMetadata?: Record<string, any>;
  onCustomMetadataChange?: (extId: string, patch: Record<string, any> | null) => void;
}

export const B2bTaxInvoiceCheckoutWidget: React.FC<B2bTaxInvoiceCheckoutWidgetProps> = ({
  customMetadata,
  onCustomMetadataChange,
}) => {
  const runtime = useExtensionRuntime();
  const current = (customMetadata?.["b2b-tax-invoice"] || {}) as B2bCheckoutMetadata;
  const enabled = Boolean(current.requestTaxInvoice);
  const buyerGstin = String(current.buyerGstin || "");
  const buyerLegalName = String(current.buyerLegalName || "");
  const poNumber = String(current.poNumber || "");

  const updatePatch = (next: Partial<B2bCheckoutMetadata>, forceActive = true) => {
    if (!forceActive) {
      onCustomMetadataChange?.("b2b-tax-invoice", null);
      return;
    }
    onCustomMetadataChange?.("b2b-tax-invoice", {
      requestTaxInvoice: true,
      buyerGstin,
      buyerLegalName,
      poNumber,
      ...next,
    });
  };

  const gstinTrimmed = buyerGstin.trim().toUpperCase();
  const gstinValid = !gstinTrimmed || GSTIN_REGEX.test(gstinTrimmed);

  return (
    <div
      data-testid="b2b-tax-invoice-checkout"
      className="my-4 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 text-xs"
    >
      <div className="flex items-start justify-between gap-3">
        <label className="flex items-start gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => {
              if (e.target.checked) {
                updatePatch({ requestTaxInvoice: true }, true);
              } else {
                updatePatch({}, false);
              }
            }}
            className="mt-0.5 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
          />
          <div>
            <span className="flex items-center gap-1.5 font-bold text-indigo-950">
              <FileText className="h-3.5 w-3.5 text-indigo-600" />
              Claim B2B GST Tax Invoice (Optional)
            </span>
            <span className="block mt-0.5 text-[11px] text-indigo-900/75">
              Include your GSTIN, legal entity name, or PO number on the tax invoice
              {runtime.b2bSeller?.gstin ? ` (Seller GSTIN: ${runtime.b2bSeller.gstin})` : ""}.
            </span>
          </div>
        </label>
      </div>

      {enabled && (
        <div className="mt-3 pt-3 border-t border-indigo-200/60 space-y-2.5">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-indigo-900 mb-1">
              Buyer GSTIN (15 characters)
            </label>
            <input
              type="text"
              maxLength={15}
              value={buyerGstin}
              onChange={(e) => updatePatch({ buyerGstin: e.target.value.toUpperCase() })}
              placeholder="e.g. 29ABCDE1234F1Z5"
              className={`w-full rounded-xl border bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 ${
                gstinValid
                  ? "border-indigo-200 focus:ring-indigo-500/20"
                  : "border-rose-300 focus:ring-rose-500/20"
              }`}
            />
            {gstinTrimmed && (
              <p
                className={`mt-1 text-[10px] font-semibold flex items-center gap-1 ${
                  gstinValid ? "text-emerald-700" : "text-rose-600"
                }`}
              >
                {gstinValid ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> Valid GSTIN format
                  </>
                ) : (
                  "GSTIN must be 15 alphanumeric characters (e.g. 29ABCDE1234F1Z5)"
                )}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-indigo-900 mb-1">
                Company / Legal Name
              </label>
              <div className="relative">
                <Building2 className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={buyerLegalName}
                  onChange={(e) => updatePatch({ buyerLegalName: e.target.value })}
                  placeholder="Registered business name"
                  className="w-full rounded-xl border border-indigo-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-indigo-900 mb-1">
                Purchase Order # (Optional)
              </label>
              <input
                type="text"
                value={poNumber}
                onChange={(e) => updatePatch({ poNumber: e.target.value })}
                placeholder="e.g. PO-2026-089"
                className="w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default B2bTaxInvoiceCheckoutWidget;
