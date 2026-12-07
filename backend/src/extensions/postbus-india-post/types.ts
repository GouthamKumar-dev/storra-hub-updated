// backend/src/extensions/postbus-india-post/types.ts
// Strictly typed PostBus Merchant API v1 & webhook contracts.

export interface PostBusExtensionConfig {
  apiKey: string;
  apiUrl: string;
  webhookSecret: string;
  autoSyncOnConfirm: boolean;
  autoBookOnConfirm: boolean;
  defaultWeightGrams: number;
  defaultServiceCode?: string;
}

export interface PostBusCustomer {
  name: string;
  phone: string;
  email?: string;
}

export interface PostBusShippingAddress {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
}

export interface PostBusLineItem {
  title: string;
  quantity: number;
  unit_price: number;
}

export interface PostBusCreateOrderPayload {
  external_order_id: string;
  customer: PostBusCustomer;
  shipping_address: PostBusShippingAddress;
  line_items: PostBusLineItem[];
  metadata?: Record<string, unknown>;
}

export interface PostBusBookShipmentPayload {
  weight_grams?: number;
  length_cm?: number;
  width_cm?: number;
  height_cm?: number;
  service_code?: string;
}

export interface PostBusWebhookEnvelope {
  id: string;
  type: string;
  api_version?: string;
  created_at?: string;
  data: {
    order_id?: string;
    order_number?: string;
    external_order_id?: string;
    shipment_id?: string;
    awb?: string;
    status?: string;
    previous_status?: string;
    tracking_url?: string;
    error_code?: string;
  };
}

export interface OrderPostBusMetadata {
  postbusOrderId?: string;
  postbusOrderNumber?: string;
  shipmentId?: string;
  awb?: string;
  serviceCode?: string;
  serviceName?: string;
  status?: string;
  trackingUrl?: string;
  lastError?: string;
  processedEventIds?: string[];
  syncedAt?: string;
  bookedAt?: string;
  updatedAt?: string;
}
