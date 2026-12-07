import crypto from "node:crypto";
import Razorpay from "razorpay";
import { env } from "../../config/env";
import type { PaymentGatewaySettings, PaymentProvider } from "../../services/paymentGatewaySettings.service";

export interface CreatePaymentOrderParams {
  amount: number;
  currency?: string;
  receipt: string;
  customer?: { id?: string; name?: string; email?: string; phone?: string };
  notes?: Record<string, string>;
}

export interface PaymentOrderResult {
  gatewayOrderId: string;
  amount: number;
  currency: string;
  provider: PaymentProvider;
  clientPayload: Record<string, unknown>;
}

export interface VerifyPaymentParams {
  gatewayOrderId: string;
  amount: number;
  gatewayPaymentId?: string;
  gatewaySignature?: string;
}

export type VerifyPaymentResult =
  | { success: true; transactionId: string }
  | { success: false; state: "pending" | "failed" | "invalid"; message: string };

export interface IPaymentGatewayStrategy {
  readonly id: PaymentProvider;
  readonly name: string;
  readonly provider: PaymentProvider;
  createOrder(params: CreatePaymentOrderParams, settings: PaymentGatewaySettings): Promise<PaymentOrderResult>;
  verifyPayment(params: VerifyPaymentParams, settings: PaymentGatewaySettings): Promise<VerifyPaymentResult>;
}

export function verifyPaymentHmac(secret: string, payload: Buffer | string, signature: unknown): boolean {
  if (!secret || typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest();
  return crypto.timingSafeEqual(Buffer.from(signature, "hex"), expected);
}

function razorpayClient({ keyId, keySecret }: PaymentGatewaySettings["razorpay"]) {
  if (!keyId || !keySecret) throw new Error("Razorpay credentials are missing");
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

export class RazorpayGatewayStrategy implements IPaymentGatewayStrategy {
  readonly id = "razorpay";
  readonly name = "Razorpay";
  readonly provider = this.id;

  async createOrder(params: CreatePaymentOrderParams, settings: PaymentGatewaySettings): Promise<PaymentOrderResult> {
    const rzpOrder = await razorpayClient(settings.razorpay).orders.create({
      amount: Math.round(params.amount * 100),
      currency: params.currency || "INR",
      receipt: params.receipt,
      notes: params.notes || {},
    });
    return {
      gatewayOrderId: rzpOrder.id,
      amount: Number(rzpOrder.amount),
      currency: rzpOrder.currency,
      provider: this.id,
      clientPayload: { provider: this.id, keyId: settings.razorpay.keyId, rzpOrder },
    };
  }

  async verifyPayment(params: VerifyPaymentParams, settings: PaymentGatewaySettings): Promise<VerifyPaymentResult> {
    const { gatewayOrderId, gatewayPaymentId, gatewaySignature, amount } = params;
    if (!gatewayPaymentId || !verifyPaymentHmac(
      settings.razorpay.keySecret, [gatewayOrderId, gatewayPaymentId].join("|"), gatewaySignature,
    )) {
      return { success: false, state: "invalid", message: "Invalid Razorpay payment signature" };
    }
    const payment = await razorpayClient(settings.razorpay).payments.fetch(gatewayPaymentId);
    if (payment.order_id !== gatewayOrderId || Number(payment.amount) !== Math.round(amount * 100) || payment.currency !== "INR") {
      return { success: false, state: "invalid", message: "The payment details do not match this order." };
    }
    return payment.status === "captured"
      ? { success: true, transactionId: gatewayPaymentId }
      : { success: false, state: "pending", message: "Razorpay has not confirmed the payment yet." };
  }
}

function checkoutReturnUrl(orderId: string) {
  const origin = env.STORE_DOMAIN.trim() || env.ALLOWED_ORIGINS.split(",")[0].trim();
  return new URL("/checkout?payment_order_id=" + orderId, origin).toString();
}

async function paymentRequest<T>(provider: string, url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(provider + " request failed (HTTP " + response.status + ")");
  return await response.json() as T;
}

const hostedPaymentExpirySeconds = 20 * 60;

function cashfreeConnection({ appId, secretKey, env: mode }: PaymentGatewaySettings["cashfree"]) {
  if (!appId || !secretKey) throw new Error("Cashfree credentials are missing");
  return {
    baseUrl: mode === "production" ? "https://api.cashfree.com/pg/orders" : "https://sandbox.cashfree.com/pg/orders",
    headers: {
      "x-client-id": appId, "x-client-secret": secretKey, "x-api-version": "2025-01-01", "Content-Type": "application/json",
    },
  };
}

export class CashfreeGatewayStrategy implements IPaymentGatewayStrategy {
  readonly id = "cashfree";
  readonly name = "Cashfree";
  readonly provider = this.id;

  async createOrder(params: CreatePaymentOrderParams, settings: PaymentGatewaySettings): Promise<PaymentOrderResult> {
    const { baseUrl, headers } = cashfreeConnection(settings.cashfree);
    const gatewayOrderId = "CF_" + crypto.randomUUID();
    const currency = params.currency || "INR";
    const data = await paymentRequest<{ order_id?: string; payment_session_id?: string }>(this.name, baseUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        order_id: gatewayOrderId,
        order_amount: params.amount,
        order_currency: currency,
        order_expiry_time: new Date(Date.now() + hostedPaymentExpirySeconds * 1000).toISOString(),
        customer_details: {
          customer_id: params.customer?.id || gatewayOrderId,
          customer_name: params.customer?.name,
          customer_email: params.customer?.email,
          customer_phone: params.customer?.phone,
        },
        order_meta: { return_url: checkoutReturnUrl(gatewayOrderId) },
      }),
    });
    if (data.order_id !== gatewayOrderId || !data.payment_session_id) {
      throw new Error("Cashfree did not return a checkout session for this order");
    }
    return {
      gatewayOrderId,
      amount: Math.round(params.amount * 100),
      currency,
      provider: this.id,
      clientPayload: { provider: this.id, paymentSessionId: data.payment_session_id, mode: settings.cashfree.env },
    };
  }

  async verifyPayment(params: VerifyPaymentParams, settings: PaymentGatewaySettings): Promise<VerifyPaymentResult> {
    const { baseUrl, headers } = cashfreeConnection(settings.cashfree);
    const url = baseUrl + "/" + encodeURIComponent(params.gatewayOrderId);
    const order = await paymentRequest<{ order_id?: string; order_status?: string; order_amount?: number; order_currency?: string }>(
      this.name, url, { headers },
    );
    if (order.order_id !== params.gatewayOrderId || Math.round(Number(order.order_amount) * 100) !== Math.round(params.amount * 100) || order.order_currency !== "INR") {
      return { success: false, state: "invalid", message: "The Cashfree order details do not match this order." };
    }
    if (order.order_status !== "PAID") {
      const terminal = order.order_status === "EXPIRED" || order.order_status === "TERMINATED";
      return {
        success: false, state: terminal ? "failed" : "pending",
        message: terminal ? "The Cashfree checkout has expired." : "Cashfree has not confirmed the payment yet.",
      };
    }
    const attempts = await paymentRequest<Array<{
      cf_payment_id: string | number; payment_status: string; payment_amount: number; payment_currency: string;
    }>>(this.name, url + "/payments", { headers });
    const payment = attempts.find((attempt) =>
      attempt.payment_status === "SUCCESS" && Math.round(Number(attempt.payment_amount) * 100) === Math.round(params.amount * 100) &&
      attempt.payment_currency === "INR" && attempt.cf_payment_id,
    );
    return payment
      ? { success: true, transactionId: String(payment.cf_payment_id) }
      : { success: false, state: "pending", message: "Cashfree has not returned a matching successful transaction yet." };
  }
}

