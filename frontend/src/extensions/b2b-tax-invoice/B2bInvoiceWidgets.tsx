// frontend/src/extensions/b2b-tax-invoice/B2bInvoiceWidgets.tsx
// Invoice header & GST summary widgets injected into <Slot name="invoice:header-extra" />
// and <Slot name="invoice:tax-summary" /> on InvoicePage.tsx.

import React from "react";
import { ReceiptText, Building2 } from "lucide-react";
import { useExtensionRuntime } from "../../core/Slot";

const INDIAN_STATE_GST_CODES: Record<string, string> = {
  "jammu and kashmir": "01",
  "himachal pradesh": "02",
  punjab: "03",
  chandigarh: "04",
  uttarakhand: "05",
  haryana: "06",
  delhi: "07",
  rajasthan: "08",
  "uttar pradesh": "09",
  bihar: "10",
  sikkim: "11",
  "arunachal pradesh": "12",
  nagaland: "13",
  manipur: "14",
  mizoram: "15",
  tripura: "16",
  meghalaya: "17",
  assam: "18",
  "west bengal": "19",
  jharkhand: "20",
  odisha: "21",
  chhattisgarh: "22",
  "madhya pradesh": "23",
  gujarat: "24",
  maharashtra: "27",
  karnataka: "29",
  goa: "30",
  lakshadweep: "31",
  kerala: "32",
  "tamil nadu": "33",
  puducherry: "34",
  "andaman and nicobar islands": "35",
  telangana: "36",
  "andhra pradesh": "37",
  ladakh: "38",
};

interface InvoiceSlotProps {
  order?: {
    id: string;
    totalAmount: number;
    discountAmount?: number;
    shippingCharge?: number;
    finalAmount: number;
    shippingAddress?: { state?: string };
    customMetadata?: Record<string, any>;
  } | null;
}

export const B2bInvoiceHeaderWidget: React.FC<InvoiceSlotProps> = ({ order }) => {
  const runtime = useExtensionRuntime();
  const seller = runtime.b2bSeller;
  const buyer = order?.customMetadata?.["b2b-tax-invoice"] as Record<string, any> | undefined;

  if (!seller && !buyer) return null;

  return (
    <div data-testid="b2b-invoice-header-meta" className="mt-2 space-y-1 text-[11px] text-gray-600">
      <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-800">
        <ReceiptText className="h-3 w-3" />
        TAX INVOICE {seller?.invoicePrefix && order?.id ? `(${seller.invoicePrefix}${order.id.slice(-8).toUpperCase()})` : ""}
      </div>
      {seller?.legalName && (
        <p className="font-semibold text-gray-800">{seller.legalName}</p>
      )}
      {seller?.gstin && (
        <p className="font-mono text-gray-700">
          Seller GSTIN: <strong className="text-gray-900">{seller.gstin}</strong>
          {seller.stateCode ? ` · State Code: ${seller.stateCode}` : ""}
        </p>
      )}
    </div>
  );
};

export const B2bInvoiceTaxSummary: React.FC<InvoiceSlotProps> = ({ order }) => {
  const runtime = useExtensionRuntime();
  const seller = runtime.b2bSeller;
  const buyer = order?.customMetadata?.["b2b-tax-invoice"] as Record<string, any> | undefined;

  if (!order) return null;
  if (!seller?.includeTaxBreakdown && !buyer?.buyerGstin && !buyer?.buyerLegalName && !buyer?.poNumber) {
    return null;
  }

  const rate = Math.min(28, Math.max(0, Number(seller?.gstRatePercent ?? 18)));
  const taxableValue = Math.max(0, Number(order.totalAmount || 0) - Number(order.discountAmount || 0));
  const gstAmount = rate > 0 ? (taxableValue * rate) / (100 + rate) : 0;
  const baseTaxable = Math.max(0, taxableValue - gstAmount);

  const buyerStateName = String(order.shippingAddress?.state || "").trim().toLowerCase();
  const buyerStateCode =
    buyer?.buyerGstin && /^\d{2}/.test(String(buyer.buyerGstin))
      ? String(buyer.buyerGstin).slice(0, 2)
      : INDIAN_STATE_GST_CODES[buyerStateName] || "";

  const isIntraState = Boolean(
    seller?.stateCode && buyerStateCode && seller.stateCode.trim() === buyerStateCode.trim()
  );

  const fmt = (n: number) => `₹${n.toFixed(2)}`;

  return (
    <div
      data-testid="b2b-invoice-tax-summary"
      className="mx-8 mb-6 rounded-2xl border border-indigo-200/80 bg-indigo-50/30 p-5 text-xs space-y-4"
    >
      {(buyer?.buyerGstin || buyer?.buyerLegalName || buyer?.poNumber) && (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-indigo-200/60 pb-3">
          <div className="space-y-0.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5" /> Buyer GST &amp; Purchase Details
            </p>
            {buyer.buyerLegalName && (
              <p className="font-bold text-gray-900">{buyer.buyerLegalName}</p>
            )}
            {buyer.buyerGstin && (
              <p className="font-mono text-gray-700">
                Buyer GSTIN: <strong className="text-gray-950">{buyer.buyerGstin}</strong>
              </p>
            )}
          </div>
          {buyer.poNumber && (
            <div className="text-left sm:text-right">
              <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-800">
                Purchase Order #
              </p>
              <p className="font-mono font-bold text-gray-900">{buyer.poNumber}</p>
            </div>
          )}
        </div>
      )}

      {seller?.includeTaxBreakdown !== false && rate > 0 && (
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-800">
              GST Tax Summary (Tax-Inclusive @ {rate}%)
            </p>
            {seller?.defaultHsnCode && (
              <span className="font-mono text-[11px] font-semibold text-gray-600">
                HSN/SAC: {seller.defaultHsnCode}
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-indigo-100 bg-white p-3">
            <div>
              <p className="text-[10px] uppercase font-semibold text-gray-400">Taxable Value</p>
              <p className="font-mono font-bold text-gray-900">{fmt(baseTaxable)}</p>
            </div>
            {isIntraState ? (
              <>
                <div>
                  <p className="text-[10px] uppercase font-semibold text-gray-400">
                    CGST ({(rate / 2).toFixed(1)}%)
                  </p>
                  <p className="font-mono font-bold text-gray-900">{fmt(gstAmount / 2)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase font-semibold text-gray-400">
                    SGST ({(rate / 2).toFixed(1)}%)
                  </p>
                  <p className="font-mono font-bold text-gray-900">{fmt(gstAmount / 2)}</p>
                </div>
              </>
            ) : (
              <div>
                <p className="text-[10px] uppercase font-semibold text-gray-400">
                  IGST ({rate}%)
                </p>
                <p className="font-mono font-bold text-gray-900">{fmt(gstAmount)}</p>
              </div>
            )}
            <div>
              <p className="text-[10px] uppercase font-semibold text-gray-400">Total Tax</p>
              <p className="font-mono font-bold text-indigo-700">{fmt(gstAmount)}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
