// backend/src/extensions/gift-order-notes/index.ts
import { StorraExtension } from "../../core/types";
import { hooks } from "../../core/hooks";
import { recordExtensionEvent } from "../../core/extensionEvents";
import logger from "../../utils/logger";
import { GIFT_NOTES_EXTENSION_ID } from "./config";
import giftOrderNotesRouter from "./routes";
import { GiftOrderNotesMetadata } from "./types";

export const GiftOrderNotesExtension: StorraExtension = {
  id: GIFT_NOTES_EXTENSION_ID,
  name: "Gift Wrap & Delivery Instructions",
  version: "1.0.0",
  description: "Captures personalized gift messages, packing slip instructions & gate delivery notes across checkout, admin orders & invoices",
  mountPath: "/api/extensions/gift-order-notes",
  router: giftOrderNotesRouter,

  init: async () => {
    logger.info("[Gift Order Notes] Extension initialized.");

    hooks.on("order:confirmed", GIFT_NOTES_EXTENSION_ID, async ({ orderId, order, customMetadata }) => {
      const resolvedMeta = customMetadata || order?.customMetadata;
      const giftMeta = resolvedMeta?.[GIFT_NOTES_EXTENSION_ID] as GiftOrderNotesMetadata | undefined;
      if (giftMeta && (giftMeta.isGift || giftMeta.giftMessage || giftMeta.deliveryInstructions)) {
        await recordExtensionEvent({
          extensionId: GIFT_NOTES_EXTENSION_ID,
          eventType: "GIFT_NOTE_CAPTURED",
          status: "SUCCESS",
          summary: `Captured ${giftMeta.isGift ? "gift wrap + message" : "delivery instructions"}${giftMeta.recipientName ? ` for ${giftMeta.recipientName}` : ""}`,
          orderId: String(orderId),
          externalRef: giftMeta.recipientName || undefined,
        });
      }
    });
  },
};

export default GiftOrderNotesExtension;
