// backend/src/extensions/postbus-india-post/routes.ts
// Self-contained API and signed webhook router for PostBus India Post integration.
// Auto-mounted under /api/extensions/postbus by extensionLoader; dormant unless active.

import { NextFunction, Request, Response, Router } from "express";
import { AppSetting, Order } from "../../models/mongoose";
import { hooks } from "../../core/hooks";
import { isFeatureEnabled } from "../../config/features";
import { authMiddleware } from "../../middleware/auth.middleware";
import { adminMiddleware } from "../../middleware/admin.middleware";
import { adminOrStaff } from "../../middleware/staffPermission.middleware";
import { createAuditLog } from "../../utils/auditLog";
import { recordExtensionEvent } from "../../core/extensionEvents";
import logger from "../../utils/logger";
import { PostBusClient, verifyPostBusWebhookSignature } from "./client";
import { getPostBusConfig, maskSecret, POSTBUS_CONFIG_KEY, POSTBUS_EXTENSION_ID } from "./config";
import { applyPostBusWebhookEvent, bookOrderOnPostBus, syncOrderToPostBus } from "./service";
import { PostBusWebhookEnvelope } from "./types";

const router = Router();

async function requirePostBusActive(_req: Request, res: Response, next: NextFunction): Promise<void> {
  if (hooks.isExtensionActive(POSTBUS_EXTENSION_ID) || (await isFeatureEnabled("FEATURE_POSTBUS_SHIPPING"))) {
    next();
    return;
  }
  res.status(404).json({ message: "PostBus extension is not enabled for this store." });
}

router.use(requirePostBusActive);

// 1. Outbound Webhook Receiver (signed by PostBus HMAC-SHA256)
router.post("/webhook", async (req: Request, res: Response) => {
  try {
    const config = await getPostBusConfig();
    if (!config.webhookSecret) {
      await recordExtensionEvent({
        extensionId: POSTBUS_EXTENSION_ID,
        eventType: "WEBHOOK_REJECTED",
        status: "ERROR",
        summary: "Rejected PostBus webhook: webhook secret not configured",
      });
      return res.status(503).json({ message: "PostBus webhook secret not configured." });
    }

    const rawBody =
      Buffer.isBuffer((req as any).rawBody)
        ? (req as any).rawBody.toString("utf8")
        : typeof (req as any).rawBody === "string"
          ? (req as any).rawBody
          : JSON.stringify(req.body || {});

    const valid = verifyPostBusWebhookSignature(
      config.webhookSecret,
      req.get("X-PostBus-Timestamp"),
      req.get("X-PostBus-Event-Id"),
      rawBody,
      req.get("X-PostBus-Signature")
    );

    if (!valid) {
      await recordExtensionEvent({
        extensionId: POSTBUS_EXTENSION_ID,
        eventType: "WEBHOOK_INVALID_SIG",
        status: "ERROR",
        summary: `Rejected webhook event ${req.get("X-PostBus-Event-Id") || "(unknown)"}: invalid HMAC signature or expired timestamp`,
      });
      return res.status(401).json({ message: "Invalid PostBus webhook signature." });
    }

    const envelope = (typeof req.body === "object" && req.body !== null ? req.body : JSON.parse(rawBody)) as PostBusWebhookEnvelope;
    const outcome = await applyPostBusWebhookEvent(envelope);
    return res.status(200).json({ ok: true, ...outcome });
  } catch (err: any) {
    logger.error("[PostBus] Webhook processing failed:", err?.message || err);
    return res.status(500).json({ message: "Failed to process PostBus webhook." });
  }
});

// 2. Config & Health Status
router.get(
  "/status",
  authMiddleware,
  adminOrStaff(["EXTENSIONS_VIEW", "EXTENSIONS_MANAGE", "ORDER_VIEW", "SETTINGS_VIEW"]),
  async (_req: Request, res: Response) => {
    const config = await getPostBusConfig();
    let merchant: any = null;
    if (config.apiKey) {
      const client = new PostBusClient(config);
      const identity = await client.verifyIdentity();
      merchant = identity.ok ? { connected: true, data: identity.data } : { connected: false, error: identity.errorMessage };
    }

    return res.status(200).json({
      extensionId: POSTBUS_EXTENSION_ID,
      configured: Boolean(config.apiKey),
      apiUrl: config.apiUrl,
      apiKeyMasked: maskSecret(config.apiKey),
      webhookSecretConfigured: Boolean(config.webhookSecret),
      autoSyncOnConfirm: config.autoSyncOnConfirm,
      autoBookOnConfirm: config.autoBookOnConfirm,
      defaultWeightGrams: config.defaultWeightGrams,
      defaultServiceCode: config.defaultServiceCode || "",
      merchant,
    });
  }
);

