import {
  getSessionUser,
  logAuditEvent,
  makeSessionCookie,
  verifyCsrfOrigin,
  type PagesEnv,
} from "../_lib";

export async function onRequestPost(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(user.id).run();
  await logAuditEvent(db, user.id, "logout_all", "Revoked all active sessions", context.request);

  return Response.json(
    { ok: true },
    { headers: { "Set-Cookie": makeSessionCookie("", context.request, true) } }
  );
}
