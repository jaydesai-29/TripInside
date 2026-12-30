import { getSessionUser, type PagesEnv } from "../_lib";

export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const { results } = await db
    .prepare(
      "SELECT id, event, detail, ip_hint, created_at FROM audit_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 30"
    )
    .bind(user.id)
    .all();

  return Response.json({ events: results });
}
