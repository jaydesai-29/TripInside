import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import {
  computeServerSettlements,
  computeStudentEstimate,
  sanitizeStudentHubPayload,
} from "./functions/api/student/_lib";
import { retrieveTripContext } from "./functions/api/ai/_rag";

const AI_REPLY_CACHE = new Map<string, { expiresAt: number; provider: string; modelId: string; model: string; reply: string }>();
const AI_CACHE_TTL_MS = 5 * 60_000;
const AI_CACHE_MAX = 64;

const DEV_DB_PATH = path.resolve(process.cwd(), ".tripinside-dev-db.json");
const SESSION_COOKIE = "ti_session";
const COMMON_WEAK = new Set([
  "password", "password1", "password123", "12345678", "123456789", "qwerty123", "admin123", "welcome123", "tripinside",
]);

interface DevUser {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  passwordSalt: string;
  homeCity: string;
  currency: string;
  units: string;
  failedAttempts?: number;
  lockedUntil?: string | null;
  lastLoginAt?: string | null;
  createdAt: string;
}

interface DevAudit {
  id: string;
  user_id: string | null;
  event: string;
  detail: string;
  ip_hint: string;
  created_at: string;
}

interface DevOtp {
  id: string;
  channel: "email" | "sms";
  destination: string;
  codeHash: string;
  codeSalt: string;
  attempts: number;
  expiresAt: string;
  used: boolean;
}

interface DevStudentShare {
  token: string;
  userId: string;
  title: string;
  destination: string;
  payload: unknown;
  viewCount: number;
  revoked: boolean;
  expiresAt: string | null;
  createdAt: string;
}

interface DevDb {
  users: DevUser[];
  sessions: Record<string, { userId: string; expiresAt: string }>;
  tripsByUser: Record<string, unknown[]>;
  vaultByUser: Record<string, unknown>;
  studentHubByUser?: Record<string, { payload: unknown; updatedAt: string }>;
  studentShares?: Record<string, DevStudentShare>;
  shares: Record<string, { token: string; userId: string; trip: unknown; mode: string; expiresAt: string | null; revoked: boolean }>;
  auditLogs?: DevAudit[];
  otpChallenges?: DevOtp[];
}

function readDevDb(): DevDb {
  try {
    if (fs.existsSync(DEV_DB_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(DEV_DB_PATH, "utf8")) as DevDb;
      return {
        ...parsed,
        auditLogs: parsed.auditLogs ?? [],
        studentHubByUser: parsed.studentHubByUser ?? {},
        studentShares: parsed.studentShares ?? {},
      };
    }
  } catch {
    // recreate on corrupt file
  }
  return {
    users: [],
    sessions: {},
    tripsByUser: {},
    vaultByUser: {},
    studentHubByUser: {},
    studentShares: {},
    shares: {},
    auditLogs: [],
  };
}

function writeDevDb(db: DevDb): void {
  fs.writeFileSync(DEV_DB_PATH, JSON.stringify(db, null, 2), "utf8");
}

function addAudit(db: DevDb, userId: string | null, event: string, detail: string) {
  db.auditLogs = db.auditLogs ?? [];
  db.auditLogs.unshift({
    id: `aud_${crypto.randomBytes(6).toString("hex")}`,
    user_id: userId,
    event,
    detail,
    ip_hint: "127.0.*.*",
    created_at: new Date().toISOString(),
  });
  if (db.auditLogs.length > 500) db.auditLogs.length = 500;
}

function checkPasswordPolicy(password: string): string | null {
  if (password.length < 8 || password.length > 128) return "Password must be 8–128 characters.";
  if (COMMON_WEAK.has(password.toLowerCase())) return "Choose a less common password.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return "Password must include uppercase, lowercase, and a number.";
  }
  return null;
}

function hashPassword(password: string, saltHex?: string) {
  const salt = saltHex ? Buffer.from(saltHex, "hex") : crypto.randomBytes(16);
  const hash = crypto.pbkdf2Sync(password, salt, 100_000, 32, "sha256").toString("hex");
  return { hash, salt: salt.toString("hex") };
}

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function publicUser(u: DevUser) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    homeCity: u.homeCity,
    currency: u.currency,
    units: u.units,
    createdAt: u.createdAt,
  };
}

function parseCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

function getBearerToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const m = authHeader.match(/^Bearer\s+(\S+)$/i);
  return m ? m[1] : null;
}

function getAuthedUser(cookieHeader: string | undefined, db: DevDb, authHeader?: string): DevUser | null {
  const token = getBearerToken(authHeader) ?? parseCookie(cookieHeader, SESSION_COOKIE);
  if (!token) return null;
  const sess = db.sessions[sha256(token)];
  if (!sess || sess.expiresAt < new Date().toISOString()) return null;
  return db.users.find((u) => u.id === sess.userId) ?? null;
}

function isMobileHeader(platformHeader: string | string[] | undefined): boolean {
  const val = Array.isArray(platformHeader) ? platformHeader[0] : platformHeader;
  return val?.toLowerCase() === "mobile";
}

