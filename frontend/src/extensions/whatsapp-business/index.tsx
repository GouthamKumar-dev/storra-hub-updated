// frontend/src/extensions/whatsapp-business/index.tsx
// WhatsApp Business Frontend Extension Definition
// Injects Storefront Floating Chat & 1-Click Ordering via Slots.

import React from "react";
import { ExtensionFrontendDefinition } from "../registry";
import FloatingWhatsAppChat from "./FloatingWhatsAppChat";
import OrderViaWhatsAppButton from "./OrderViaWhatsAppButton";

export const WhatsappBusinessExtensionFrontend: ExtensionFrontendDefinition = {
  id: "whatsapp-business",
  name: "WhatsApp Business Integration",
  getSlots: () => ({
    "product:details:extra": <OrderViaWhatsAppButton />,
    "global:floating-widgets": <FloatingWhatsAppChat />,
  }),
};

export default WhatsappBusinessExtensionFrontend;
