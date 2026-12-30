import { SITE_CONFIG } from "../config/site";
import type { CurrencyCode, ServicePlan, Trip } from "../types";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export interface LiveOrderResponse {
  orderId: string;
  amount: number; // smallest currency unit (e.g., paise)
  currency: string;
  keyId: string;
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

/**
 * Initiates a REAL Razorpay Checkout session when VITE_RAZORPAY_KEY_ID and the
 * serverless endpoints (/api/payments/create-order & /api/payments/verify) are configured.
 * Never fakes a payment or handles raw card numbers in frontend code.
 */
export async function startRazorpayCheckout(params: {
  trip: Trip;
  plan: ServicePlan;
  amountInDisplayCurrency: number;
  currency: CurrencyCode;
  customerName: string;
  onSuccess: (paymentId: string, orderId: string) => void;
  onFailure: (message: string) => void;
}): Promise<void> {
  if (!SITE_CONFIG.isLivePaymentConfigured) {
    params.onFailure("Online payment gateway keys are not configured yet.");
    return;
  }

  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    params.onFailure("Could not load Razorpay Checkout script. Please check your connection.");
    return;
  }

  try {
    const createRes = await fetch(`${SITE_CONFIG.paymentApiBase}/create-order`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tripId: params.trip.id,
        planId: params.plan.id,
        amount: Math.round(params.amountInDisplayCurrency * 100),
        currency: params.currency,
      }),
    });

    if (!createRes.ok) {
      throw new Error("Order server returned an error.");
    }

    const order = (await createRes.json()) as LiveOrderResponse;

    const rzp = new window.Razorpay({
      key: order.keyId || SITE_CONFIG.razorpayKeyId,
      amount: order.amount,
      currency: order.currency,
      name: SITE_CONFIG.name,
      description: `${params.plan.name} — ${params.trip.title}`,
      order_id: order.orderId,
      prefill: { name: params.customerName },
      theme: { color: "#0B6E99" },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const verifyRes = await fetch(`${SITE_CONFIG.paymentApiBase}/verify`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response),
          });
          if (!verifyRes.ok) {
            throw new Error("Payment signature verification failed.");
          }
          params.onSuccess(response.razorpay_payment_id, response.razorpay_order_id);
        } catch (err) {
          params.onFailure(
            err instanceof Error ? err.message : "Could not verify payment signature."
          );
        }
      },
    });
    rzp.open();
  } catch (err) {
    params.onFailure(
      err instanceof Error ? err.message : "Could not initiate payment checkout."
    );
  }
}
