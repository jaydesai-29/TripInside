import {
  createSession,
  isMobileClient,
  logAuditEvent,
  makeSessionCookie,
  randomTokenHex,
  sha256Hex,
  timingSafeEqual,
  toPublicUser,
  verifyCsrfOrigin,
  type PagesEnv,
  type UserRow,
} from "../../_lib";

interface OtpRow {
  id: string;
  channel: "email" | "sms";
  destination: string;
  code_hash: string;
  code_salt: string;
  attempts: number;
  expires_at: string;
  used: number;
}

export async function onRequestPost(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const { env, request } = context;
  const db = env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });

  let body: { challengeId?: string; code?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const challengeId = String(body.challengeId || "").trim();
  const code = String(body.code || "").replace(/\D/g, "");
  if (!challengeId || code.length !== 6) {
    return Response.json({ error: "Enter the 6-digit verification code." }, { status: 400 });
  }

  const row = await db
    .prepare("SELECT * FROM otp_challenges WHERE id = ?")
    .bind(challengeId)
    .first<OtpRow>();

  if (!row || row.used) return Response.json({ error: "Code invalid or already used. Request a new code." }, { status: 400 });
  if (row.expires_at < new Date().toISOString()) {
    return Response.json({ error: "Code expired. Request a new 6-digit code." }, { status: 400 });
  }
  if (row.attempts >= 5) {
    return Response.json({ error: "Too many wrong attempts. Request a new code." }, { status: 429 });
  }

  const candidateHash = await sha256Hex(`${row.code_salt}:${code}`);
  if (!timingSafeEqual(candidateHash, row.code_hash)) {
    await db.prepare("UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?").bind(row.id).run();
    return Response.json({ error: "Incorrect code. Please check and try again." }, { status: 401 });
  }

  // Mark challenge single-use consumed
  await db.prepare("UPDATE otp_challenges SET used = 1 WHERE id = ?").bind(row.id).run();

  // Upsert user by email or phone
  const now = new Date().toISOString();
  let userRow =
    row.channel === "email"
      ? await db.prepare("SELECT * FROM users WHERE email = ?").bind(row.destination).first<UserRow>()
      : await db.prepare("SELECT * FROM users WHERE phone = ?").bind(row.destination).first<UserRow>();

  if (!userRow) {
    const id = `usr_${randomTokenHex(10)}`;
    const syntheticEmail =
      row.channel === "email" ? row.destination : `${row.destination.replace(/\D/g, "")}@phone.tripinside.local`;
    const displayName =
      row.channel === "email" ? row.destination.split("@")[0].slice(0, 40) : `Traveler ${row.destination.slice(-4)}`;
    await db
      .prepare(
        `INSERT INTO users (id, email, phone, name, password_hash, password_salt, auth_provider, last_login_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, '', '', ?, ?, ?, ?)`
      )
      .bind(id, syntheticEmail, row.channel === "sms" ? row.destination : null, displayName, `otp_${row.channel}`, now, now, now)
      .run();
    userRow = await db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();
  } else {
    await db.prepare("UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?").bind(now, now, userRow.id).run();
  }

  if (!userRow) return Response.json({ error: "Could not finalize sign-in." }, { status: 500 });

  const sessionToken = await createSession(db, userRow.id);
  await logAuditEvent(db, userRow.id, `otp_login_${row.channel}`, `Signed in via ${row.channel} OTP`, request);

  const payload = isMobileClient(request)
    ? { user: toPublicUser(userRow), sessionToken }
    : { user: toPublicUser(userRow) };
  return Response.json(
    payload,
    { status: 200, headers: { "Set-Cookie": makeSessionCookie(sessionToken, request) } }
  );
}