router.put("/config", authMiddleware, adminOrStaff("EXTENSIONS_MANAGE"), async (req: Request, res: Response) => {
  try {
    const existing = await getPostBusConfig();
    const body = req.body || {};

    const nextConfig = {
      apiKey: body.apiKey && !String(body.apiKey).includes("••••") ? String(body.apiKey).trim() : existing.apiKey,
      apiUrl: body.apiUrl ? String(body.apiUrl).trim().replace(/\/+$/, "") : existing.apiUrl,
      webhookSecret:
        body.webhookSecret && !String(body.webhookSecret).includes("••••")
          ? String(body.webhookSecret).trim()
          : existing.webhookSecret,
      autoSyncOnConfirm: body.autoSyncOnConfirm !== undefined ? Boolean(body.autoSyncOnConfirm) : existing.autoSyncOnConfirm,
      autoBookOnConfirm: body.autoBookOnConfirm !== undefined ? Boolean(body.autoBookOnConfirm) : existing.autoBookOnConfirm,
      defaultWeightGrams: Math.max(1, Number(body.defaultWeightGrams ?? existing.defaultWeightGrams ?? 500)),
      defaultServiceCode:
        body.defaultServiceCode !== undefined ? String(body.defaultServiceCode).trim() : existing.defaultServiceCode || "",
    };

    await AppSetting.findOneAndUpdate(
      { key: POSTBUS_CONFIG_KEY },
      { key: POSTBUS_CONFIG_KEY, value: nextConfig },
      { upsert: true, new: true }
    );

    await createAuditLog({
      req,
      action: "UPDATE_POSTBUS_CONFIG",
      entity: "AppSetting",
      details: { autoSyncOnConfirm: nextConfig.autoSyncOnConfirm, autoBookOnConfirm: nextConfig.autoBookOnConfirm },
    });

    return res.status(200).json({ message: "PostBus configuration saved.", apiKeyMasked: maskSecret(nextConfig.apiKey) });
  } catch (err: any) {
    logger.error("[PostBus] Failed to save config:", err?.message || err);
    return res.status(500).json({ message: "Failed to save PostBus configuration." });
  }
});

// 3. Order Metadata Lookup, Sync, Explicit India Post Booking, Tracking & PDF Label
router.get("/orders/:orderId", authMiddleware, adminOrStaff(["ORDER_VIEW", "ORDER_UPDATE"]), async (req: Request, res: Response) => {
  try {
    const order = await Order.findById(String(req.params.orderId))
      .select("customMetadata trackingId trackingLink deliveryPartnerName orderStatus")
      .lean();
    if (!order) {
      return res.status(404).json({ message: "Order not found." });
    }
    const postbus = (order.customMetadata as any)?.[POSTBUS_EXTENSION_ID] || null;
    return res.status(200).json({
      postbus,
      trackingId: order.trackingId || null,
      trackingLink: order.trackingLink || null,
      deliveryPartnerName: order.deliveryPartnerName || null,
      orderStatus: order.orderStatus || null,
    });
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || "Failed to load PostBus order state." });
  }
});

router.post("/orders/:orderId/sync", authMiddleware, adminOrStaff("ORDER_UPDATE"), async (req: Request, res: Response) => {
  try {
    const metadata = await syncOrderToPostBus(String(req.params.orderId));
    return res.status(200).json({ message: "Order synced to PostBus.", postbus: metadata });
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || "PostBus order sync failed." });
  }
});

router.post("/orders/:orderId/book", authMiddleware, adminOrStaff("ORDER_UPDATE"), async (req: Request, res: Response) => {
  try {
    const metadata = await bookOrderOnPostBus(String(req.params.orderId), req.body);
    return res.status(202).json({ message: "India Post shipment booking requested.", postbus: metadata });
  } catch (err: any) {
    return res.status(400).json({ message: err?.message || "PostBus shipment booking failed." });
  }
});

router.get("/shipments/:shipmentId/tracking", authMiddleware, adminOrStaff(["ORDER_VIEW", "ORDER_UPDATE"]), async (req: Request, res: Response) => {
  const config = await getPostBusConfig();
  const client = new PostBusClient(config);
  const tracking = await client.getTracking(String(req.params.shipmentId));
  return res.status(tracking.ok ? 200 : tracking.status).json(tracking.data ?? { message: tracking.errorMessage });
});

router.get("/shipments/:shipmentId/label", authMiddleware, adminOrStaff(["ORDER_VIEW", "ORDER_UPDATE"]), async (req: Request, res: Response) => {
  const config = await getPostBusConfig();
  const client = new PostBusClient(config);
  const label = await client.downloadLabel(String(req.params.shipmentId));
  if (!label.ok || !label.buffer) {
    return res.status(label.status).json({ message: label.errorMessage || "Label not available yet." });
  }
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="postbus-label-${req.params.shipmentId}.pdf"`);
  return res.send(label.buffer);
});

export default router;
