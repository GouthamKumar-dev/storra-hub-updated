// backend/src/core/extensionEvents.ts
// Lightweight, fault-isolated activity & webhook delivery log for Storra extensions.
// Persists recent events in MongoDB (`extensionevents` with 30-day TTL) and keeps an
// in-memory ring buffer fallback so writes NEVER throw or delay checkout/webhooks.

import mongoose, { Document, Schema } from "mongoose";
import logger from "../utils/logger";

export type ExtensionEventStatus = "SUCCESS" | "ERROR" | "INFO" | "SKIPPED";

export interface ExtensionEventInput {
  extensionId: string;
  eventType: string;
  status: ExtensionEventStatus;
  summary: string;
  orderId?: string;
  externalRef?: string;
  metadata?: Record<string, any>;
}

export interface ExtensionEventRecord extends ExtensionEventInput {
  id: string;
  createdAt: string;
}

interface IExtensionEventDoc extends Document {
  extensionId: string;
  eventType: string;
  status: ExtensionEventStatus;
  summary: string;
  orderId?: string;
  externalRef?: string;
  metadata?: Record<string, any>;
  createdAt: Date;
}

const ExtensionEventSchema = new Schema<IExtensionEventDoc>(
  {
    extensionId: { type: String, required: true, trim: true, lowercase: true },
    eventType: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ["SUCCESS", "ERROR", "INFO", "SKIPPED"],
      default: "INFO",
    },
    summary: { type: String, required: true },
    orderId: { type: String },
    externalRef: { type: String },
    metadata: { type: Schema.Types.Mixed },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

ExtensionEventSchema.index({ extensionId: 1, createdAt: -1 });
ExtensionEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export const ExtensionEvent =
  (mongoose.models.ExtensionEvent as mongoose.Model<IExtensionEventDoc>) ||
  mongoose.model<IExtensionEventDoc>("ExtensionEvent", ExtensionEventSchema);

const MAX_RING_EVENTS = 100;
const memoryRing: ExtensionEventRecord[] = [];

/**
 * Records an extension lifecycle/webhook event cleanly without blocking or throwing.
 */
export async function recordExtensionEvent(input: ExtensionEventInput): Promise<void> {
  const normalizedExt = String(input.extensionId || "core").trim().toLowerCase();
  const createdAtDate = new Date();
  const memRecord: ExtensionEventRecord = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    extensionId: normalizedExt,
    eventType: String(input.eventType || "EVENT").trim(),
    status: input.status || "INFO",
    summary: String(input.summary || "").slice(0, 400),
    ...(input.orderId ? { orderId: String(input.orderId) } : {}),
    ...(input.externalRef ? { externalRef: String(input.externalRef) } : {}),
    ...(input.metadata ? { metadata: input.metadata } : {}),
    createdAt: createdAtDate.toISOString(),
  };

  memoryRing.unshift(memRecord);
  if (memoryRing.length > MAX_RING_EVENTS) {
    memoryRing.length = MAX_RING_EVENTS;
  }

  if (mongoose.connection.readyState !== 1) {
    return;
  }

  try {
    await ExtensionEvent.create({
      extensionId: memRecord.extensionId,
      eventType: memRecord.eventType,
      status: memRecord.status,
      summary: memRecord.summary,
      orderId: memRecord.orderId,
      externalRef: memRecord.externalRef,
      metadata: memRecord.metadata,
      createdAt: createdAtDate,
    });
  } catch (err: any) {
    logger.warn(`[ExtensionEvents] Failed to persist event [${memRecord.extensionId}:${memRecord.eventType}]: ${err?.message || err}`);
  }
}

export interface ListExtensionEventsOptions {
  extensionId?: string;
  status?: ExtensionEventStatus;
  limit?: number;
}

export async function getRecentExtensionEvents(
  opts: ListExtensionEventsOptions = {}
): Promise<ExtensionEventRecord[]> {
  const safeLimit = Math.min(100, Math.max(1, Number(opts.limit ?? 40) || 40));
  const extFilter = opts.extensionId ? String(opts.extensionId).trim().toLowerCase() : "";
  const statusFilter = opts.status ? String(opts.status).trim().toUpperCase() : "";

  if (mongoose.connection.readyState !== 1) {
    return memoryRing
      .filter((e) => (!extFilter || e.extensionId === extFilter) && (!statusFilter || e.status === statusFilter))
      .slice(0, safeLimit);
  }

  try {
    const query: Record<string, any> = {};
    if (extFilter) query.extensionId = extFilter;
    if (statusFilter) query.status = statusFilter;

    const rows = await ExtensionEvent.find(query)
      .sort({ createdAt: -1 })
      .limit(safeLimit)
      .lean();

    return rows.map((r: any) => ({
      id: String(r._id),
      extensionId: r.extensionId,
      eventType: r.eventType,
      status: r.status,
      summary: r.summary,
      orderId: r.orderId,
      externalRef: r.externalRef,
      metadata: r.metadata,
      createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
    }));
  } catch (err: any) {
    logger.warn(`[ExtensionEvents] Query failed, using memory ring fallback: ${err?.message || err}`);
    return memoryRing
      .filter((e) => (!extFilter || e.extensionId === extFilter) && (!statusFilter || e.status === statusFilter))
      .slice(0, safeLimit);
  }
}
