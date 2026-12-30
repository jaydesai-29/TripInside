import { getSessionUser, type PagesEnv } from "../_lib";

export async function onRequestGet(context: { params: { token?: string }; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const token = String(context.params.token || "");
  if (!token) return Response.json({ error: "Missing share token." }, { status: 400 });

  const row = await db
    .prepare("SELECT token, mode, payload_json, expires_at, revoked FROM share_links WHERE token = ?")
    .bind(token)
    .first<{ token: string; mode: string; payload_json: string; expires_at: string | null; revoked: number }>();

  if (!row) return Response.json({ error: "Share link not found." }, { status: 404 });
  if (row.revoked || (row.expires_at && row.expires_at < new Date().toISOString())) {
    return Response.json({ error: "This share link has expired or been revoked." }, { status: 410 });
  }

  return Response.json({ token: row.token, mode: row.mode, trip: JSON.parse(row.payload_json) });
}

export async function onRequestDelete(context: {
  request: Request;
  params: { token?: string };
  env: PagesEnv;
}): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });
  const token = String(context.params.token || "");
  await db
    .prepare("UPDATE share_links SET revoked = 1 WHERE token = ? AND user_id = ?")
    .bind(token, user.id)
    .run();
  return Response.json({ ok: true });
}
