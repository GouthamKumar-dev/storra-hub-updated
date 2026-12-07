// backend/src/extensions/b2b-tax-invoice/index.ts
// B2b Tax Invoice
// Self-contained extension module. Executes ONLY when 'b2b-tax-invoice' is listed in ENABLED_EXTENSIONS.

import { StorraExtension } from "../../core/types";
import { hooks } from "../../core/hooks";
import { recordExtensionEvent } from "../../core/extensionEvents";
import logger from "../../utils/logger";
import { B2B_EXTENSION_ID, isValidIndianGstin } from "./config";
import b2bTaxInvoiceRouter from "./routes";
import { B2bTaxInvoiceMetadata } from "./types";

export const B2bTaxInvoiceExtension: StorraExtension = {
  id: B2B_EXTENSION_ID,
  name: "B2b Tax Invoice",
  version: "1.0.0",
  description: "B2B GST Tax Invoicing, seller GSTIN metadata, HSN breakdown, and buyer GSTIN/PO capture",
  mountPath: "/api/extensions/b2b-tax-invoice",
  router: b2bTaxInvoiceRouter,

  init: async () => {
    logger.info("[B2B Tax Invoice] Extension initialized.");

    // Hook: order:confirmed (Safe background execution with 8-second circuit breaker)
    hooks.on("order:confirmed", B2B_EXTENSION_ID, async ({ orderId, order, paymentMethod, customMetadata }) => {
      const resolvedMeta = customMetadata || order?.customMetadata;
      const b2bMeta = resolvedMeta?.[B2B_EXTENSION_ID] as B2bTaxInvoiceMetadata | undefined;
      if (b2bMeta?.buyerGstin || b2bMeta?.requestTaxInvoice) {
        await recordExtensionEvent({
          extensionId: B2B_EXTENSION_ID,
          eventType: "ORDER_B2B_CAPTURED",
          status: "SUCCESS",
          summary: `Captured B2B tax invoice details (${paymentMethod}${b2bMeta.buyerGstin ? `, GSTIN: ${b2bMeta.buyerGstin}` : ""}${b2bMeta.poNumber ? `, PO: ${b2bMeta.poNumber}` : ""})`,
          orderId: String(orderId),
          externalRef: b2bMeta.buyerGstin || b2bMeta.poNumber,
        });
        logger.info(
          `[B2B Tax Invoice] order:confirmed #${orderId} (${paymentMethod}) — buyerGstin=${b2bMeta.buyerGstin || "N/A"}, po=${b2bMeta.poNumber || "N/A"}`
        );
      }
    });

    // Hook: checkout:validate (Non-blocking validation telemetry)
    hooks.on("checkout:validate", B2B_EXTENSION_ID, async ({ customMetadata }) => {
      const data = customMetadata?.[B2B_EXTENSION_ID] as B2bTaxInvoiceMetadata | undefined;
      if (data?.buyerGstin && !isValidIndianGstin(data.buyerGstin)) {
        await recordExtensionEvent({
          extensionId: B2B_EXTENSION_ID,
          eventType: "BUYER_GSTIN_INVALID",
          status: "ERROR",
          summary: `Buyer supplied malformed GSTIN (${data.buyerGstin}) during checkout`,
          externalRef: data.buyerGstin,
        });
        logger.warn(`[B2B Tax Invoice] Invalid buyer GSTIN format supplied: ${data.buyerGstin}`);
      } else if (data) {
        logger.info("[B2B Tax Invoice] Validated B2B buyer invoice metadata on checkout.");
      }
    });
  },
};

export default B2bTaxInvoiceExtension;
