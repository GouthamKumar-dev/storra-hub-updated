// backend/src/extensions/gift-order-notes/config.ts
import mongoose from "mongoose";
import { AppSetting } from "../../models/mongoose";
import { GiftOrderNotesConfig } from "./types";

export const GIFT_NOTES_EXTENSION_ID = "gift-order-notes";
export const GIFT_NOTES_CONFIG_KEY = "GIFT_ORDER_NOTES_CONFIG";

export const DEFAULT_GIFT_NOTES_CONFIG: GiftOrderNotesConfig = {
  allowGiftMessage: true,
  maxMessageLength: 200,
  allowGiftWrapOption: true,
  giftWrapLabel: "Include complimentary gift wrapping & printed gift card",
  allowDeliveryInstructions: true,
  defaultHidePricesOnGift: true,
};

export const getGiftOrderNotesConfig = async (): Promise<GiftOrderNotesConfig> => {
  if (mongoose.connection.readyState !== 1) {
    return { ...DEFAULT_GIFT_NOTES_CONFIG };
  }

  const row = await AppSetting.findOne({ key: GIFT_NOTES_CONFIG_KEY }).lean();
  const saved = (row?.value && typeof row.value === "object" ? row.value : {}) as Record<string, any>;

  return {
    allowGiftMessage: saved.allowGiftMessage !== false,
    maxMessageLength: Math.min(500, Math.max(40, Number(saved.maxMessageLength ?? 200) || 200)),
    allowGiftWrapOption: saved.allowGiftWrapOption !== false,
    giftWrapLabel: String(saved.giftWrapLabel ?? DEFAULT_GIFT_NOTES_CONFIG.giftWrapLabel).trim() || DEFAULT_GIFT_NOTES_CONFIG.giftWrapLabel,
    allowDeliveryInstructions: saved.allowDeliveryInstructions !== false,
    defaultHidePricesOnGift: saved.defaultHidePricesOnGift !== false,
  };
};
