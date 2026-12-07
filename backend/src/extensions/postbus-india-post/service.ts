// backend/src/extensions/postbus-india-post/service.ts
// Domain bridge translating Storra orders/items into PostBus Merchant API v1 payloads
// and persisting PostBus sync/AWB/event state safely inside Order.customMetadata.

import { Order, OrderItem, User } from "../../models/mongoose";
import { recordExtensionEvent } from "../../core/extensionEvents";
import logger from "../../utils/logger";
import { PostBusClient } from "./client";
import { getPostBusConfig, POSTBUS_EXTENSION_ID } from "./config";
import {
  OrderPostBusMetadata,
  PostBusBookShipmentPayload,
  PostBusCreateOrderPayload,
  PostBusWebhookEnvelope,
} from "./types";

const normalizeIndianPhone = (raw?: string): string => {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
};

const normalizePincode = (raw?: string): string => {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 6 ? digits.slice(0, 6) : digits;
};

export async function updateOrderPostBusMetadata(
  orderId: string,
  patch: Partial<OrderPostBusMetadata>
): Promise<OrderPostBusMetadata> {
  const order = await Order.findById(orderId).select("customMetadata").lean();
  if (!order) throw new Error(`Order ${orderId} not found`);

  const meta = (order.customMetadata && typeof order.customMetadata === "object"
    ? order.customMetadata
    : {}) as Record<string, any>;

  const prev = (meta[POSTBUS_EXTENSION_ID] || {}) as OrderPostBusMetadata;
  const next: OrderPostBusMetadata = {
    ...prev,
    ...patch,
    updatedAt: new Date().toISOString(),
  };

  await Order.updateOne(
    { _id: orderId },
    {
      $set: {
        [`customMetadata.${POSTBUS_EXTENSION_ID}`]: next,
        updatedAt: new Date(),
      },
    }
  );
  return next;
}

export async function buildPostBusOrderPayload(orderId: string): Promise<PostBusCreateOrderPayload> {
  const order = await Order.findById(orderId).lean();
  if (!order) throw new Error(`Order ${orderId} not found`);

  const [customer, items] = await Promise.all([
    User.findById(order.userId).select("username email phone").lean(),
    OrderItem.find({ orderId: order._id }).lean(),
  ]);

  const addr = (order.shippingAddress || {}) as Record<string, any>;
  const customerName = String(addr.name || customer?.username || "Customer").trim();
  const phone = normalizeIndianPhone(addr.phone || customer?.phone);
  const pincode = normalizePincode(addr.zipCode || addr.pincode);
  const line1 = String(addr.fullAddress || addr.addressLine1 || addr.locality || "Address").trim();
  const city = String(addr.city || addr.locality || "").trim();
  const state = String(addr.state || "").trim();

  if (phone.length !== 10 || pincode.length !== 6 || !line1 || !city || !state) {
    throw new Error("Order shippingAddress lacks required PostBus fields (10-digit phone, 6-digit pincode, line1, city, state).");
  }

  return {
    external_order_id: String(order._id),
    customer: {
      name: customerName,
      phone,
      ...(customer?.email ? { email: customer.email } : {}),
    },
    shipping_address: {
      line1,
      ...(addr.landmark ? { line2: String(addr.landmark) } : {}),
      city,
      state,
      pincode,
    },
    line_items:
      items.length > 0
        ? items.map((it: any) => ({
            title: String(it.productName || "Item"),
            quantity: Math.max(1, Number(it.quantity || 1)),
            unit_price: Number(it.price || 0),
          }))
        : [{ title: `Order #${String(order._id).slice(-6)}`, quantity: 1, unit_price: Number(order.finalAmount || 0) }],
    metadata: {
      source: "storra",
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      finalAmount: order.finalAmount,
    },
  };
}

