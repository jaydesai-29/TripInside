import { getOAuthAvailability, type PagesEnv } from "./_lib";

/**
 * GET /api/readiness — Operational readiness check (zero secret values returned).
 */
export async function onRequestGet(context: { env: PagesEnv }): Promise<Response> {
  const auth = await getOAuthAvailability(context.env);
  const checks = {
    databaseBound: Boolean(context.env.DB),
    razorpayConfigured: Boolean(context.env.RAZORPAY_KEY_ID && context.env.RAZORPAY_KEY_SECRET),
    oauthGoogle: auth.google,
    oauthMeta: auth.meta,
    oauthApple: auth.apple,
    emailOtp: auth.emailOtp,
    smsOtp: auth.smsOtp,
  };
  const status = checks.databaseBound ? "ready" : "degraded_no_db";
  return Response.json(
    { status, checks, checkedAt: new Date().toISOString() },
    { status: checks.databaseBound ? 200 : 503 }
  );
}
