import { getSessionUser, logAuditEvent, randomTokenHex, verifyCsrfOrigin, type PagesEnv } from "../_lib";

export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const { results } = await db
    .prepare("SELECT id, trip_id, reference_code, kind, provider, amount_minor, currency, status, created_at FROM bookings WHERE user_id = ? ORDER BY created_at DESC LIMIT 100")
    .bind(user.id)
    .all();
  return Response.json({ bookings: results });
}

export async function onRequestPost(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) return Response.json({ error: "Cross-origin blocked." }, { status: 403 });
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  let body: { tripId?: string; kind?: string; provider?: string; amountMinor?: number; currency?: string; idempotencyKey?: string };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const idem = String(body.idempotencyKey || "").trim().slice(0, 80) || null;
  if (idem) {
    const existing = await db
      .prepare("SELECT id, reference_code, status FROM bookings WHERE idempotency_key = ? AND user_id = ?")
      .bind(idem, user.id)
      .first();
    if (existing) return Response.json({ ok: true, duplicate: true, booking: existing }, { status: 200 });
  }

  const amountMinor = Math.round(Number(body.amountMinor || 0));
  if (!Number.isFinite(amountMinor) || amountMinor < 0 || amountMinor > 500_000_000) {
    return Response.json({ error: "Invalid amount." }, { status: 400 });
  }

  const id = `bkg_${randomTokenHex(8)}`;
  const refCode = `TI-${new Date().getFullYear()}-${randomTokenHex(3).toUpperCase()}`;
  await db
    .prepare(
      `INSERT INTO bookings (id, user_id, trip_id, reference_code, idempotency_key, kind, provider, amount_minor, currency, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`
    )
    .bind(
      id,
      user.id,
      body.tripId ? String(body.tripId).slice(0, 64) : null,
      refCode,
      idem,
      String(body.kind || "plan").slice(0, 32),
      String(body.provider || "direct").slice(0, 60),
      amountMinor,
      String(body.currency || "INR").toUpperCase().slice(0, 3)
    )
    .run();

  await logAuditEvent(db, user.id, "booking_created", `Created booking ref ${refCode}`, context.request);
  return Response.json({ ok: true, duplicate: false, booking: { id, reference_code: refCode, status: "PENDING" } }, { status: 201 });
}