export async function syncOrderToPostBus(orderId: string): Promise<OrderPostBusMetadata> {
  const order = await Order.findById(orderId).lean();
  if (!order) throw new Error(`Order ${orderId} not found`);

  const existing = (order.customMetadata as any)?.[POSTBUS_EXTENSION_ID] as OrderPostBusMetadata | undefined;
  if (existing?.postbusOrderId) {
    return existing;
  }

  const config = await getPostBusConfig();
  if (!config.apiKey) {
    await recordExtensionEvent({
      extensionId: POSTBUS_EXTENSION_ID,
      eventType: "ORDER_SYNC_SKIPPED",
      status: "SKIPPED",
      summary: "Skipped PostBus order sync: API key not configured",
      orderId,
    });
    return updateOrderPostBusMetadata(orderId, {
      status: "SKIPPED_NO_API_KEY",
      lastError: "PostBus Merchant API key not configured",
    });
  }

  const payload = await buildPostBusOrderPayload(orderId);
  const client = new PostBusClient(config);
  const res = await client.createOrder(payload, `storra-${orderId}-create`);

  if (!res.ok) {
    await recordExtensionEvent({
      extensionId: POSTBUS_EXTENSION_ID,
      eventType: "ORDER_SYNC_FAILED",
      status: "ERROR",
      summary: res.errorMessage || "PostBus order creation failed",
      orderId,
    });
    await updateOrderPostBusMetadata(orderId, {
      status: "SYNC_FAILED",
      lastError: res.errorMessage || res.errorCode,
    });
    throw new Error(res.errorMessage || "PostBus order creation failed");
  }

  const pbOrder = res.data?.order ?? res.data ?? {};
  const postbusOrderId = String(pbOrder.id || pbOrder.order_id || "");
  await recordExtensionEvent({
    extensionId: POSTBUS_EXTENSION_ID,
    eventType: "ORDER_SYNCED",
    status: "SUCCESS",
    summary: `Synced order to PostBus (${pbOrder.order_number || postbusOrderId})`,
    orderId,
    externalRef: String(pbOrder.order_number || postbusOrderId),
  });
  return updateOrderPostBusMetadata(orderId, {
    postbusOrderId,
    postbusOrderNumber: pbOrder.order_number,
    status: pbOrder.status || "READY",
    lastError: undefined,
    syncedAt: new Date().toISOString(),
  });
}

export async function bookOrderOnPostBus(
  orderId: string,
  bookPayload?: PostBusBookShipmentPayload
): Promise<OrderPostBusMetadata> {
  const config = await getPostBusConfig();
  if (!config.apiKey) {
    throw new Error("PostBus API key is not configured.");
  }

  const meta = await syncOrderToPostBus(orderId);
  if (!meta.postbusOrderId) {
    throw new Error("Order could not be synced to PostBus before booking.");
  }

  const client = new PostBusClient(config);
  const payload: PostBusBookShipmentPayload = {
    weight_grams: bookPayload?.weight_grams ?? config.defaultWeightGrams,
    ...(bookPayload?.length_cm ? { length_cm: bookPayload.length_cm } : {}),
    ...(bookPayload?.width_cm ? { width_cm: bookPayload.width_cm } : {}),
    ...(bookPayload?.height_cm ? { height_cm: bookPayload.height_cm } : {}),
    ...(bookPayload?.service_code || config.defaultServiceCode
      ? { service_code: bookPayload?.service_code || config.defaultServiceCode }
      : {}),
  };

  const res = await client.bookShipment(meta.postbusOrderId, payload, `storra-${orderId}-book`);
  if (!res.ok) {
    await recordExtensionEvent({
      extensionId: POSTBUS_EXTENSION_ID,
      eventType: "SHIPMENT_BOOK_FAILED",
      status: "ERROR",
      summary: res.errorMessage || "PostBus booking request failed",
      orderId,
      externalRef: meta.postbusOrderId,
    });
    await updateOrderPostBusMetadata(orderId, {
      status: "BOOKING_FAILED",
      lastError: res.errorMessage || res.errorCode,
    });
    throw new Error(res.errorMessage || "PostBus booking request failed");
  }

  const shipment = res.data?.shipment ?? res.data ?? {};
  const nextMeta = await updateOrderPostBusMetadata(orderId, {
    shipmentId: shipment.id || shipment.shipment_id || meta.shipmentId,
    awb: shipment.awb || shipment.barcode || meta.awb,
    serviceCode: shipment.service_code || payload.service_code || meta.serviceCode,
    serviceName: shipment.service_name || meta.serviceName,
    status: shipment.status || shipment.state || "QUEUED",
    trackingUrl: shipment.tracking_url || meta.trackingUrl,
    lastError: undefined,
    bookedAt: new Date().toISOString(),
  });

  await recordExtensionEvent({
    extensionId: POSTBUS_EXTENSION_ID,
    eventType: "SHIPMENT_BOOKED",
    status: "SUCCESS",
    summary: `India Post shipment requested (${nextMeta.awb ? `AWB: ${nextMeta.awb}` : nextMeta.shipmentId || nextMeta.status})`,
    orderId,
    externalRef: String(nextMeta.awb || nextMeta.shipmentId || ""),
  });

  if (nextMeta.awb || nextMeta.trackingUrl) {
    await Order.updateOne(
      { _id: orderId },
      {
        $set: {
          ...(nextMeta.awb ? { trackingId: nextMeta.awb, deliveryPartnerName: "India Post (PostBus)" } : {}),
          ...(nextMeta.trackingUrl ? { trackingLink: nextMeta.trackingUrl } : {}),
          updatedAt: new Date(),
        },
      }
    );
  }
  return nextMeta;
}

