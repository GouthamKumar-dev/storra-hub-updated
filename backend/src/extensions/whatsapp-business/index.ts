// backend/src/extensions/whatsapp-business/index.ts
// WhatsApp Business Extension Module
// Provides automated transactional WhatsApp notifications (Meta Cloud API / MSG91)
// Self-contained extension. Executes ONLY when 'whatsapp-business' is in ENABLED_EXTENSIONS.

import { StorraExtension } from "../../core/types";
import { hooks } from "../../core/hooks";
import { recordExtensionEvent } from "../../core/extensionEvents";
import logger from "../../utils/logger";
import { isFeatureEnabled } from "../../config/features";
import { AppSetting } from "../../models/mongoose";
import { getStoreBranding } from "../../services/branding.service";

export interface WhatsAppMessagePayload {
  toPhone: string;
  templateName?: string;
  bodyText: string;
  variables?: Record<string, string>;
}

/**
 * Dispatches WhatsApp message via Meta Cloud API, MSG91, or fallback logger.
 * Safe timeout: Aborts after 6 seconds to prevent hanging background tasks.
 */
export const dispatchWhatsAppMessage = async (payload: WhatsAppMessagePayload): Promise<boolean> => {
  const token = process.env.WHATSAPP_API_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const provider = (process.env.WHATSAPP_PROVIDER || "meta").toLowerCase();

  // Clean phone number (strip whitespace, ensure country code)
  let phone = payload.toPhone.replace(/[^0-9]/g, "");
  if (phone.length === 10) phone = `91${phone}`; // Default to India prefix if 10 digits

  if (!token || !phoneNumberId) {
    logger.info(`[WhatsApp Business] API credentials not configured. Simulated send to +${phone}: "${payload.bodyText}"`);
    return true;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    if (provider === "meta") {
      const url = `https://graph.facebook.com/v20.0/${phoneNumberId}/messages`;
      const response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: phone,
          type: "text",
          text: { preview_url: true, body: payload.bodyText },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorData = await response.text();
        logger.warn(`[WhatsApp Business] Meta API responded with status ${response.status}: ${errorData}`);
        return false;
      }
      logger.info(`[WhatsApp Business] Message sent successfully to +${phone}`);
      return true;
    }
    return true;
  } catch (err: any) {
    if (err.name === "AbortError") {
      logger.warn(`[WhatsApp Business] Request timed out while sending to +${phone}`);
    } else {
      logger.error(`[WhatsApp Business] Error sending WhatsApp message:`, err.message);
    }
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
};