function loadDevVars(): Record<string, string> {
  const filePath = path.resolve(process.cwd(), ".dev.vars");
  const vars: Record<string, string> = {};
  if (!fs.existsSync(filePath)) return vars;
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    vars[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return vars;
}

function verifySameOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin || !host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function tripinsideDevApi(): Plugin {
  return {
    name: "tripinside-dev-api",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || "").split("?")[0];
        if (!url.startsWith("/api/")) return next();

        const method = req.method || "GET";
        const sendJson = (status: number, data: unknown, cookie?: string) => {
          res.statusCode = status;
          res.setHeader("Content-Type", "application/json");
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("X-Frame-Options", "DENY");
          res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
          if (cookie) res.setHeader("Set-Cookie", cookie);
          res.end(JSON.stringify(data));
        };

        // CSRF origin defense on cookie-authenticated state-changing requests (Bearer bypasses cookie CSRF)
        if (
          (method === "POST" || method === "PUT" || method === "DELETE") &&
          !getBearerToken(req.headers.authorization) &&
          !verifySameOrigin(req.headers.origin, req.headers.host)
        ) {
          return sendJson(403, { error: "Cross-origin request blocked." });
        }

        const readBody = async () => {
          const chunks: Buffer[] = [];
          let total = 0;
          for await (const chunk of req) {
            const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
            total += buf.length;
            if (total > 1_000_000) return "TOO_LARGE" as const;
            chunks.push(buf);
          }
          try {
            return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as Record<string, unknown>;
          } catch {
            return null;
          }
        };

        const env = { ...loadDevVars(), ...process.env };

        if (url === "/api/health" && method === "GET") {
          return sendJson(200, {
            ok: true,
            service: "tripinside-api",
            runtime: "vite-dev-local",
            database: "local-json-sqlite-mirror",
            paymentsConfigured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
            security: {
              pbkdf2Iterations: 100_000,
              csrfOriginCheck: true,
              bruteForceLockout: true,
              auditLogging: true,
            },
            timestamp: new Date().toISOString(),
          });
        }

        if (url === "/api/auth/me" && method === "GET") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          return sendJson(200, { user: user ? publicUser(user) : null, backend: "local-dev" });
        }

        if (url === "/api/auth/providers" && method === "GET") {
          return sendJson(200, {
            providers: {
              google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
              meta: Boolean(env.META_APP_ID && env.META_APP_SECRET),
              apple: Boolean(env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY),
              microsoft: Boolean(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET),
              emailOtp: Boolean(env.RESEND_API_KEY && env.OTP_EMAIL_FROM),
              smsOtp: Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER),
            },
          });
        }

        if (url === "/api/auth/otp/request" && method === "POST") {
          const body = await readBody();
          if (!body || body === "TOO_LARGE") return sendJson(400, { error: "Invalid JSON body." });
          const channel = body.channel === "sms" ? "sms" : body.channel === "email" ? "email" : null;
          if (!channel) return sendJson(400, { error: "Invalid OTP channel." });
          const rawDest = String(body.destination || "").trim();
          const cleanedPhone = rawDest.replace(/[\s\-()]/g, "");
          const dest =
            channel === "email"
              ? rawDest.toLowerCase()
              : /^\+[1-9]\d{7,14}$/.test(cleanedPhone)
                ? cleanedPhone
                : /^[6-9]\d{9}$/.test(cleanedPhone)
                  ? `+91${cleanedPhone}`
                  : "";
          if (!dest || (channel === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(dest))) {
            return sendJson(400, { error: channel === "email" ? "Enter a valid email address." : "Enter a valid mobile number (+91... or 10 digits)." });
          }

          // Check provider secrets BEFORE generating or persisting an OTP challenge
          if (channel === "email" && (!env.RESEND_API_KEY || !env.OTP_EMAIL_FROM)) {
            return sendJson(503, { error: "Email OTP provider not configured (set RESEND_API_KEY & OTP_EMAIL_FROM)." });
          }
          if (channel === "sms" && (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER)) {
            return sendJson(503, { error: "Use Firebase Phone Authentication or configure Twilio SMS secrets." });
          }

          const db = readDevDb();
          db.otpChallenges = db.otpChallenges ?? [];

          // Enforce 30-second resend cooldown per destination + max 3 sends per 10 minutes
          const nowMs = Date.now();
          const recent = db.otpChallenges.filter((c) => {
            const createdMs = new Date(c.expiresAt).getTime() - 5 * 60_000;
            return c.channel === channel && c.destination === dest && nowMs - createdMs < 10 * 60_000;
          });
          if (recent.length > 0) {
            const lastCreatedMs = new Date(recent[0].expiresAt).getTime() - 5 * 60_000;
            const waitSec = Math.ceil((30_000 - (nowMs - lastCreatedMs)) / 1000);
            if (waitSec > 0) {
              return sendJson(429, { error: `Please wait ${waitSec}s before requesting another code.` });
            }
          }
          if (recent.length >= 3) {
            return sendJson(429, { error: "Too many OTP requests. Wait 10 minutes and try again." });
          }

          const code = String(100000 + (crypto.randomBytes(4).readUInt32BE(0) % 900000));
          const salt = crypto.randomBytes(12).toString("hex");
          const codeHash = sha256(`${salt}:${code}`);
          const id = `otp_${crypto.randomBytes(8).toString("hex")}`;

          try {
            if (channel === "email") {
              const r = await fetch("https://api.resend.com/emails", {
                method: "POST",
                headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
                body: JSON.stringify({
                  from: env.OTP_EMAIL_FROM,
                  to: [dest],
                  subject: `${code} is your TripInside verification code`,
                  html: `<div style="font-family:Inter,system-ui,sans-serif;max-width:480px;margin:0 auto;padding:28px;color:#0F1D2B;border:1px solid #E2E8F0;border-radius:16px">
                    <p style="font-size:12px;font-weight:700;letter-spacing:0.08em;color:#0B6E99;margin:0 0 8px">TRIPINSIDE</p>
                    <h2 style="margin:0 0 12px;font-size:20px">Your verification code</h2>
                    <div style="font-size:34px;font-weight:800;letter-spacing:8px;padding:16px 20px;background:#F7F9FB;border-radius:12px;text-align:center;color:#0B6E99;margin:16px 0">${code}</div>
                    <p style="font-size:13px;color:#4B6075;margin:0">This code expires in <strong>5 minutes</strong> and can only be used once. If you didn't request this, you can safely ignore this email.</p>
                  </div>`,
                }),
              });
              if (!r.ok) {
                const errJson = (await r.json().catch(() => ({}))) as { message?: string; name?: string };
                const msg =
                  r.status === 403 && /testing emails|verify a domain/i.test(errJson.message || "")
                    ? "Resend sandbox sender (onboarding@resend.dev) can only deliver to your Resend account email. Verify a custom domain in Resend to email any address."
                    : errJson.message || `Resend rejected email delivery (HTTP ${r.status}).`;
                return sendJson(r.status === 401 ? 502 : 400, { error: msg });
              }
            } else {
              const auth = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString("base64");
              const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
                method: "POST",
                headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams({ From: env.TWILIO_FROM_NUMBER!, To: dest, Body: `Your TripInside login code is ${code}. Expires in 5 minutes.` }),
              });
              if (!r.ok) return sendJson(502, { error: "Twilio rejected SMS delivery." });
            }
          } catch {
            return sendJson(502, { error: "Network error sending verification code." });
          }

          // Persist challenge ONLY after provider accepts real delivery
          db.otpChallenges.unshift({
            id,
            channel,
            destination: dest,
            codeHash,
            codeSalt: salt,
            attempts: 0,
            expiresAt: new Date(nowMs + 5 * 60_000).toISOString(),
            used: false,
          });
          if (db.otpChallenges.length > 200) db.otpChallenges.length = 200;
          addAudit(db, null, `otp_request_${channel}`, `Sent OTP via ${channel}`);
          writeDevDb(db);

          return sendJson(200, { ok: true, challengeId: id, channel, expiresInSeconds: 300, delivery: channel });
        }

        if (url === "/api/auth/otp/verify" && method === "POST") {
          const body = await readBody();
          if (!body || body === "TOO_LARGE") return sendJson(400, { error: "Invalid JSON body." });
          const challengeId = String(body.challengeId || "");
          const code = String(body.code || "").replace(/\D/g, "");
          if (!challengeId || code.length !== 6) return sendJson(400, { error: "Enter the 6-digit code." });

          const db = readDevDb();
          const ch = (db.otpChallenges ?? []).find((c) => c.id === challengeId);
          if (!ch || ch.used) return sendJson(400, { error: "Code invalid or already used." });
          if (ch.expiresAt < new Date().toISOString()) return sendJson(400, { error: "Code expired." });
          if (ch.attempts >= 5) return sendJson(429, { error: "Too many wrong attempts." });

          const a = Buffer.from(sha256(`${ch.codeSalt}:${code}`), "utf8");
          const b = Buffer.from(ch.codeHash, "utf8");
          if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
            ch.attempts += 1;
            writeDevDb(db);
            return sendJson(401, { error: "Incorrect 6-digit code." });
          }

          ch.used = true;
          const targetEmail = ch.channel === "email" ? ch.destination : `${ch.destination.replace(/\D/g, "")}@phone.tripinside.local`;
          let user = db.users.find((u) => u.email === targetEmail);
          if (!user) {
            user = {
              id: `usr_${crypto.randomBytes(8).toString("hex")}`,
              email: targetEmail,
              name: ch.channel === "email" ? ch.destination.split("@")[0].slice(0, 40) : `Traveler ${ch.destination.slice(-4)}`,
              passwordHash: "",
              passwordSalt: "",
              homeCity: "Ahmedabad",
              currency: "INR",
              units: "km",
              lastLoginAt: new Date().toISOString(),
              createdAt: new Date().toISOString(),
            };
            db.users.push(user);
          }
          const token = crypto.randomBytes(32).toString("hex");
          db.sessions[sha256(token)] = {
            userId: user.id,
            expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
          };
          addAudit(db, user.id, `otp_login_${ch.channel}`, `Signed in via ${ch.channel} OTP`);
          writeDevDb(db);
          return sendJson(
            200,
            isMobileHeader(req.headers["x-client-platform"])
              ? { user: publicUser(user), sessionToken: token }
              : { user: publicUser(user) },
            `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}`
          );
        }

        if (url.startsWith("/api/auth/oauth/") && method === "GET") {
          const provider = url.split("/")[4]?.toLowerCase() || "";
          const redirectUri = `http://${req.headers.host || "127.0.0.1:5173"}/api/auth/oauth/${provider}/callback`;
          const state = crypto.randomBytes(16).toString("hex");
          if (provider === "google" && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
            const target = new URL("https://accounts.google.com/o/oauth2/v2/auth");
            target.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
            target.searchParams.set("redirect_uri", redirectUri);
            target.searchParams.set("response_type", "code");
            target.searchParams.set("scope", "openid email profile");
            target.searchParams.set("state", state);
            res.statusCode = 302;
            res.setHeader("Set-Cookie", `ti_oauth_state=${state}; Path=/api/auth/oauth; HttpOnly; SameSite=Lax; Max-Age=600`);
            res.setHeader("Location", target.toString());
            res.end();
            return;
          }
          if (provider === "meta" && env.META_APP_ID && env.META_APP_SECRET) {
            const target = new URL("https://www.facebook.com/v21.0/dialog/oauth");
            target.searchParams.set("client_id", env.META_APP_ID);
            target.searchParams.set("redirect_uri", redirectUri);
            target.searchParams.set("response_type", "code");
            target.searchParams.set("scope", "public_profile,email");
            target.searchParams.set("state", state);
            res.statusCode = 302;
            res.setHeader("Set-Cookie", `ti_oauth_state=${state}; Path=/api/auth/oauth; HttpOnly; SameSite=Lax; Max-Age=600`);
            res.setHeader("Location", target.toString());
            res.end();
            return;
          }
          if (provider === "apple" && env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY) {
            const target = new URL("https://appleid.apple.com/auth/authorize");
            target.searchParams.set("client_id", env.APPLE_CLIENT_ID);
            target.searchParams.set("redirect_uri", redirectUri);
            target.searchParams.set("response_type", "code");
            target.searchParams.set("response_mode", "form_post");
            target.searchParams.set("scope", "name email");
            target.searchParams.set("state", state);
            res.statusCode = 302;
            res.setHeader("Set-Cookie", `ti_oauth_state=${state}; Path=/api/auth/oauth; HttpOnly; SameSite=Lax; Max-Age=600`);
            res.setHeader("Location", target.toString());
            res.end();
            return;
          }
          return sendJson(503, { error: `${provider.toUpperCase()} OAuth secrets are not configured in .dev.vars yet.` });
        }

        if (url === "/api/auth/register" && method === "POST") {
          const body = await readBody();
          if (body === "TOO_LARGE") return sendJson(413, { error: "Request too large." });
          if (!body) return sendJson(400, { error: "Invalid JSON body." });
          const email = String(body.email || "").trim().toLowerCase();
          const password = String(body.password || "");
          const name = String(body.name || "").trim().slice(0, 80) || "Traveler";
          const homeCity = String(body.homeCity || "Ahmedabad").trim().slice(0, 60) || "Ahmedabad";
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return sendJson(400, { error: "Enter a valid email address." });
          const policyErr = checkPasswordPolicy(password);
          if (policyErr) return sendJson(400, { error: policyErr });

          const db = readDevDb();
          if (db.users.some((u) => u.email === email)) {
            return sendJson(409, { error: "An account with this email already exists." });
          }
          const { hash, salt } = hashPassword(password);
          const user: DevUser = {
            id: `usr_${crypto.randomBytes(8).toString("hex")}`,
            email,
            name,
            passwordHash: hash,
            passwordSalt: salt,
            homeCity,
            currency: "INR",
            units: "km",
            failedAttempts: 0,
            lockedUntil: null,
            lastLoginAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
          };
          db.users.push(user);
          const token = crypto.randomBytes(32).toString("hex");
          db.sessions[sha256(token)] = {
            userId: user.id,
            expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
          };
          addAudit(db, user.id, "register", "Account created");
          writeDevDb(db);
          return sendJson(
            201,
            isMobileHeader(req.headers["x-client-platform"])
              ? { user: publicUser(user), sessionToken: token }
              : { user: publicUser(user) },
            `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}`
          );
        }

        if (url === "/api/auth/login" && method === "POST") {
          const body = await readBody();
          if (body === "TOO_LARGE") return sendJson(413, { error: "Request too large." });
          if (!body) return sendJson(400, { error: "Invalid JSON body." });
          const email = String(body.email || "").trim().toLowerCase();
          const password = String(body.password || "");
          const db = readDevDb();
          const user = db.users.find((u) => u.email === email);
          if (!user) return sendJson(401, { error: "Invalid email or password." });

          if (user.lockedUntil && user.lockedUntil > new Date().toISOString()) {
            return sendJson(429, { error: "Account temporarily locked after repeated failed attempts. Try again in 15 minutes." });
          }

          const { hash } = hashPassword(password, user.passwordSalt);
          const a = Buffer.from(hash, "utf8");
          const b = Buffer.from(user.passwordHash, "utf8");
          if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
            user.failedAttempts = (user.failedAttempts ?? 0) + 1;
            if (user.failedAttempts >= 5) {
              user.lockedUntil = new Date(Date.now() + 15 * 60_000).toISOString();
              addAudit(db, user.id, "account_locked", "Locked 15m after 5 failed attempts");
            } else {
              addAudit(db, user.id, "failed_login", `Failed attempt ${user.failedAttempts}/5`);
            }
            writeDevDb(db);
            return sendJson(
              user.lockedUntil ? 429 : 401,
              { error: user.lockedUntil ? "Too many failed attempts. Account locked for 15 minutes." : "Invalid email or password." }
            );
          }

          user.failedAttempts = 0;
          user.lockedUntil = null;
          user.lastLoginAt = new Date().toISOString();
          const token = crypto.randomBytes(32).toString("hex");
          db.sessions[sha256(token)] = {
            userId: user.id,
            expiresAt: new Date(Date.now() + 30 * 86400_000).toISOString(),
          };
          addAudit(db, user.id, "login", "Signed in successfully");
          writeDevDb(db);
          return sendJson(
            200,
            isMobileHeader(req.headers["x-client-platform"])
              ? { user: publicUser(user), sessionToken: token }
              : { user: publicUser(user) },
            `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${30 * 86400}`
          );
        }

        if (url === "/api/auth/logout" && method === "POST") {
          const db = readDevDb();
          const token = getBearerToken(req.headers.authorization) ?? parseCookie(req.headers.cookie, SESSION_COOKIE);
          if (token) {
            const sess = db.sessions[sha256(token)];
            if (sess) addAudit(db, sess.userId, "logout", "Signed out");
            delete db.sessions[sha256(token)];
            writeDevDb(db);
          }
          return sendJson(200, { ok: true }, `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
        }

        if (url === "/api/auth/logout-all" && method === "POST") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          for (const [k, v] of Object.entries(db.sessions)) {
            if (v.userId === user.id) delete db.sessions[k];
          }
          addAudit(db, user.id, "logout_all", "Revoked all active sessions");
          writeDevDb(db);
          return sendJson(200, { ok: true }, `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
        }

        if (url === "/api/account/audit" && method === "GET") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          const events = (db.auditLogs ?? []).filter((e) => e.user_id === user.id).slice(0, 30);
          return sendJson(200, { events });
        }

        if (url === "/api/account/export" && method === "GET") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          addAudit(db, user.id, "data_export", "Exported account JSON archive");
          writeDevDb(db);
          return sendJson(200, {
            exportedAt: new Date().toISOString(),
            profile: publicUser(user),
            trips: db.tripsByUser[user.id] ?? [],
            vault: db.vaultByUser[user.id] ?? null,
            studentHub: db.studentHubByUser?.[user.id]?.payload ?? null,
            studentBatchShares: Object.values(db.studentShares ?? {}).filter((s) => s.userId === user.id),
            recentAuditLogs: (db.auditLogs ?? []).filter((e) => e.user_id === user.id).slice(0, 50),
          });
        }

        if (url === "/api/account/delete" && method === "DELETE") {
          const body = await readBody();
          if (!body || body === "TOO_LARGE") return sendJson(400, { error: "Account confirmation required." });
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          if (user.passwordHash && user.passwordSalt) {
            const { hash } = hashPassword(String(body.password || ""), user.passwordSalt);
            const a = Buffer.from(hash, "utf8");
            const b = Buffer.from(user.passwordHash, "utf8");
            if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
              return sendJson(403, { error: "Incorrect password." });
            }
          } else {
            const typed = String(body.confirmEmail || "").trim().toLowerCase();
            if (typed !== user.email.toLowerCase()) {
              return sendJson(403, { error: "Type your account email exactly to confirm deletion." });
            }
          }
          db.users = db.users.filter((u) => u.id !== user.id);
          for (const [k, v] of Object.entries(db.sessions)) {
            if (v.userId === user.id) delete db.sessions[k];
          }
          delete db.tripsByUser[user.id];
          delete db.vaultByUser[user.id];
          if (db.studentHubByUser) delete db.studentHubByUser[user.id];
          if (db.studentShares) {
            for (const [k, v] of Object.entries(db.studentShares)) {
              if (v.userId === user.id) delete db.studentShares[k];
            }
          }
          db.auditLogs = (db.auditLogs ?? []).filter((e) => e.user_id !== user.id);
          writeDevDb(db);
          return sendJson(200, { ok: true, deleted: true }, `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
        }

        if (url === "/api/sync/trips") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          if (method === "GET") {
            return sendJson(200, { trips: db.tripsByUser[user.id] ?? [], updatedAt: new Date().toISOString() });
          }
          if (method === "PUT") {
            const body = await readBody();
            if (body === "TOO_LARGE") return sendJson(413, { error: "Payload too large." });
            if (!body || !Array.isArray(body.trips)) return sendJson(400, { error: "Invalid trips payload." });
            db.tripsByUser[user.id] = body.trips;
            writeDevDb(db);
            return sendJson(200, { ok: true, count: body.trips.length, updatedAt: new Date().toISOString() });
          }
        }

        if (url === "/api/sync/vault") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          if (method === "GET") {
            return sendJson(200, { vault: db.vaultByUser[user.id] ?? null, updatedAt: new Date().toISOString() });
          }
          if (method === "PUT") {
            const body = await readBody();
            if (body === "TOO_LARGE") return sendJson(413, { error: "Payload too large." });
            if (!body) return sendJson(400, { error: "Invalid JSON body." });
            db.vaultByUser[user.id] = body.vault ?? {};
            writeDevDb(db);
            return sendJson(200, { ok: true, updatedAt: new Date().toISOString() });
          }
        }

        if (url === "/api/sync/student") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          db.studentHubByUser = db.studentHubByUser ?? {};
          if (method === "GET") {
            const entry = db.studentHubByUser[user.id];
            if (!entry) return sendJson(200, { studentHub: null, estimate: null, updatedAt: null });
            const parsed = sanitizeStudentHubPayload(entry.payload);
            return sendJson(200, {
              studentHub: parsed,
              estimate: computeStudentEstimate(parsed.calc),
              updatedAt: entry.updatedAt,
            });
          }
          if (method === "PUT") {
            const body = await readBody();
            if (body === "TOO_LARGE") return sendJson(413, { error: "Payload too large." });
            if (!body) return sendJson(400, { error: "Invalid JSON body." });
            const sanitized = sanitizeStudentHubPayload(body.studentHub ?? {});
            const now = new Date().toISOString();
            db.studentHubByUser[user.id] = { payload: sanitized, updatedAt: now };
            addAudit(db, user.id, "student_hub_sync", `Synced ${sanitized.journeys.length} journey(s) and ${sanitized.expenses.length} split expense(s)`);
            writeDevDb(db);
            return sendJson(200, { ok: true, updatedAt: now, estimate: computeStudentEstimate(sanitized.calc) });
          }
        }

        if (url === "/api/student/shares" && method === "GET") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          const shares = Object.values(db.studentShares ?? {})
            .filter((s) => s.userId === user.id && !s.revoked)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, 20)
            .map((s) => ({
              token: s.token,
              title: s.title,
              destination: s.destination,
              viewCount: s.viewCount,
              expiresAt: s.expiresAt,
              createdAt: s.createdAt,
            }));
          return sendJson(200, { shares });
        }

        if (url === "/api/student/shares" && method === "POST") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Sign in to publish a batch share link." });
          const body = await readBody();
          if (!body || body === "TOO_LARGE") return sendJson(400, { error: "Invalid JSON body." });
          const sanitized = sanitizeStudentHubPayload(body.studentHub ?? {});
          const title = String(body.title || "College Batch Trip").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 80) || "College Batch Trip";
          const destination = String(body.destination || "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60);
          const currency = ["INR", "USD", "EUR", "GBP"].includes(String(body.currency)) ? String(body.currency) : "INR";
          const days = typeof body.expiresInDays === "number" && body.expiresInDays > 0 ? Math.min(90, body.expiresInDays) : 30;
          const expiresAt = new Date(Date.now() + days * 86_400_000).toISOString();
          const token = crypto.randomBytes(10).toString("hex");
          const estimate = computeStudentEstimate(sanitized.calc);
          const settlement = computeServerSettlements(sanitized.members, sanitized.expenses);
          const createdAt = new Date().toISOString();
          db.studentShares = db.studentShares ?? {};
          db.studentShares[token] = {
            token,
            userId: user.id,
            title,
            destination,
            payload: {
              title,
              destination,
              currency,
              calc: sanitized.calc,
              estimate,
              settlement,
              members: sanitized.members,
              expenses: sanitized.expenses,
              checks: sanitized.checks,
            },
            viewCount: 0,
            revoked: false,
            expiresAt,
            createdAt,
          };
          addAudit(db, user.id, "student_share_created", `Published batch share "${title}"`);
          writeDevDb(db);
          return sendJson(201, { token, title, destination, expiresAt, estimate, settlement });
        }

        if (url === "/api/student/shares" && method === "DELETE") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          const fullUrl = new URL(req.url || url, "http://localhost");
          const token = fullUrl.searchParams.get("token")?.trim() || "";
          if (!/^[a-f0-9]{16,40}$/.test(token)) return sendJson(400, { error: "Invalid share token." });
          const target = db.studentShares?.[token];
          if (target && target.userId === user.id) {
            target.revoked = true;
            addAudit(db, user.id, "student_share_revoked", `Revoked batch share ${token.slice(0, 8)}`);
            writeDevDb(db);
          }
          return sendJson(200, { ok: true, revoked: token });
        }

        if (url.startsWith("/api/student/shares/") && method === "GET") {
          const token = url.slice("/api/student/shares/".length).trim();
          if (!/^[a-f0-9]{16,40}$/.test(token)) return sendJson(400, { error: "Invalid share link." });
          const db = readDevDb();
          const entry = db.studentShares?.[token];
          if (!entry || entry.revoked) return sendJson(404, { error: "Batch share link not found or revoked." });
          if (entry.expiresAt && Date.parse(entry.expiresAt) < Date.now()) {
            return sendJson(410, { error: "Batch share link has expired." });
          }
          entry.viewCount += 1;
          writeDevDb(db);
          return sendJson(200, {
            token: entry.token,
            title: entry.title,
            destination: entry.destination,
            viewCount: entry.viewCount,
            expiresAt: entry.expiresAt,
            createdAt: entry.createdAt,
            plan: entry.payload,
          });
        }

        if (url === "/api/shares" && method === "POST") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Sign in to create server share links." });
          const body = await readBody();
          if (!body || body === "TOO_LARGE" || !body.trip) return sendJson(400, { error: "Trip data is required." });
          const token = crypto.randomBytes(10).toString("hex");
          const days = typeof body.expiresInDays === "number" && body.expiresInDays > 0 ? body.expiresInDays : 0;
          const expiresAt = days ? new Date(Date.now() + days * 86400_000).toISOString() : null;
          db.shares[token] = {
            token,
            userId: user.id,
            trip: body.trip,
            mode: body.mode === "edit" ? "edit" : "view",
            expiresAt,
            revoked: false,
          };
          addAudit(db, user.id, "share_create", `Created ${db.shares[token].mode} share link`);
          writeDevDb(db);
          return sendJson(201, { token, mode: db.shares[token].mode, expiresAt });
        }

        if (url.startsWith("/api/shares/")) {
          const token = url.slice("/api/shares/".length);
          const db = readDevDb();
          if (method === "GET") {
            const row = db.shares[token];
            if (!row) return sendJson(404, { error: "Share link not found." });
            if (row.revoked || (row.expiresAt && row.expiresAt < new Date().toISOString())) {
              return sendJson(410, { error: "This share link has expired or been revoked." });
            }
            return sendJson(200, { token: row.token, mode: row.mode, trip: row.trip });
          }
          if (method === "DELETE") {
            const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
            if (!user) return sendJson(401, { error: "Authentication required." });
            if (db.shares[token] && db.shares[token].userId === user.id) {
              db.shares[token].revoked = true;
              addAudit(db, user.id, "share_revoke", "Revoked share link");
              writeDevDb(db);
            }
            return sendJson(200, { ok: true });
          }
        }

        if (method === "POST" && (url === "/api/payments/create-order" || url === "/api/payments/verify")) {
          const body = await readBody();
          if (!body || body === "TOO_LARGE") return sendJson(400, { error: "Invalid JSON body." });
          const keyId = env.RAZORPAY_KEY_ID || "";
          const keySecret = env.RAZORPAY_KEY_SECRET || "";
          if (!keyId || !keySecret) return sendJson(503, { error: "Razorpay secrets missing in .dev.vars." });

          if (url === "/api/payments/create-order") {
            const allowedCurrencies = new Set(["INR", "USD", "EUR", "GBP", "JPY"]);
            const amount = Math.round(Number(body.amount));
            const currency = String(body.currency || "INR").toUpperCase();
            if (!allowedCurrencies.has(currency)) return sendJson(400, { error: "Unsupported currency code." });
            if (!Number.isFinite(amount) || amount < 100 || amount > 500_000_000) {
              return sendJson(400, { error: "Amount out of valid range." });
            }
            try {
              const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
              const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
                method: "POST",
                headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
                body: JSON.stringify({
                  amount,
                  currency,
                  receipt: `ti_${Date.now()}`,
                  notes: { tripId: String(body.tripId || ""), planId: String(body.planId || "") },
                }),
              });
              const data = (await rzpRes.json()) as { id?: string; amount?: number; currency?: string; error?: { description?: string } };
              if (!rzpRes.ok || !data.id) {
                return sendJson(rzpRes.status || 502, { error: data.error?.description || "Razorpay order creation failed." });
              }
              return sendJson(200, { orderId: data.id, amount: data.amount, currency: data.currency, keyId });
            } catch (err) {
              return sendJson(502, { error: err instanceof Error ? err.message : "Network error reaching Razorpay." });
            }
          }

          const orderId = String(body.razorpay_order_id || "");
          const paymentId = String(body.razorpay_payment_id || "");
          const signature = String(body.razorpay_signature || "");
          if (!orderId || !paymentId || !signature) return sendJson(400, { error: "Missing payment verification fields." });
          const expected = crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
          const expBuf = Buffer.from(expected, "utf8");
          const sigBuf = Buffer.from(signature, "utf8");
          if (expBuf.length !== sigBuf.length || !crypto.timingSafeEqual(expBuf, sigBuf)) {
            return sendJson(400, { verified: false, error: "Invalid payment signature." });
          }
          return sendJson(200, { verified: true, orderId, paymentId });
        }

        // ---- Backend Infrastructure Mirror (RBAC, Flags, Sessions, Bookings, Notifications, Webhook) ----
        if (url === "/api/auth/sessions" && (method === "GET" || method === "DELETE")) {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          if (method === "DELETE") {
            const parsedUrl = new URL(req.url || "/api/auth/sessions", "http://localhost");
            const shortId = (parsedUrl.searchParams.get("id") || "").trim().toLowerCase();
            if (!/^[a-f0-9]{8}$/.test(shortId)) return sendJson(400, { error: "Invalid session id." });
            for (const [hash, v] of Object.entries(db.sessions)) {
              if (v.userId === user.id && hash.slice(0, 8) === shortId) delete db.sessions[hash];
            }
            addAudit(db, user.id, "session_revoke", `Revoked session ${shortId}`);
            writeDevDb(db);
            return sendJson(200, { ok: true, revokedId: shortId });
          }
          const curToken = getBearerToken(req.headers.authorization) ?? parseCookie(req.headers.cookie, SESSION_COOKIE);
          const curHash = curToken ? sha256(curToken) : "";
          const sessions = Object.entries(db.sessions)
            .filter(([, v]) => v.userId === user.id && v.expiresAt > new Date().toISOString())
            .map(([hash, v]) => ({ id: hash.slice(0, 8), current: hash === curHash, expiresAt: v.expiresAt }));
          return sendJson(200, { sessions });
        }

        if (url === "/api/feature-flags" && method === "GET") {
          return sendJson(200, {
            flags: { plan_b_engine: true, safety_radar: true, globe_3d: true, otp_login: true },
          });
        }

        if (url === "/api/admin/overview" && method === "GET") {
          const db = readDevDb();
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization) as (DevUser & { role?: string }) | null;
          if (!user) return sendJson(401, { error: "Authentication required." });
          if (user.role !== "admin") return sendJson(403, { error: "Admin role required." });
          return sendJson(200, {
            ok: true,
            counts: {
              users: db.users.length,
              trips: Object.values(db.tripsByUser).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0),
              auditEvents: (db.auditLogs ?? []).length,
            },
          });
        }

        if (url === "/api/bookings") {
          const db = readDevDb() as DevDb & { bookings?: Array<Record<string, unknown>> };
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          db.bookings = db.bookings ?? [];
          if (method === "GET") {
            return sendJson(200, { bookings: db.bookings.filter((b) => b.userId === user.id) });
          }
          if (method === "POST") {
            const body = await readBody();
            if (!body || body === "TOO_LARGE") return sendJson(400, { error: "Invalid JSON." });
            const idem = body.idempotencyKey ? String(body.idempotencyKey) : null;
            if (idem) {
              const dup = db.bookings.find((b) => b.userId === user.id && b.idempotencyKey === idem);
              if (dup) return sendJson(200, { ok: true, duplicate: true, booking: dup });
            }
            const booking = {
              id: `bkg_${crypto.randomBytes(6).toString("hex")}`,
              userId: user.id,
              reference_code: `TI-${new Date().getFullYear()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
              idempotencyKey: idem,
              amountMinor: Math.round(Number(body.amountMinor || 0)),
              currency: String(body.currency || "INR").toUpperCase(),
              status: "PENDING",
              createdAt: new Date().toISOString(),
            };
            db.bookings.unshift(booking);
            writeDevDb(db);
            return sendJson(201, { ok: true, duplicate: false, booking });
          }
        }

        if (url === "/api/notifications") {
          const db = readDevDb() as DevDb & { notifications?: Array<Record<string, unknown>> };
          const user = getAuthedUser(req.headers.cookie, db, req.headers.authorization);
          if (!user) return sendJson(401, { error: "Authentication required." });
          db.notifications = db.notifications ?? [];
          if (method === "GET") {
            return sendJson(200, { notifications: db.notifications.filter((n) => n.userId === user.id) });
          }
          if (method === "POST") {
            const body = await readBody();
            if (!body || body === "TOO_LARGE") return sendJson(400, { error: "Invalid JSON." });
            if (body.action === "mark_all_read") {
              db.notifications.forEach((n) => { if (n.userId === user.id) n.is_read = 1; });
              writeDevDb(db);
              return sendJson(200, { ok: true });
            }
            const notif = {
              id: `ntf_${crypto.randomBytes(6).toString("hex")}`,
              userId: user.id,
              category: String(body.category || "info"),
              title: String(body.title || "Notice").slice(0, 100),
              body: String(body.body || "").slice(0, 280),
              is_read: 0,
              createdAt: new Date().toISOString(),
            };
            db.notifications.unshift(notif);
            writeDevDb(db);
            return sendJson(201, { ok: true, id: notif.id });
          }
        }

        if (url === "/api/ai/providers" && method === "GET") {
          const allModels = [
            { id: "openai/gpt-oss-120b", provider: "groq", label: "GPT-OSS 120B", shortLabel: "GPT-OSS 120B", vendor: "Groq", speed: "Fast", tier: "Fast free tier", description: "Flagship open-weights reasoning at Groq speed", configured: Boolean(env.GROQ_API_KEY) },
            { id: "llama-3.3-70b-versatile", provider: "groq", label: "Llama 3.3 70B", shortLabel: "Llama 3.3", vendor: "Groq", speed: "Fast", tier: "Fast free tier", description: "Versatile multi-day itineraries & comparisons", configured: Boolean(env.GROQ_API_KEY) },
            { id: "llama-3.1-8b-instant", provider: "groq", label: "Llama 3.1 8B", shortLabel: "Llama 8B", vendor: "Groq", speed: "Instant", tier: "Ultra-fast free tier", description: "Near-instant travel Q&A & quick tips", configured: Boolean(env.GROQ_API_KEY) },
            { id: "gemini-3.5-flash-lite", provider: "gemini", label: "Gemini 3.5 Flash-Lite", shortLabel: "Gemini 3.5", vendor: "Google", speed: "Fast", tier: "Free tier available", description: "Light, sharp travel concierge with wide context", configured: Boolean(env.GEMINI_API_KEY) },
            { id: "gemini-2.5-flash", provider: "gemini", label: "Gemini 2.5 Flash", shortLabel: "Gemini 2.5", vendor: "Google", speed: "Balanced", tier: "Free tier available", description: "Balanced reasoning for complex multi-city trips", configured: Boolean(env.GEMINI_API_KEY) },
            { id: "gpt-4o-mini", provider: "openai", label: "GPT-4o Mini", shortLabel: "GPT-4o Mini", vendor: "OpenAI", speed: "Fast", tier: "Paid API", description: "Reliable formatting & crisp daily schedules", configured: Boolean(env.OPENAI_API_KEY) },
            { id: "gpt-4.1-mini", provider: "openai", label: "GPT-4.1 Mini", shortLabel: "GPT-4.1 Mini", vendor: "OpenAI", speed: "Balanced", tier: "Paid API", description: "High-precision budget audits & logistics", configured: Boolean(env.OPENAI_API_KEY) },
          ];
          const providers = [
            { id: "groq", label: "GPT-OSS 120B", vendor: "Groq", configured: Boolean(env.GROQ_API_KEY), tier: "Fast free tier", models: allModels.filter((m) => m.provider === "groq") },
            { id: "gemini", label: "Gemini 3.5 Flash-Lite", vendor: "Google", configured: Boolean(env.GEMINI_API_KEY), tier: "Free tier available", models: allModels.filter((m) => m.provider === "gemini") },
            { id: "openai", label: "GPT-4o Mini", vendor: "OpenAI", configured: Boolean(env.OPENAI_API_KEY), tier: "Paid API", models: allModels.filter((m) => m.provider === "openai") },
          ];
          return sendJson(200, {
            providers,
            models: allModels,
            anyLive: providers.some((p) => p.configured),
            defaultModel: providers.find((p) => p.configured)?.id ?? "local",
          });
        }

        if (url === "/api/ai/chat" && method === "POST") {
          const body = await readBody();
          if (!body || body === "TOO_LARGE") return sendJson(400, { error: "Invalid JSON body." });
          const rawMsgs = Array.isArray(body.messages) ? body.messages : [];
          const messages = rawMsgs
            .slice(-12)
            .map((m) => {
              const obj = m as { role?: string; content?: string };
              return {
                role: obj.role === "assistant" ? "assistant" : "user",
                content: String(obj.content || "").trim().slice(0, 1500),
              };
            })
            .filter((m) => m.content.length > 0);
          if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
            return sendJson(400, { error: "Send a user message to chat." });
          }

          const modelCatalog: Record<string, { provider: string; label: string }> = {
            "openai/gpt-oss-120b": { provider: "groq", label: "Groq GPT-OSS 120B" },
            "llama-3.3-70b-versatile": { provider: "groq", label: "Groq Llama 3.3 70B" },
            "llama-3.1-8b-instant": { provider: "groq", label: "Groq Llama 3.1 8B" },
            "gemini-3.5-flash-lite": { provider: "gemini", label: "Google Gemini 3.5 Flash-Lite" },
            "gemini-2.5-flash": { provider: "gemini", label: "Google Gemini 2.5 Flash" },
            "gpt-4o-mini": { provider: "openai", label: "OpenAI GPT-4o Mini" },
            "gpt-4.1-mini": { provider: "openai", label: "OpenAI GPT-4.1 Mini" },
          };
          const defaultModelByProv: Record<string, string> = {
            groq: "openai/gpt-oss-120b",
            gemini: "gemini-3.5-flash-lite",
            openai: "gpt-4o-mini",
          };

          const available: string[] = [];
          if (env.GROQ_API_KEY) available.push("groq");
          if (env.GEMINI_API_KEY) available.push("gemini");
          if (env.OPENAI_API_KEY) available.push("openai");

          if (available.length === 0) {
            return sendJson(503, { error: "No live LLM API key configured in .dev.vars yet.", fallbackToLocal: true });
          }

          const reqModelId = String(body.modelId || "").trim();
          const reqModelMeta = reqModelId ? modelCatalog[reqModelId] : undefined;
          const reqProv = String(body.provider || reqModelMeta?.provider || "auto").toLowerCase();
          const isSpecific = reqProv !== "auto" && available.includes(reqProv);
          const strict = Boolean(body.strictProvider && isSpecific);
          const order = strict
            ? [reqProv]
            : isSpecific
              ? [reqProv, ...available.filter((p) => p !== reqProv)]
              : available;

          const ctx = (body.context || {}) as { currency?: string; homeCity?: string; activeTripsSummary?: string; currentPlaceCount?: number };
          const lastUserMsg = messages[messages.length - 1].content;
          const prevUserMsg = [...messages.slice(0, -1)].reverse().find((m) => m.role === "user")?.content;
          const rag = retrieveTripContext(lastUserMsg, 5, 950, prevUserMsg);
          const canCacheReply = messages.length === 1 && !ctx.activeTripsSummary;
          const cacheSig = canCacheReply
            ? `${ctx.currency || "INR"}|${ctx.homeCity || "India"}|${rag.hits.map((h) => h.id).join(",")}|${lastUserMsg.toLowerCase().trim()}`
            : "";
          const system = [
            "You are TripInside AI, a sharp, warm, practical travel concierge and itinerary architect inside TripInside.",
            `User context: home city = ${ctx.homeCity || "India"}, currency = ${ctx.currency || "INR"}, catalog = ${ctx.currentPlaceCount || 110} curated destinations worldwide.`,
            ctx.activeTripsSummary ? `User's active trips:\n${ctx.activeTripsSummary}` : "No active trips yet.",
            rag.contextBlock ? `Retrieved TripInside knowledge (use these verified figures when relevant):\n${rag.contextBlock}` : "",
            "Give specific, realistic travel guidance in concise markdown (Day 1/Day 2 for itineraries, bold headings, tight bullets). Never fabricate live booking confirmations or pretend a payment succeeded.",
          ].filter(Boolean).join("\n");

          const errors: string[] = [];
          for (const pid of order) {
            const activeModelId =
              reqModelMeta && reqModelMeta.provider === pid ? reqModelId : defaultModelByProv[pid];
            const activeLabel = modelCatalog[activeModelId]?.label || pid;
            const cacheKey = canCacheReply ? `${pid}|${activeModelId}|${cacheSig}` : "";
            if (cacheKey) {
              const hit = AI_REPLY_CACHE.get(cacheKey);
              if (hit && hit.expiresAt > Date.now()) {
                return sendJson(200, { ok: true, provider: hit.provider, modelId: hit.modelId, model: hit.model, reply: hit.reply, latencyMs: 0, cached: true, failoverUsed: pid !== order[0], rag: { hits: rag.hits, retrievalMs: rag.retrievalMs, cacheHit: rag.cacheHit, indexedDocs: rag.indexedDocs } });
              }
              if (hit) AI_REPLY_CACHE.delete(cacheKey);
            }
            const t0 = Date.now();
            try {
              if (pid === "gemini") {
                const r = await fetch(
                  `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(activeModelId)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY!)}`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      system_instruction: { parts: [{ text: system }] },
                      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
                      generationConfig: { temperature: 0.65, maxOutputTokens: 900 },
                    }),
                  }
                );
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                const d = (await r.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
                const reply = d.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
                if (!reply) throw new Error("empty");
                if (cacheKey) {
                  if (AI_REPLY_CACHE.size >= AI_CACHE_MAX) {
                    const oldest = AI_REPLY_CACHE.keys().next().value;
                    if (oldest !== undefined) AI_REPLY_CACHE.delete(oldest);
                  }
                  AI_REPLY_CACHE.set(cacheKey, { expiresAt: Date.now() + AI_CACHE_TTL_MS, provider: pid, modelId: activeModelId, model: activeLabel, reply });
                }
                return sendJson(200, { ok: true, provider: pid, modelId: activeModelId, model: activeLabel, reply, latencyMs: Date.now() - t0, cached: false, failoverUsed: pid !== order[0], rag: { hits: rag.hits, retrievalMs: rag.retrievalMs, cacheHit: rag.cacheHit, indexedDocs: rag.indexedDocs } });
              }

              const cfg =
                pid === "groq"
                  ? { url: "https://api.groq.com/openai/v1/chat/completions", key: env.GROQ_API_KEY!, model: activeModelId, label: activeLabel }
                  : { url: "https://api.openai.com/v1/chat/completions", key: env.OPENAI_API_KEY!, model: activeModelId, label: activeLabel };

              const r = await fetch(cfg.url, {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${cfg.key}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  model: cfg.model,
                  temperature: 0.65,
                  max_tokens: 1400,
                  messages: [{ role: "system", content: system }, ...messages],
                }),
              });
              if (!r.ok) throw new Error(`HTTP ${r.status}`);
              const d = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
              const reply = d.choices?.[0]?.message?.content?.trim();
              if (!reply) throw new Error("empty");
              if (cacheKey) {
                if (AI_REPLY_CACHE.size >= AI_CACHE_MAX) {
                  const oldest = AI_REPLY_CACHE.keys().next().value;
                  if (oldest !== undefined) AI_REPLY_CACHE.delete(oldest);
                }
                AI_REPLY_CACHE.set(cacheKey, { expiresAt: Date.now() + AI_CACHE_TTL_MS, provider: pid, modelId: activeModelId, model: cfg.label, reply });
              }
              return sendJson(200, { ok: true, provider: pid, modelId: activeModelId, model: cfg.label, reply, latencyMs: Date.now() - t0, cached: false, failoverUsed: pid !== order[0], rag: { hits: rag.hits, retrievalMs: rag.retrievalMs, cacheHit: rag.cacheHit, indexedDocs: rag.indexedDocs } });
            } catch (e) {
              errors.push(`${pid}/${activeModelId}: ${e instanceof Error ? e.message : "err"}`);
            }
          }
          return sendJson(502, {
            error: strict ? `Selected model (${reqProv}) is temporarily unavailable.` : "All configured AI providers failed.",
            detail: errors.join(" | "),
            fallbackToLocal: true,
          });
        }

        if (url === "/api/payments/webhook" && method === "POST") {
          const secret = env.RAZORPAY_WEBHOOK_SECRET || "";
          if (!secret) return sendJson(503, { error: "RAZORPAY_WEBHOOK_SECRET not configured." });
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(typeof c === "string" ? Buffer.from(c) : c);
          const rawBody = Buffer.concat(chunks).toString("utf8");
          const sig = String(req.headers["x-razorpay-signature"] || "");
          const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
          const a = Buffer.from(expected, "utf8");
          const b = Buffer.from(sig, "utf8");
          if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
            return sendJson(400, { error: "Invalid webhook signature." });
          }
          return sendJson(200, { ok: true, verified: true });
        }

        return sendJson(404, { error: "API route not found." });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), tripinsideDevApi()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: "localhost",
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/src/components/liquid-glass/") || id.includes("\\src\\components\\liquid-glass\\")) {
            return "vendor-glass";
          }
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("maplibre-gl")) return "vendor-maplibre";
          if (id.includes("leaflet")) return "vendor-leaflet";
          if (id.includes("firebase") || id.includes("@firebase")) return "vendor-firebase";
          if (id.includes("recharts") || id.includes("d3-")) return "vendor-charts";
          if (id.includes("gsap") || id.includes("lenis") || id.includes("ogl")) return "vendor-motion";
          if (id.includes("sonner")) return "vendor-ui";
          if (id.includes("lucide-react")) return "vendor-icons";
          if (id.includes("react-dom") || id.includes("/react/")) return "vendor-react";
          return undefined;
        },
      },
    },
  },
});
