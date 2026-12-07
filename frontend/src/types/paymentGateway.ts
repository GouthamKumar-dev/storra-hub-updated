export type PaymentProvider = "razorpay" | "cashfree" | "phonepe" | "mock";

export const paymentProviderNames: Record<PaymentProvider, string> = {
  razorpay: "Razorpay",
  cashfree: "Cashfree",
  phonepe: "PhonePe",
  mock: "Demo payment",
};

export function paymentProviderName(value: unknown): string | undefined {
  if (typeof value !== "string" || !Object.prototype.hasOwnProperty.call(paymentProviderNames, value)) return undefined;
  return paymentProviderNames[value as PaymentProvider];
}

export interface CheckoutPaymentSettings {
  provider: PaymentProvider;
  name: string;
  available: boolean;
  cod: {
    enabled: boolean;
    extraFee: number;
    minOrder: number;
    maxOrder: number | null;
  };
}