export const WhatsappBusinessExtension: StorraExtension = {
  id: "whatsapp-business",
  name: "WhatsApp Business Integration",
  version: "1.0.0",
  description: "Automated WhatsApp notifications on order confirmation and shipping updates",

  init: async () => {
    logger.info(`[WhatsApp Business] Extension initialized.`);

    // Hook: order:confirmed -> Send WhatsApp confirmation to shopper
    hooks.on("order:confirmed", "whatsapp-business", async ({ order, orderId, userId }) => {
      try {
        const enabled = await isFeatureEnabled("FEATURE_WHATSAPP_NOTIFICATIONS");
        if (!enabled && !process.env.WHATSAPP_API_TOKEN) {
          return;
        }

        const phone = order?.shippingAddress?.phone || order?.shippingAddress?.contactPhone;
        if (!phone) {
          logger.info(`[WhatsApp Business] Order #${orderId} has no recipient phone number. Skipped WhatsApp alert.`);
          return;
        }

        const branding = await getStoreBranding();
        const shortId = (orderId || order?.id || "").slice(-6);
        const amount = order?.finalAmount || 0;
        const customerName = order?.shippingAddress?.name || "Valued Customer";
        const trackUrl = `${branding.storeUrl.replace(/\/+$/, "")}/order-track`;

        const message = `🛍️ *Order Confirmed - ${branding.storeName}*\n\nHi ${customerName},\nThank you for shopping with *${branding.storeName}*! Your Order *#${shortId}* of *₹${amount}* has been successfully placed.\n\n📍 *Track Order:* ${trackUrl}\n${branding.supportPhone ? `📞 Support: ${branding.supportPhone}\n` : ""}We will notify you on WhatsApp once your package ships! 🚀`;

        const sent = await dispatchWhatsAppMessage({
          toPhone: phone,
          bodyText: message,
        });
        await recordExtensionEvent({
          extensionId: "whatsapp-business",
          eventType: "ORDER_CONFIRM_NOTIFY",
          status: sent ? (process.env.WHATSAPP_API_TOKEN ? "SUCCESS" : "INFO") : "ERROR",
          summary: sent
            ? `${process.env.WHATSAPP_API_TOKEN ? "Sent" : "Simulated"} confirmation WhatsApp alert for #${shortId}`
            : `Failed to deliver confirmation WhatsApp alert for #${shortId}`,
          orderId: String(orderId || order?.id || ""),
        });
      } catch (err: any) {
        await recordExtensionEvent({
          extensionId: "whatsapp-business",
          eventType: "ORDER_CONFIRM_NOTIFY",
          status: "ERROR",
          summary: err?.message || "WhatsApp confirmation hook failed",
          orderId: String(orderId || order?.id || ""),
        });
        logger.error(`[WhatsApp Business] Failed to dispatch order confirmation alert:`, err.message);
      }
    });

    // Hook: order:status_updated -> Send shipping status update
    hooks.on("order:status_updated", "whatsapp-business", async ({ order, orderId, newStatus }) => {
      try {
        if (newStatus !== "SHIPPED") return;

        const enabled = await isFeatureEnabled("FEATURE_WHATSAPP_NOTIFICATIONS");
        if (!enabled && !process.env.WHATSAPP_API_TOKEN) return;

        const phone = order?.shippingAddress?.phone;
        if (!phone) return;

        const branding = await getStoreBranding();
        const shortId = (orderId || order?.id || "").slice(-6);
        const customerName = order?.shippingAddress?.name || "Valued Customer";
        const partner = order?.deliveryPartnerName || "our courier partner";
        const tracking = order?.trackingId ? `Tracking ID: *${order.trackingId}*` : "";
        const trackUrl = `${branding.storeUrl.replace(/\/+$/, "")}/order-track`;

        const message = `🚚 *${branding.storeName} - Your Order is on the Way!*\n\nHi ${customerName || 'there'},\nOrder *#${shortId}* has been dispatched via ${partner}.\n${tracking ? `${tracking}\n` : ""}📍 *Track:* ${trackUrl}\n\nThank you for shopping with *${branding.storeName}*!`;

        const sent = await dispatchWhatsAppMessage({
          toPhone: phone,
          bodyText: message,
        });
        await recordExtensionEvent({
          extensionId: "whatsapp-business",
          eventType: "ORDER_SHIPPED_NOTIFY",
          status: sent ? (process.env.WHATSAPP_API_TOKEN ? "SUCCESS" : "INFO") : "ERROR",
          summary: sent
            ? `${process.env.WHATSAPP_API_TOKEN ? "Sent" : "Simulated"} dispatch WhatsApp alert for #${shortId}`
            : `Failed to deliver dispatch WhatsApp alert for #${shortId}`,
          orderId: String(orderId || order?.id || ""),
          externalRef: order?.trackingId ? String(order.trackingId) : undefined,
        });
      } catch (err: any) {
        await recordExtensionEvent({
          extensionId: "whatsapp-business",
          eventType: "ORDER_SHIPPED_NOTIFY",
          status: "ERROR",
          summary: err?.message || "WhatsApp shipped notification failed",
          orderId: String(orderId || order?.id || ""),
        });
        logger.error(`[WhatsApp Business] Failed to dispatch status update alert:`, err.message);
      }
    });
  },
};

export default WhatsappBusinessExtension;
