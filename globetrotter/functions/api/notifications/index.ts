import { getSessionUser, randomTokenHex, verifyCsrfOrigin, type PagesEnv } from "../_lib";

export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const { results } = await db
    .prepare("SELECT id, category, title, body, is_read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50")
    .bind(user.id)
    .all();
  return Response.json({ notifications: results });
}

export async function onRequestPost(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) return Response.json({ error: "Cross-origin blocked." }, { status: 403 });
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  let body: { action?: string; category?: string; title?: string; body?: string };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }

  if (body.action === "mark_all_read") {
    await db.prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?").bind(user.id).run();
    return Response.json({ ok: true });
  }

  const title = String(body.title || "").trim().slice(0, 100);
  if (!title) return Response.json({ error: "Title required." }, { status: 400 });
  const id = `ntf_${randomTokenHex(8)}`;
  await db
    .prepare("INSERT INTO notifications (id, user_id, category, title, body) VALUES (?, ?, ?, ?, ?)")
    .bind(id, user.id, String(body.category || "info").slice(0, 24), title, String(body.body || "").slice(0, 280))
    .run();
  return Response.json({ ok: true, id }, { status: 201 });
}
