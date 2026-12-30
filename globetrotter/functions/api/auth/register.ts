import {
  checkPasswordPolicy,
  checkRateLimit,
  createSession,
  hashPassword,
  isMobileClient,
  isValidEmail,
  logAuditEvent,
  makeSessionCookie,
  randomTokenHex,
  toPublicUser,
  verifyCsrfOrigin,
  type PagesEnv,
  type UserRow,
} from "../_lib";

export async function onRequestPost(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const db = context.env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });

  const ip = context.request.headers.get("CF-Connecting-IP") || "local";
  const allowed = await checkRateLimit(db, `reg:${ip}`, 10, 15 * 60_000);
  if (!allowed) {
    return Response.json({ error: "Too many registration attempts. Please try again later." }, { status: 429 });
  }

  let body: { email?: string; password?: string; name?: string; homeCity?: string };
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const name = String(body.name || "").trim().slice(0, 80) || "Traveler";
  const homeCity = String(body.homeCity || "Ahmedabad").trim().slice(0, 60) || "Ahmedabad";

  if (!isValidEmail(email)) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
  const policyErr = checkPasswordPolicy(password);
  if (policyErr) return Response.json({ error: policyErr }, { status: 400 });

  const existing = await db.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
  if (existing) return Response.json({ error: "An account with this email already exists." }, { status: 409 });

  const id = `usr_${randomTokenHex(10)}`;
  const { hash, salt } = await hashPassword(password);
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO users (id, email, name, password_hash, password_salt, home_city, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(id, email, name, hash, salt, homeCity, now, now)
    .run();

  const row = await db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();
  if (!row) return Response.json({ error: "Could not create user." }, { status: 500 });

  const token = await createSession(db, id);
  await logAuditEvent(db, id, "register", "Account created", context.request);
  const payload = isMobileClient(context.request)
    ? { user: toPublicUser(row), sessionToken: token }
    : { user: toPublicUser(row) };
  return Response.json(
    payload,
    { status: 201, headers: { "Set-Cookie": makeSessionCookie(token, context.request) } }
  );
}
