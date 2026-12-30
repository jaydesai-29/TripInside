import { getSessionToken, makeSessionCookie, sha256Hex, verifyCsrfOrigin, type PagesEnv } from "../_lib";

export async function onRequestPost(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const db = context.env.DB;
  const token = getSessionToken(context.request);
  if (db && token) {
    const tokenHash = await sha256Hex(token);
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  return Response.json(
    { ok: true },
    { headers: { "Set-Cookie": makeSessionCookie("", context.request, true) } }
  );
}
