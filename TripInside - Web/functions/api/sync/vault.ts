import { getSessionUser, verifyCsrfOrigin, type PagesEnv } from "../_lib";

export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  const row = await db
    .prepare("SELECT payload_json, updated_at FROM user_vaults WHERE user_id = ?")
    .bind(user.id)
    .first<{ payload_json: string; updated_at: string }>();

  if (!row) return Response.json({ vault: null, updatedAt: null });
  return Response.json({ vault: JSON.parse(row.payload_json), updatedAt: row.updated_at });
}

export async function onRequestPut(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  let body: { vault?: unknown };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const serialized = JSON.stringify(body.vault ?? {});
  if (serialized.length > 500_000) {
    return Response.json({ error: "Vault payload too large." }, { status: 413 });
  }
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO user_vaults (user_id, payload_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET payload_json = excluded.payload_json, updated_at = excluded.updated_at`
    )
    .bind(user.id, serialized, now)
    .run();

  return Response.json({ ok: true, updatedAt: now });
}