interface PhonePeToken { access_token: string; expires_at: number }
let phonePeToken: { configFingerprint: string; value: string; expiresAt: number } | undefined;

async function phonePeConnection({ clientId, clientSecret, clientVersion, env: mode }: PaymentGatewaySettings["phonepe"]) {
  if (!clientId || !clientSecret || !clientVersion) throw new Error("PhonePe V2 credentials are missing");
  const production = mode === "production";
  const sandbox = "https://api-preprod.phonepe.com/apis/pg-sandbox";
  const origin = "https://api.phonepe.com/apis";
  const configFingerprint = crypto.createHash("sha256").update(JSON.stringify([clientId, clientSecret, clientVersion, mode])).digest("hex");
  let token = phonePeToken;
  if (token?.configFingerprint !== configFingerprint || token.expiresAt <= Date.now() + 60_000) {
    const authorization = await paymentRequest<PhonePeToken>(
      "PhonePe", (production ? origin + "/identity-manager" : sandbox) + "/v1/oauth/token",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: clientId, client_secret: clientSecret,
          client_version: String(clientVersion), grant_type: "client_credentials",
        }),
      },
    );
    if (!authorization.access_token) throw new Error("PhonePe did not return an access token");
    token = { configFingerprint, value: authorization.access_token, expiresAt: authorization.expires_at * 1000 };
    phonePeToken = token;
  }
  return {
    baseUrl: (production ? origin + "/pg" : sandbox) + "/checkout/v2",
    headers: { "Content-Type": "application/json", Authorization: "O-Bearer " + token.value },
  };
}

