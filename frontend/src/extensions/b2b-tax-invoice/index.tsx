// frontend/src/extensions/b2b-tax-invoice/index.tsx
// Pluggable UI slot components for B2b Tax Invoice

import React from "react";
import { ExtensionFrontendDefinition } from "../registry";
import B2bTaxInvoiceCheckoutWidget from "./B2bTaxInvoiceCheckoutWidget";
import { B2bInvoiceHeaderWidget, B2bInvoiceTaxSummary } from "./B2bInvoiceWidgets";

export { B2bTaxInvoiceCheckoutWidget } from "./B2bTaxInvoiceCheckoutWidget";
export { B2bInvoiceHeaderWidget, B2bInvoiceTaxSummary } from "./B2bInvoiceWidgets";

export const B2bTaxInvoiceExtensionFrontend: ExtensionFrontendDefinition = {
  id: "b2b-tax-invoice",
  name: "B2b Tax Invoice",
  getSlots: () => ({
    "checkout:custom-fields": <B2bTaxInvoiceCheckoutWidget />,
    "invoice:header-extra": <B2bInvoiceHeaderWidget />,
    "invoice:tax-summary": <B2bInvoiceTaxSummary />,
  }),
};

export default B2bTaxInvoiceExtensionFrontend;
