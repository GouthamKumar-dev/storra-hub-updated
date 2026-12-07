// frontend/src/extensions/whatsapp-business/whatsappUtils.ts
// Shared helpers for WhatsApp storefront widgets resolving runtime phone configuration.

export const resolveWhatsAppPhone = (runtimePhone?: string): string => {
  return (
    (runtimePhone && runtimePhone.trim()) ||
    ((import.meta as any).env?.VITE_WHATSAPP_PHONE as string) ||
    "919876543210"
  );
};

export const openWhatsAppChatUrl = (phone: string, textMessage: string): void => {
  const cleanPhone = phone.replace(/[^0-9]/g, "");
  const encoded = encodeURIComponent(textMessage);
  window.open(`https://wa.me/${cleanPhone}?text=${encoded}`, "_blank", "noopener,noreferrer");
};
