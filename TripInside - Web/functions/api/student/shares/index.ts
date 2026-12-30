import {
  getSessionUser,
  logAuditEvent,
  randomTokenHex,
  verifyCsrfOrigin,
  type PagesEnv,
} from "../../_lib";
import {
  computeServerSettlements,
  computeStudentEstimate,
  sanitizeStudentHubPayload,
} from "../_lib";

export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const res = await db
    .prepare(
      `SELECT token, title, destination, view_count, revoked, expires_at, created_at
       FROM student_batch_shares
       WHERE user_id = ? AND revoked = 0
       ORDER BY created_at DESC LIMIT 20`
    )
    .bind(user.id)
    .all<{
      token: string;
      title: string;
      destination: string;
      view_count: number;
      revoked: number;
      expires_at: string | null;
      created_at: string;
    }>();

  return Response.json({
    shares: res.results.map((r) => ({
      token: r.token,
      title: r.title,
      destination: r.destination,
      viewCount: r.view_count,
      expiresAt: r.expires_at,
      createdAt: r.created_at,
    })),
  });
}

export async function onRequestPost(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Sign in to publish a batch share link." }, { status: 401 });

  let body: {
    title?: string;
    destination?: string;
    currency?: string;
    expiresInDays?: number;
    studentHub?: unknown;
  };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const sanitized = sanitizeStudentHubPayload(body.studentHub ?? {});
  const title = String(body.title || "College Batch Trip").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 80) || "College Batch Trip";
  const destination = String(body.destination || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60);
  const currency = ["INR", "USD", "EUR", "GBP"].includes(String(body.currency)) ? String(body.currency) : "INR";
  const days = typeof body.expiresInDays === "number" && body.expiresInDays > 0 ? Math.min(90, body.expiresInDays) : 30;
  const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
  const token = randomTokenHex(10);

  const estimate = computeStudentEstimate(sanitized.calc);
  const settlement = computeServerSettlements(sanitized.members, sanitized.expenses);
  const sharePayload = {
    title,
    destination,
    currency,
    calc: sanitized.calc,
    estimate,
    settlement,
    members: sanitized.members,
    expenses: sanitized.expenses,
    checks: sanitized.checks,
  };

  await db
    .prepare(
      `INSERT INTO student_batch_shares (token, user_id, title, destination, payload_json, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(token, user.id, title, destination, JSON.stringify(sharePayload), expiresAt)
    .run();

  await logAuditEvent(db, user.id, "student_share_created", `Published batch share "${title}"`, context.request);

  return Response.json({ token, title, destination, expiresAt, estimate, settlement }, { status: 201 });
}

export async function onRequestDelete(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const url = new URL(context.request.url);
  const token = url.searchParams.get("token")?.trim() || "";
  if (!/^[a-f0-9]{16,40}$/.test(token)) {
    return Response.json({ error: "Invalid share token." }, { status: 400 });
  }

  await db
    .prepare("UPDATE student_batch_shares SET revoked = 1 WHERE token = ? AND user_id = ?")
    .bind(token, user.id)
    .run();

  await logAuditEvent(db, user.id, "student_share_revoked", `Revoked batch share ${token.slice(0, 8)}`, context.request);
  return Response.json({ ok: true, revoked: token });
}
