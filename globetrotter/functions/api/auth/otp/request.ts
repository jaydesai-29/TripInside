import {
  checkRateLimit,
  isValidEmail,
  logAuditEvent,
  normalizePhone,
  randomOtp6,
  randomTokenHex,
  sha256Hex,
  verifyCsrfOrigin,
  type PagesEnv,
} from "../../_lib";

export async function onRequestPost(context: { request: Request; env: PagesEnv }): Promise<Response> {
  if (!verifyCsrfOrigin(context.request)) {
    return Response.json({ error: "Cross-origin request blocked." }, { status: 403 });
  }
  const { env, request } = context;
  const db = env.DB;
  if (!db) return Response.json({ error: "Database not bound." }, { status: 503 });

  let body: { channel?: string; destination?: string };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const channel = body.channel === "sms" ? "sms" : body.channel === "email" ? "email" : null;
  if (!channel) return Response.json({ error: "Channel must be 'email' or 'sms'." }, { status: 400 });

  const rawDest = String(body.destination || "").trim();
  const destination = channel === "email" ? rawDest.toLowerCase() : normalizePhone(rawDest);

  if (!destination || (channel === "email" && !isValidEmail(destination))) {
    return Response.json(
      { error: channel === "email" ? "Enter a valid email address." : "Enter a valid mobile number (e.g. +919876543210 or 10-digit IN number)." },
      { status: 400 }
    );
  }

  // Ensure delivery provider is configured BEFORE generating an OTP
  if (channel === "email" && (!env.RESEND_API_KEY || !env.OTP_EMAIL_FROM)) {
    return Response.json(
      { error: "Email OTP provider not configured yet (set RESEND_API_KEY & OTP_EMAIL_FROM secrets)." },
      { status: 503 }
    );
  }
  if (channel === "sms" && (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER)) {
    return Response.json(
      { error: "Use Firebase Phone Authentication or configure Twilio SMS secrets." },
      { status: 503 }
    );
  }

  // Enforce 30-second server-side resend cooldown + max 3 OTP sends per 10 minutes
  const cooldownOk = await checkRateLimit(db, `otp_cd:${channel}:${destination}`, 1, 30_000);
  if (!cooldownOk) {
    return Response.json({ error: "Please wait 30 seconds before requesting another code." }, { status: 429 });
  }
  const allowed = await checkRateLimit(db, `otp:${channel}:${destination}`, 3, 10 * 60_000);
  if (!allowed) {
    return Response.json({ error: "Too many OTP requests. Wait 10 minutes and try again." }, { status: 429 });
  }

  const code = randomOtp6();
  const salt = randomTokenHex(12);
  const codeHash = await sha256Hex(`${salt}:${code}`);
  const id = `otp_${randomTokenHex(10)}`;
  const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();

  try {
    if (channel === "email") {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: env.OTP_EMAIL_FROM,
          to: [destination],
          subject: `${code} is your TripInside verification code`,
          html: `<div style="font-family:Inter,system-ui,sans-serif;max-width:480px;margin:0 auto;padding:28px;color:#0F1D2B;border:1px solid #E2E8F0;border-radius:16px">
            <p style="font-size:12px;font-weight:700;letter-spacing:0.08em;color:#0B6E99;margin:0 0 8px">TRIPINSIDE</p>
            <h2 style="margin:0 0 12px;font-size:20px">Your verification code</h2>
            <div style="font-size:34px;font-weight:800;letter-spacing:8px;padding:16px 20px;background:#F7F9FB;border-radius:12px;text-align:center;color:#0B6E99;margin:16px 0">${code}</div>
            <p style="font-size:13px;color:#4B6075;margin:0">This code expires in <strong>5 minutes</strong> and can only be used once. If you didn't request this, you can safely ignore this email.</p>
          </div>`,
        }),
      });
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { message?: string };
        const msg =
          res.status === 403 && /testing emails|verify a domain/i.test(errJson.message || "")
            ? "Resend sandbox sender (onboarding@resend.dev) can only deliver to your Resend account email. Verify a custom domain in Resend."
            : errJson.message || "Could not deliver email OTP. Check Resend sender verification.";
        return Response.json({ error: msg }, { status: res.status === 401 ? 502 : 400 });
      }
    } else {
      const auth = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`);
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            From: env.TWILIO_FROM_NUMBER!,
            To: destination,
            Body: `Your TripInside login code is ${code}. Expires in 5 minutes. Do not share this code.`,
          }),
        }
      );
      if (!res.ok) return Response.json({ error: "Could not deliver SMS OTP. Check Twilio sender settings." }, { status: 502 });
    }
  } catch {
    return Response.json({ error: "Network error sending verification code." }, { status: 502 });
  }

  // Persist hashed OTP challenge ONLY after real delivery succeeds
  await db
    .prepare(
      `INSERT INTO otp_challenges (id, channel, destination, code_hash, code_salt, attempts, expires_at, used)
       VALUES (?, ?, ?, ?, ?, 0, ?, 0)`
    )
    .bind(id, channel, destination, codeHash, salt, expiresAt)
    .run();

  await logAuditEvent(db, null, `otp_request_${channel}`, `Sent OTP via ${channel}`, request);
  return Response.json({ ok: true, challengeId: id, channel, expiresInSeconds: 300, delivery: channel });
}
