/**
 * Cloudflare Pages Function: POST /api/payments/verify
 * Verifies Razorpay HMAC-SHA256 payment signature using Web Crypto API.
 */
import { verifyCsrfOrigin } from "../_lib";

interface Env {
  RAZORPAY_KEY_SECRET?: string;
}

export async function onRequestPost(context: { request: Request; env: Env }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const secret = context.env.RAZORPAY_KEY_SECRET;
  if (!secret) {
    return Response.json({ error: "Server secret not configured." }, { status: 503 });
  }

  let body: {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.razorpay_order_id || !body.razorpay_payment_id || !body.razorpay_signature) {
    return Response.json({ error: "Missing payment verification fields." }, { status: 400 });
  }

  const payload = `${body.razorpay_order_id}|${body.razorpay_payment_id}`;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(payload));
  const expectedHex = Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

  if (!timingSafeEqualStr(expectedHex, body.razorpay_signature)) {
    return Response.json({ verified: false, error: "Invalid signature." }, { status: 400 });
  }

  return Response.json({
    verified: true,
    orderId: body.razorpay_order_id,
    paymentId: body.razorpay_payment_id,
  });
}
