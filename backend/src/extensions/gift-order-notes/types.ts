// backend/src/extensions/gift-order-notes/types.ts
export interface GiftOrderNotesConfig {
  allowGiftMessage: boolean;
  maxMessageLength: number;
  allowGiftWrapOption: boolean;
  giftWrapLabel: string;
  allowDeliveryInstructions: boolean;
  defaultHidePricesOnGift: boolean;
}

export interface GiftOrderNotesMetadata {
  isGift?: boolean;
  recipientName?: string;
  giftMessage?: string;
  hidePricesOnSlip?: boolean;
  deliveryInstructions?: string;
}
