import {
  createSession,
  getCookie,
  logAuditEvent,
  makeOAuthStateCookie,
  makeSessionCookie,
  OAUTH_STATE_COOKIE,
  randomTokenHex,
  timingSafeEqual,
  type PagesEnv,
  type UserRow,
} from "../../../_lib";

function b64url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeJwtPayload(jwt: string): Record<string, unknown> {
  const part = jwt.split(".")[1] || "";
  const padded = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
  return JSON.parse(atob(padded)) as Record<string, unknown>;
}

async function buildAppleClientSecret(env: PagesEnv): Promise<string> {
  const pem = String(env.APPLE_PRIVATE_KEY || "")
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "ES256", kid: env.APPLE_KEY_ID }));
  const payload = b64url(
    JSON.stringify({
      iss: env.APPLE_TEAM_ID,
      iat: now,
      exp: now + 300,
      aud: "https://appleid.apple.com",
      sub: env.APPLE_CLIENT_ID,
    })
  );
  const sig = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(`${header}.${payload}`)
  );
  return `${header}.${payload}.${b64url(new Uint8Array(sig))}`;
}

function redirectError(origin: string, msg: string, request: Request, isMobile = false): Response {
  const headers = new Headers();
  headers.append("Set-Cookie", makeOAuthStateCookie("", request, true));
  headers.set(
    "Location",
    isMobile
      ? `tripinside://auth?error=${encodeURIComponent(msg)}`
      : `${origin}/?auth_error=${encodeURIComponent(msg)}`
  );
  return new Response(null, { status: 302, headers });
}

