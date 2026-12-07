// backend/src/extensions/postbus-india-post/client.ts
// PostBus Merchant API v1 client & HMAC-SHA256 webhook signature verifier.
// Official base URL: https://www.postbus.in/api/merchant/v1

import crypto from "crypto";
import {
  PostBusBookShipmentPayload,
  PostBusCreateOrderPayload,
  PostBusExtensionConfig,
} from "./types";
import { DEFAULT_POSTBUS_API_URL } from "./config";

const DEFAULT_TIMEOUT_MS = 6000;
const WEBHOOK_TOLERANCE_MS = 5 * 60 * 1000;

export interface PostBusApiResponse<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  errorCode?: string;
  errorMessage?: string;
}

/**
 * Verifies PostBus outbound webhook signatures according to the v1 spec:
 * canonical = `${timestamp}.${eventId}.${rawBody}`, compared constant-time against `v1=<hex>`.
 * Rejects timestamps older/newer than 5 minutes.
 */
export function verifyPostBusWebhookSignature(
  secret: string,
  timestamp: string | undefined,
  eventId: string | undefined,
  rawBody: string,
  signatureHeader: string | undefined
): boolean {
  if (!secret || !timestamp || !eventId || !signatureHeader) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Date.now() - ts) > WEBHOOK_TOLERANCE_MS) return false;

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${eventId}.${rawBody}`)
    .digest("hex");

  const providedHex = String(signatureHeader).replace(/^v1=/i, "").trim();
  if (!providedHex || expectedHex.length !== providedHex.length) return false;

  try {
    return crypto.timingSafeEqual(Buffer.from(expectedHex, "utf8"), Buffer.from(providedHex, "utf8"));
  } catch {
    return false;
  }
}

export class PostBusClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(config: Pick<PostBusExtensionConfig, "apiKey" | "apiUrl">, timeoutMs = DEFAULT_TIMEOUT_MS) {
    this.apiKey = config.apiKey;
    this.baseUrl = (config.apiUrl || DEFAULT_POSTBUS_API_URL).replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
  }

  private async request<T = any>(
    method: string,
    path: string,
    body?: unknown,
    extraHeaders: Record<string, string> = {}
  ): Promise<PostBusApiResponse<T>> {
    if (!this.apiKey) {
      return {
        ok: false,
        status: 400,
        errorCode: "POSTBUS_NOT_CONFIGURED",
        errorMessage: "PostBus Merchant API key is not configured.",
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: "application/json",
        ...extraHeaders,
      };
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
      }

      const res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const rawText = await res.text();
      let json: any = null;
      try {
        json = rawText ? JSON.parse(rawText) : null;
      } catch {
        json = { raw: rawText };
      }

      if (!res.ok) {
        return {
          ok: false,
          status: res.status,
          data: json,
          errorCode: json?.error?.code || json?.code || `HTTP_${res.status}`,
          errorMessage: json?.error?.message || json?.message || `PostBus responded with HTTP ${res.status}`,
        };
      }

      return { ok: true, status: res.status, data: json?.data ?? json };
    } catch (err: any) {
      const aborted = err?.name === "AbortError" || controller.signal.aborted;
      return {
        ok: false,
        status: aborted ? 504 : 502,
        errorCode: aborted ? "POSTBUS_TIMEOUT" : "POSTBUS_NETWORK_ERROR",
        errorMessage: aborted
          ? `PostBus request timed out after ${this.timeoutMs}ms`
          : err?.message || "PostBus network failure",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  verifyIdentity() {
    return this.request("GET", "/me");
  }

  createOrder(payload: PostBusCreateOrderPayload, idempotencyKey: string) {
    return this.request("POST", "/orders", payload, { "Idempotency-Key": idempotencyKey });
  }

  bookShipment(postbusOrderId: string, body: PostBusBookShipmentPayload, idempotencyKey: string) {
    return this.request("POST", `/orders/${encodeURIComponent(postbusOrderId)}/book`, body, {
      "Idempotency-Key": idempotencyKey,
    });
  }

  getShipment(shipmentId: string) {
    return this.request("GET", `/shipments/${encodeURIComponent(shipmentId)}`);
  }

  getTracking(shipmentId: string) {
    return this.request("GET", `/shipments/${encodeURIComponent(shipmentId)}/tracking`);
  }

  async downloadLabel(shipmentId: string): Promise<{ ok: boolean; status: number; buffer?: Buffer; errorMessage?: string }> {
    if (!this.apiKey) {
      return { ok: false, status: 400, errorMessage: "PostBus API key is not configured." };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.baseUrl}/shipments/${encodeURIComponent(shipmentId)}/label`, {
        method: "GET",
        headers: { Authorization: `Bearer ${this.apiKey}`, Accept: "application/pdf" },
        signal: controller.signal,
      });
      if (!res.ok) {
        return { ok: false, status: res.status, errorMessage: await res.text() };
      }
      const arr = await res.arrayBuffer();
      return { ok: true, status: res.status, buffer: Buffer.from(arr) };
    } catch (err: any) {
      return { ok: false, status: 502, errorMessage: err?.message || "Label download failed" };
    } finally {
      clearTimeout(timer);
    }
  }
}