export class PhonePeGatewayStrategy implements IPaymentGatewayStrategy {
  readonly id = "phonepe";
  readonly name = "PhonePe";
  readonly provider = this.id;

  async createOrder(params: CreatePaymentOrderParams, settings: PaymentGatewaySettings): Promise<PaymentOrderResult> {
    const { baseUrl, headers } = await phonePeConnection(settings.phonepe);
    const gatewayOrderId = "PP_" + crypto.randomUUID();
    const amount = Math.round(params.amount * 100);
    const data = await paymentRequest<{ redirectUrl?: string; orderId?: string }>(this.name, baseUrl + "/pay", {
      method: "POST",
      headers,
      body: JSON.stringify({
        merchantOrderId: gatewayOrderId,
        amount,
        expireAfter: hostedPaymentExpirySeconds,
        paymentFlow: { type: "PG_CHECKOUT", merchantUrls: { redirectUrl: checkoutReturnUrl(gatewayOrderId) } },
      }),
    });
    const redirect = data.redirectUrl ? new URL(data.redirectUrl) : null;
    if (!data.orderId || redirect?.protocol !== "https:" || !redirect.hostname.endsWith(".phonepe.com")) {
      throw new Error("PhonePe did not return a valid checkout URL");
    }
    return {
      gatewayOrderId,
      amount,
      currency: "INR",
      provider: this.id,
      clientPayload: { provider: this.id, redirectUrl: redirect.href },
    };
  }

  async verifyPayment(params: VerifyPaymentParams, settings: PaymentGatewaySettings): Promise<VerifyPaymentResult> {
    const { baseUrl, headers } = await phonePeConnection(settings.phonepe);
    const amount = Math.round(params.amount * 100);
    const order = await paymentRequest<{
      state?: string; amount?: number; paymentDetails?: Array<{ state: string; amount: number; transactionId: string }>;
    }>(this.name, baseUrl + "/order/" + encodeURIComponent(params.gatewayOrderId) + "/status?details=true", { headers });
    if (order.amount !== amount) {
      return { success: false, state: "invalid", message: "The PhonePe order amount does not match this order." };
    }
    const payment = order.paymentDetails?.find((attempt) =>
      attempt.state === "COMPLETED" && attempt.amount === amount && attempt.transactionId,
    );
    if (order.state === "COMPLETED" && payment) return { success: true, transactionId: payment.transactionId };
    return {
      success: false, state: order.state === "FAILED" ? "failed" : "pending",
      message: order.state === "FAILED" ? "PhonePe reported a failed payment." : "PhonePe has not confirmed the payment yet.",
    };
  }
}

export class MockPaymentStrategy implements IPaymentGatewayStrategy {
  readonly id = "mock";
  readonly name = "Demo payment";
  readonly provider = this.id;

  async createOrder(params: CreatePaymentOrderParams): Promise<PaymentOrderResult> {
    if (env.NODE_ENV === "production") throw new Error("Demo checkout is disabled");
    return {
      gatewayOrderId: "mock_order_" + crypto.randomUUID(),
      amount: Math.round(params.amount * 100),
      currency: params.currency || "INR",
      provider: this.id,
      clientPayload: { provider: this.id },
    };
  }

  async verifyPayment({ gatewayOrderId }: VerifyPaymentParams): Promise<VerifyPaymentResult> {
    if (env.NODE_ENV === "production" || !gatewayOrderId.startsWith("mock_order_")) {
      return { success: false, state: "invalid", message: "Demo checkout is unavailable." };
    }
    return { success: true, transactionId: gatewayOrderId.replace("mock_order_", "mock_pay_") };
  }
}

const paymentStrategies: Record<PaymentProvider, IPaymentGatewayStrategy> = {
  razorpay: new RazorpayGatewayStrategy(),
  cashfree: new CashfreeGatewayStrategy(),
  phonepe: new PhonePeGatewayStrategy(),
  mock: new MockPaymentStrategy(),
};

export function getPaymentGatewayStrategy(provider: PaymentProvider): IPaymentGatewayStrategy {
  return paymentStrategies[provider];
}

export function providerForPaymentOrder(order: { razorpayOrderId?: string; customMetadata?: Record<string, unknown> }): PaymentProvider {
  const provider = order.customMetadata?.paymentGatewayProvider;
  if (provider === "razorpay" || provider === "cashfree" || provider === "phonepe" || provider === "mock") return provider;
  if (order.razorpayOrderId?.startsWith("CF_")) return "cashfree";
  if (order.razorpayOrderId?.startsWith("PP_")) return "phonepe";
  if (order.razorpayOrderId?.startsWith("mock_order_")) return "mock";
  return "razorpay";
}
