import { getSessionUser, logAuditEvent, randomTokenHex, verifyCsrfOrigin, type PagesEnv } from "../_lib";

export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const { results } = await db
    .prepare("SELECT id, category, priority, subject, message, status, created_at FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC LIMIT 50")
    .bind(user.id)
    .all();
  return Response.json({ tickets: results });
}

export async function onRequestPost(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) return Response.json({ error: "Cross-origin blocked." }, { status: 403 });
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const body = (await context.request.json().catch(() => ({}))) as {
    category?: string;
    priority?: string;
    subject?: string;
    message?: string;
  };
  const subject = String(body.subject || "").trim().slice(0, 120);
  const message = String(body.message || "").trim().slice(0, 2000);
  if (!subject || !message) return Response.json({ error: "Subject and message are required." }, { status: 400 });

  const allowedPriorities = new Set(["low", "normal", "high", "urgent"]);
  const priority = allowedPriorities.has(String(body.priority)) ? String(body.priority) : "normal";
  const id = `tkt_${randomTokenHex(8)}`;

  await db
    .prepare("INSERT INTO support_tickets (id, user_id, category, priority, subject, message) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, user.id, String(body.category || "general").slice(0, 32), priority, subject, message)
    .run();

  await logAuditEvent(db, user.id, "support_ticket_created", `Opened ticket ${id}`, context.request);
  return Response.json({ ok: true, id, status: "open" }, { status: 201 });
}
