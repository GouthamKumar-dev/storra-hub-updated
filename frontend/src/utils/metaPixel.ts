// src/utils/metaPixel.ts
// Helper functions to track standard Meta (Facebook) Pixel events:
// PageView, ViewContent, AddToCart, InitiateCheckout, Purchase, etc.

declare global {
  interface Window {
    fbq?: (...args: any[]) => void;
    _fbq?: any;
  }
}

/** Check if fbq is loaded and available */
export const isMetaPixelReady = (): boolean => {
  return typeof window !== "undefined" && typeof window.fbq === "function";
};

/** Track PageView on route navigation */
export const trackMetaPageView = (): void => {
  if (isMetaPixelReady()) {
    window.fbq!("track", "PageView");
  }
};

/** Track ViewContent when viewing a single product page */
export const trackMetaViewContent = (product: {
  id?: string;
  name?: string;
  price?: number;
  category?: string;
  currency?: string;
  content_ids?: string[];
  content_name?: string;
  content_type?: string;
  value?: number;
}): void => {
  if (isMetaPixelReady()) {
    window.fbq!("track", "ViewContent", {
      content_name: product.content_name ?? product.name,
      content_ids: product.content_ids ?? (product.id ? [product.id] : []),
      content_type: product.content_type || "product",
      value: product.value ?? product.price ?? 0,
      currency: product.currency || "INR",
      content_category: product.category,
    });
  }
};

/** Track AddToCart when customer adds an item to their cart */
export const trackMetaAddToCart = (item: {
  id?: string;
  name?: string;
  price?: number;
  quantity?: number;
  currency?: string;
  content_ids?: string[];
  content_name?: string;
  content_type?: string;
  value?: number;
}): void => {
  if (isMetaPixelReady()) {
    window.fbq!("track", "AddToCart", {
      content_name: item.content_name ?? item.name,
      content_ids: item.content_ids ?? (item.id ? [item.id] : []),
      content_type: item.content_type || "product",
      value: item.value ?? (item.price ?? 0) * (item.quantity || 1),
      currency: item.currency || "INR",
    });
  }
};

/** Track InitiateCheckout when customer enters the checkout page */
export const trackMetaInitiateCheckout = (data: {
  numItems?: number;
  totalValue?: number;
  currency?: string;
  content_ids?: string[];
  num_items?: number;
  value?: number;
}): void => {
  if (isMetaPixelReady()) {
    window.fbq!("track", "InitiateCheckout", {
      ...(data.content_ids ? { content_ids: data.content_ids } : {}),
      num_items: data.num_items ?? data.numItems ?? 1,
      value: data.value ?? data.totalValue ?? 0,
      currency: data.currency || "INR",
    });
  }
};

/** Track Purchase when an order is successfully completed */
export const trackMetaPurchase = (order: {
  orderId?: string;
  amount?: number;
  currency?: string;
  numItems?: number;
  content_ids?: string[];
  num_items?: number;
  value?: number;
}): void => {
  if (isMetaPixelReady()) {
    window.fbq!("track", "Purchase", {
      ...(order.content_ids ? { content_ids: order.content_ids } : {}),
      content_type: "product",
      value: order.value ?? order.amount ?? 0,
      currency: order.currency || "INR",
      ...(order.orderId ? { order_id: order.orderId } : {}),
      num_items: order.num_items ?? order.numItems ?? 1,
    });
  }
};
