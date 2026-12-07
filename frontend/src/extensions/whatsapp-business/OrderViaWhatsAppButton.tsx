// frontend/src/extensions/whatsapp-business/OrderViaWhatsAppButton.tsx
// 1-Click "Order via WhatsApp" button on Product Details Page.
// Injected into <Slot name="product:details:extra" />.

import React from "react";
import { MessageCircle } from "lucide-react";
import { FeatureGate } from "../../context/FeatureContext";
import { useExtensionRuntime } from "../../core/Slot";
import { resolveWhatsAppPhone, openWhatsAppChatUrl } from "./whatsappUtils";

export const OrderViaWhatsAppButton: React.FC = () => {
  const { whatsappPhone } = useExtensionRuntime();
  const storePhone = resolveWhatsAppPhone(whatsappPhone);

  const handleOrderViaWhatsApp = () => {
    const pageUrl = window.location.href;
    const pageTitle = document.title || "this product";
    openWhatsAppChatUrl(
      storePhone,
      `Hello! I would like to place an order for:\n📦 *${pageTitle}*\n🔗 Link: ${pageUrl}\n\nPlease confirm availability and delivery options.`
    );
  };

  return (
    <FeatureGate feature="FEATURE_WHATSAPP_CHAT">
      <div className="my-3">
        <button
          onClick={handleOrderViaWhatsApp}
          className="w-full flex items-center justify-center gap-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-2 border-emerald-500/80 font-bold text-xs sm:text-sm py-2.5 px-4 rounded-xl transition-all shadow-xs active:scale-98 cursor-pointer"
        >
          <MessageCircle className="w-5 h-5 text-emerald-600 fill-emerald-600" />
          <span>Quick Order via WhatsApp</span>
        </button>
      </div>
    </FeatureGate>
  );
};

export default OrderViaWhatsAppButton;
