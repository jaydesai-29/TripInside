import { logAuditEvent, timingSafeEqual, type PagesEnv } from "../_lib";

interface WebhookEnv extends PagesEnv {
  RAZORPAY_WEBHOOK_SECRET?: string;
}

/**
 * POST /api/payments/webhook
 * Verifies Razorpay x-razorpay-signature (HMAC-SHA256) in constant time.
 */
export async function onRequestPost(context: { request: Request; env: WebhookEnv }): Promise<Response> {
  const secret = context.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    return Response.json({ error: "RAZORPAY_WEBHOOK_SECRET not configured." }, { status: 503 });
  }
  const sig = context.request.headers.get("x-razorpay-signature") || "";
  if (!sig) return Response.json({ error: "Missing webhook signature." }, { status: 400 });

  const rawBody = await context.request.text();
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, enc.encode(rawBody));
  const expected = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");

  if (!timingSafeEqual(expected, sig)) {
    return Response.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  let payload: { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } } } = {};
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const event = String(payload.event || "unknown");
  const db = context.env.DB;
  if (db) {
    await logAuditEvent(db, null, "payment_webhook", `Verified Razorpay event: ${event}`, context.request);
  }
  return Response.json({ ok: true, received: event });
}
