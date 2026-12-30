import { getSessionUser, verifyCsrfOrigin, type PagesEnv, type UserRow } from "./_lib";

export async function onRequestGet(context: { env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ flags: {} });
  const { results } = await db.prepare("SELECT key, enabled, description FROM feature_flags").all<{ key: string; enabled: number; description: string }>();
  const flags: Record<string, boolean> = {};
  for (const r of results) flags[r.key] = Boolean(r.enabled);
  return Response.json({ flags, items: results });
}

export async function onRequestPut(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) return Response.json({ error: "Cross-origin blocked." }, { status: 403 });
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = (await getSessionUser(context.request, db)) as (UserRow & { role?: string }) | null;
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });
  if (user.role !== "admin") return Response.json({ error: "Admin role required." }, { status: 403 });

  const body = (await context.request.json().catch(() => ({}))) as { key?: string; enabled?: boolean };
  const key = String(body.key || "").trim().slice(0, 60);
  if (!key) return Response.json({ error: "Flag key required." }, { status: 400 });
  await db
    .prepare("INSERT INTO feature_flags (key, enabled, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at")
    .bind(key, body.enabled ? 1 : 0)
    .run();
  return Response.json({ ok: true, key, enabled: Boolean(body.enabled) });
}
