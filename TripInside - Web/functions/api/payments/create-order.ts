/**
 * Cloudflare Pages Function: POST /api/payments/create-order
 * Creates a real Razorpay order using server-only secrets (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET).
 * Never exposes secret keys to the frontend.
 */
import { verifyCsrfOrigin } from "../_lib";

interface Env {
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const { RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET } = context.env;
  if (!RAZORPAY_KEY_ID || !RAZORPAY_KEY_SECRET) {
    return Response.json(
      { error: "Razorpay secrets are not configured on this server." },
      { status: 503 }
    );
  }

  let body: { amount?: number; currency?: string; tripId?: string; planId?: string };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const ALLOWED_CURRENCIES = new Set(["INR", "USD", "EUR", "GBP", "JPY"]);
  const amount = Math.round(Number(body.amount));
  const currency = (body.currency || "INR").toUpperCase();
  if (!ALLOWED_CURRENCIES.has(currency)) {
    return Response.json({ error: "Unsupported currency code." }, { status: 400 });
  }
  if (!Number.isFinite(amount) || amount < 100 || amount > 500_000_000) {
    return Response.json({ error: "Amount out of valid range." }, { status: 400 });
  }

  const auth = btoa(`${RAZORPAY_KEY_ID}:${RAZORPAY_KEY_SECRET}`);
  const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount,
      currency,
      receipt: `ti_${Date.now()}`,
      notes: {
        tripId: String(body.tripId || "").slice(0, 64),
        planId: String(body.planId || "").slice(0, 32),
      },
    }),
  });

  if (!rzpRes.ok) {
    return Response.json({ error: "Payment order could not be created. Please verify merchant account status." }, { status: 502 });
  }

  const order = (await rzpRes.json()) as { id: string; amount: number; currency: string };
  return Response.json({
    orderId: order.id,
    amount: order.amount,
    currency: order.currency,
    keyId: RAZORPAY_KEY_ID,
  });
}
