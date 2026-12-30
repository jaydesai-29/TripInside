import {
  getSessionUser,
  hashPassword,
  makeSessionCookie,
  timingSafeEqual,
  verifyCsrfOrigin,
  type PagesEnv,
} from "../_lib";

export async function onRequestDelete(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });
  const user = await getSessionUser(context.request, db);
  if (!user) return Response.json({ error: "Authentication required." }, { status: 401 });

  let body: { password?: string; confirmEmail?: string } = {};
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Account confirmation required." }, { status: 400 });
  }

  // Password accounts verify password; passwordless OTP/OAuth accounts verify matching email
  if (user.password_hash && user.password_salt) {
    const { hash } = await hashPassword(String(body.password || ""), user.password_salt);
    if (!timingSafeEqual(hash, user.password_hash)) {
      return Response.json({ error: "Incorrect password." }, { status: 403 });
    }
  } else {
    const typed = String(body.confirmEmail || "").trim().toLowerCase();
    if (typed !== user.email.toLowerCase()) {
      return Response.json({ error: "Type your account email exactly to confirm deletion." }, { status: 403 });
    }
  }

  // Cascades delete sessions, trips, share_links, user_vaults, audit_logs
  await db.prepare("DELETE FROM users WHERE id = ?").bind(user.id).run();
  return Response.json(
    { ok: true, deleted: true },
    { headers: { "Set-Cookie": makeSessionCookie("", context.request, true) } }
  );
}
