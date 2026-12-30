import { getSessionToken, getSessionUser, sha256Hex, verifyCsrfOrigin, type PagesEnv } from "../_lib";

export async function onRequestGet(context: { request: Request; env: PagesEnv }): Promise<Response> {
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  // Support both HttpOnly cookie (Web) and Bearer token (Android/iOS native)
  const curToken = getSessionToken(context.request);
  const curHash = curToken ? await sha256Hex(curToken) : "";
  const { results } = await db
    .prepare("SELECT token_hash, expires_at, created_at FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC")
    .bind(user.id, new Date().toISOString())
    .all<{ token_hash: string; expires_at: string; created_at: string }>();

  // Never leak raw token_hash — return truncated safe id + isCurrent boolean
  return Response.json({
    sessions: results.map((s) => ({
      id: s.token_hash.slice(0, 8),
      current: s.token_hash === curHash,
      createdAt: s.created_at,
      expiresAt: s.expires_at,
    })),
  });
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
  const shortId = (url.searchParams.get("id") || "").trim().toLowerCase();
  if (!/^[a-f0-9]{8}$/.test(shortId)) {
    return Response.json({ error: "Invalid session id." }, { status: 400 });
  }

  await db
    .prepare("DELETE FROM sessions WHERE user_id = ? AND substr(token_hash, 1, 8) = ?")
    .bind(user.id, shortId)
    .run();

  return Response.json({ ok: true, revokedId: shortId });
}
