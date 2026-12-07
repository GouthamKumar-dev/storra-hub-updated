// frontend/src/extensions/whatsapp-business/FloatingWhatsAppChat.tsx
// Floating WhatsApp Chat Button with pulse badge
// Renders only when FEATURE_WHATSAPP_CHAT is enabled for the store.

import React from "react";
import { MessageCircle } from "lucide-react";
import { FeatureGate } from "../../context/FeatureContext";
import { useBranding } from "../../context/BrandingContext";
import { useExtensionRuntime } from "../../core/Slot";
import { resolveWhatsAppPhone, openWhatsAppChatUrl } from "./whatsappUtils";

export const FloatingWhatsAppChat: React.FC = () => {
  const { branding } = useBranding();
  const { whatsappPhone } = useExtensionRuntime();
  const storePhone = resolveWhatsAppPhone(whatsappPhone);

  const handleOpenWhatsApp = () => {
    openWhatsAppChatUrl(
      storePhone,
      `Hi ${branding.companyName || "Store"}, I have a question about products on your website.`
    );
  };

  return (
    <FeatureGate feature="FEATURE_WHATSAPP_CHAT">
      <div className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-50 flex items-center group">
        {/* Tooltip on hover */}
        <div className="mr-3 hidden sm:block opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 text-white text-xs font-semibold py-1.5 px-3 rounded-xl shadow-lg pointer-events-none whitespace-nowrap">
          Chat with us on WhatsApp 👋
        </div>

        {/* Floating Green WhatsApp Button */}
        <button
          onClick={handleOpenWhatsApp}
          className="relative bg-[#25D366] hover:bg-[#20ba5a] text-white p-3.5 rounded-full shadow-xl hover:shadow-2xl transition-all transform hover:scale-110 active:scale-95 flex items-center justify-center cursor-pointer"
          aria-label="Chat on WhatsApp"
        >
          {/* Green pulse ring */}
          <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500 border-2 border-white" />
          </span>

          <MessageCircle className="w-6 h-6 fill-white" />
        </button>
      </div>
    </FeatureGate>
  );
};

export default FloatingWhatsAppChat;
