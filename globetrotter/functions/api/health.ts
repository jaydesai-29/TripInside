import type { PagesEnv } from "./_lib";

export async function onRequestGet(context: { env: PagesEnv }): Promise<Response> {
  return Response.json({
    ok: true,
    service: "tripinside-api",
    runtime: "cloudflare-pages",
    database: context.env.DB ? "d1-connected" : "unconfigured",
    paymentsConfigured: Boolean(context.env.RAZORPAY_KEY_ID && context.env.RAZORPAY_KEY_SECRET),
    timestamp: new Date().toISOString(),
  });
}
