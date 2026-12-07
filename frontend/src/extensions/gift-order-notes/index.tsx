// frontend/src/extensions/gift-order-notes/index.tsx
import React from "react";
import { ExtensionFrontendDefinition } from "../registry";
import {
  GiftOrderAdminBanner,
  GiftOrderCheckoutWidget,
  GiftSlipInvoiceNote,
} from "./GiftOrderWidgets";

export const GiftOrderNotesExtensionFrontend: ExtensionFrontendDefinition = {
  id: "gift-order-notes",
  name: "Gift Wrap & Delivery Instructions",
  getSlots: () => ({
    "checkout:custom-fields": <GiftOrderCheckoutWidget />,
    "admin:order-actions": <GiftOrderAdminBanner />,
    "invoice:tax-summary": <GiftSlipInvoiceNote />,
  }),
};

export default GiftOrderNotesExtensionFrontend;