async function handleCallback(context: {
  request: Request;
  params: { provider?: string };
  env: PagesEnv;
}): Promise<Response> {
  const { request, env } = context;
  const db = env.DB;
  const provider = String(context.params.provider || "").toLowerCase();
  const origin = new URL(request.url).origin;
  const redirectUri = `${origin}/api/auth/oauth/${provider}/callback`;

  if (!db) return redirectError(origin, "Database not configured.", request);

  let code = "";
  let state = "";
  let appleName = "";

  if (request.method === "POST") {
    const form = await request.formData();
    code = String(form.get("code") || "");
    state = String(form.get("state") || "");
    const rawUser = String(form.get("user") || "");
    if (rawUser) {
      try {
        const u = JSON.parse(rawUser) as { name?: { firstName?: string; lastName?: string } };
        appleName = [u.name?.firstName, u.name?.lastName].filter(Boolean).join(" ").trim();
      } catch {
        // ignore optional Apple name blob
      }
    }
  } else {
    const u = new URL(request.url);
    code = u.searchParams.get("code") || "";
    state = u.searchParams.get("state") || "";
  }

  const savedState = getCookie(request, OAUTH_STATE_COOKIE) || "";
  const isMobile = state.endsWith(".mob");
  if (!code || !state || !savedState || !timingSafeEqual(state, savedState)) {
    return redirectError(origin, "OAuth state check failed. Please try signing in again.", request, isMobile);
  }

  let subject = "";
  let email = "";
  let displayName = "Traveler";

  try {
    if (provider === "google") {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: env.GOOGLE_CLIENT_ID || "",
          client_secret: env.GOOGLE_CLIENT_SECRET || "",
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }),
      });
      if (!tokenRes.ok) return redirectError(origin, "Google token exchange failed.", request);
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
        headers: { Authorization: `Bearer ${tokenJson.access_token || ""}` },
      });
      if (!profileRes.ok) return redirectError(origin, "Could not fetch Google profile.", request);
      const profile = (await profileRes.json()) as { sub?: string; email?: string; name?: string; email_verified?: boolean };
      if (!profile.sub || !profile.email || profile.email_verified === false) {
        return redirectError(origin, "A verified Google email is required.", request);
      }
      subject = profile.sub;
      email = profile.email.toLowerCase();
      displayName = (profile.name || email.split("@")[0]).slice(0, 80);
    } else if (provider === "meta") {
      const tokenUrl = new URL("https://graph.facebook.com/v21.0/oauth/access_token");
      tokenUrl.searchParams.set("client_id", env.META_APP_ID || "");
      tokenUrl.searchParams.set("client_secret", env.META_APP_SECRET || "");
      tokenUrl.searchParams.set("redirect_uri", redirectUri);
      tokenUrl.searchParams.set("code", code);
      const tokenRes = await fetch(tokenUrl.toString());
      if (!tokenRes.ok) return redirectError(origin, "Meta token exchange failed.", request);
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      const meRes = await fetch(
        `https://graph.facebook.com/v21.0/me?fields=id,name,email&access_token=${encodeURIComponent(tokenJson.access_token || "")}`
      );
      if (!meRes.ok) return redirectError(origin, "Could not fetch Meta profile.", request);
      const profile = (await meRes.json()) as { id?: string; name?: string; email?: string };
      if (!profile.id || !profile.email) {
        return redirectError(origin, "Meta account must share an email address.", request);
      }
      subject = profile.id;
      email = profile.email.toLowerCase();
      displayName = (profile.name || email.split("@")[0]).slice(0, 80);
    } else if (provider === "apple") {
      const clientSecret = await buildAppleClientSecret(env);
      const tokenRes = await fetch("https://appleid.apple.com/auth/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
          client_id: env.APPLE_CLIENT_ID || "",
          client_secret: clientSecret,
        }),
      });
      if (!tokenRes.ok) return redirectError(origin, "Apple token exchange failed.", request);
      const tokenJson = (await tokenRes.json()) as { id_token?: string };
      if (!tokenJson.id_token) return redirectError(origin, "Missing Apple ID token.", request);
      const claims = decodeJwtPayload(tokenJson.id_token);
      if (claims.iss !== "https://appleid.apple.com" || claims.aud !== env.APPLE_CLIENT_ID) {
        return redirectError(origin, "Invalid Apple token claims.", request);
      }
      subject = String(claims.sub || "");
      email = String(claims.email || `${subject}@privaterelay.appleid.com`).toLowerCase();
      displayName = (appleName || email.split("@")[0]).slice(0, 80);
    } else if (provider === "microsoft") {
      const tokenRes = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: env.MICROSOFT_CLIENT_ID || "",
          client_secret: env.MICROSOFT_CLIENT_SECRET || "",
          code,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }),
      });
      if (!tokenRes.ok) return redirectError(origin, "Microsoft token exchange failed.", request);
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      const meRes = await fetch("https://graph.microsoft.com/v1.0/me", {
        headers: { Authorization: `Bearer ${tokenJson.access_token || ""}` },
      });
      if (!meRes.ok) return redirectError(origin, "Could not fetch Microsoft profile.", request);
      const profile = (await meRes.json()) as { id?: string; displayName?: string; mail?: string; userPrincipalName?: string };
      const mail = (profile.mail || profile.userPrincipalName || "").toLowerCase();
      if (!profile.id || !mail.includes("@")) return redirectError(origin, "Microsoft account must expose an email.", request);
      subject = profile.id;
      email = mail;
      displayName = (profile.displayName || mail.split("@")[0]).slice(0, 80);
    } else {
      return redirectError(origin, "Unsupported provider.", request);
    }
  } catch {
    return redirectError(origin, "OAuth verification error. Please try again.", request);
  }

  // Find or create user in D1
  let row = await db
    .prepare("SELECT * FROM users WHERE (auth_provider = ? AND provider_subject = ?) OR email = ?")
    .bind(provider, subject, email)
    .first<UserRow>();

  const now = new Date().toISOString();
  if (!row) {
    const id = `usr_${randomTokenHex(10)}`;
    await db
      .prepare(
        `INSERT INTO users (id, email, name, password_hash, password_salt, auth_provider, provider_subject, last_login_at, created_at, updated_at)
         VALUES (?, ?, ?, '', '', ?, ?, ?, ?, ?)`
      )
      .bind(id, email, displayName, provider, subject, now, now, now)
      .run();
    row = await db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();
  } else {
    await db
      .prepare("UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?")
      .bind(now, now, row.id)
      .run();
  }

  if (!row) return redirectError(origin, "Could not complete account sign-in.", request, isMobile);

  const sessionToken = await createSession(db, row.id);
  await logAuditEvent(db, row.id, `oauth_login_${provider}`, `Signed in via ${provider}`, request);

  const headers = new Headers();
  headers.append("Set-Cookie", makeOAuthStateCookie("", request, true));
  if (isMobile) {
    const cb = new URL("tripinside://auth");
    cb.searchParams.set("token", sessionToken);
    cb.searchParams.set("id", row.id);
    cb.searchParams.set("email", row.email);
    cb.searchParams.set("name", row.name);
    headers.set("Location", cb.toString());
  } else {
    headers.append("Set-Cookie", makeSessionCookie(sessionToken, request));
    headers.set("Location", `${origin}/`);
  }
  return new Response(null, { status: 302, headers });
}

export const onRequestGet = handleCallback;
export const onRequestPost = handleCallback;
