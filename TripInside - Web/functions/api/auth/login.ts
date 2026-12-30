import {
  checkRateLimit,
  createSession,
  hashPassword,
  isMobileClient,
  isValidEmail,
  logAuditEvent,
  makeSessionCookie,
  timingSafeEqual,
  toPublicUser,
  verifyCsrfOrigin,
  type PagesEnv,
  type UserRow,
} from "../_lib";

interface LockRow extends UserRow {
  failed_attempts?: number;
  locked_until?: string | null;
}

export async function onRequestPost(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });

  const ip = context.request.headers.get("CF-Connecting-IP") || "local";
  if (!(await checkRateLimit(db, `login:${ip}`, 20, 15 * 60_000))) {
    return Response.json({ error: "Too many login attempts. Try again in 15 minutes." }, { status: 429 });
  }

  let body: { email?: string; password?: string };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!isValidEmail(email) || !password) {
    return Response.json({ error: "Email and password are required." }, { status: 400 });
  }

  const row = await db.prepare("SELECT * FROM users WHERE email = ?").bind(email).first<LockRow>();
  if (!row) return Response.json({ error: "Invalid email or password." }, { status: 401 });

  if (row.locked_until && row.locked_until > new Date().toISOString()) {
    return Response.json(
      { error: "Account temporarily locked after repeated failed attempts. Try again in 15 minutes." },
      { status: 429, headers: { "Retry-After": "900" } }
    );
  }

  const { hash } = await hashPassword(password, row.password_salt);
  if (!timingSafeEqual(hash, row.password_hash)) {
    const nextFails = (row.failed_attempts ?? 0) + 1;
    const lockedUntil = nextFails >= 5 ? new Date(Date.now() + 15 * 60_000).toISOString() : null;
    await db
      .prepare("UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?")
      .bind(nextFails, lockedUntil, row.id)
      .run();
    await logAuditEvent(
      db,
      row.id,
      lockedUntil ? "account_locked" : "failed_login",
      lockedUntil ? "Locked 15m after 5 failed attempts" : `Failed attempt ${nextFails}/5`,
      context.request
    );
    return Response.json(
      { error: lockedUntil ? "Too many failed attempts. Account locked for 15 minutes." : "Invalid email or password." },
      { status: lockedUntil ? 429 : 401 }
    );
  }

  await db
    .prepare("UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = ? WHERE id = ?")
    .bind(new Date().toISOString(), row.id)
    .run();

  const token = await createSession(db, row.id);
  await logAuditEvent(db, row.id, "login", "Signed in successfully", context.request);
  const payload = isMobileClient(context.request)
    ? { user: toPublicUser(row), sessionToken: token }
    : { user: toPublicUser(row) };
  return Response.json(
    payload,
    { status: 200, headers: { "Set-Cookie": makeSessionCookie(token, context.request) } }
  );
}