export async function applyPostBusWebhookEvent(
  envelope: PostBusWebhookEnvelope
): Promise<{ duplicate: boolean; matchedOrderId?: string }> {
  const { id: eventId, type, data } = envelope;
  let order = null as any;

  if (data?.external_order_id && /^[0-9a-fA-F]{24}$/.test(data.external_order_id)) {
    order = await Order.findById(data.external_order_id);
  }
  if (!order && data?.order_id) {
    order = await Order.findOne({ [`customMetadata.${POSTBUS_EXTENSION_ID}.postbusOrderId`]: data.order_id });
  }
  if (!order && data?.shipment_id) {
    order = await Order.findOne({ [`customMetadata.${POSTBUS_EXTENSION_ID}.shipmentId`]: data.shipment_id });
  }

  if (!order) {
    await recordExtensionEvent({
      extensionId: POSTBUS_EXTENSION_ID,
      eventType: `WEBHOOK:${type}`,
      status: "INFO",
      summary: `Webhook event ${eventId} ignored (no matching order)`,
      externalRef: String(data?.awb || data?.shipment_id || data?.order_id || eventId),
    });
    logger.info(`[PostBus] Webhook event ${eventId} (${type}) ignored — no matching local order.`);
    return { duplicate: false };
  }

  const meta = (order.customMetadata && typeof order.customMetadata === "object"
    ? { ...order.customMetadata }
    : {}) as Record<string, any>;
  const pbMeta: OrderPostBusMetadata = { ...(meta[POSTBUS_EXTENSION_ID] || {}) };
  const processed = Array.isArray(pbMeta.processedEventIds) ? [...pbMeta.processedEventIds] : [];

  // Idempotent at-least-once delivery deduplication on envelope.id
  if (processed.includes(eventId)) {
    await recordExtensionEvent({
      extensionId: POSTBUS_EXTENSION_ID,
      eventType: `WEBHOOK:${type}`,
      status: "INFO",
      summary: `Duplicate webhook event ${eventId} ignored cleanly`,
      orderId: String(order._id),
      externalRef: String(data?.awb || pbMeta.awb || eventId),
    });
    return { duplicate: true, matchedOrderId: String(order._id) };
  }

  processed.push(eventId);
  pbMeta.processedEventIds = processed.slice(-50);
  if (data.order_id) pbMeta.postbusOrderId = data.order_id;
  if (data.order_number) pbMeta.postbusOrderNumber = data.order_number;
  if (data.shipment_id) pbMeta.shipmentId = data.shipment_id;
  if (data.awb) pbMeta.awb = data.awb;
  if (data.status) pbMeta.status = data.status;
  if (data.tracking_url) pbMeta.trackingUrl = data.tracking_url;
  if (data.error_code) pbMeta.lastError = data.error_code;
  pbMeta.updatedAt = new Date().toISOString();

  const updateFields: Record<string, any> = {
    [`customMetadata.${POSTBUS_EXTENSION_ID}`]: pbMeta,
    updatedAt: new Date(),
  };

  if (data.awb) {
    updateFields.trackingId = data.awb;
    updateFields.deliveryPartnerName = order.deliveryPartnerName || "India Post (PostBus)";
  }
  if (data.tracking_url) {
    updateFields.trackingLink = data.tracking_url;
  }

  if (type === "shipment.booked" && order.orderStatus !== "DELIVERED" && order.orderStatus !== "CANCELLED") {
    updateFields.orderStatus = "SHIPPED";
    if (!order.shippedAt) updateFields.shippedAt = new Date();
  } else if (type === "shipment.delivered" && order.orderStatus !== "CANCELLED") {
    updateFields.orderStatus = "DELIVERED";
  }

  await Order.updateOne({ _id: order._id }, { $set: updateFields });

  await recordExtensionEvent({
    extensionId: POSTBUS_EXTENSION_ID,
    eventType: `WEBHOOK:${type}`,
    status: type.includes("fail") || data?.error_code ? "ERROR" : "SUCCESS",
    summary: `Webhook ${type} applied (status=${pbMeta.status || "updated"}${pbMeta.awb ? `, AWB=${pbMeta.awb}` : ""})`,
    orderId: String(order._id),
    externalRef: String(pbMeta.awb || pbMeta.shipmentId || eventId),
  });

  return { duplicate: false, matchedOrderId: String(order._id) };
}
