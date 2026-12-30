// Shared Web Crypto auth & session utilities for Cloudflare Pages Functions (Workers runtime)

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
}

export interface D1Database {
  prepare(query: string): D1Statement;
}

export interface PagesEnv {
  DB?: D1Database;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  META_APP_ID?: string;
  META_APP_SECRET?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;
  MICROSOFT_CLIENT_ID?: string;
  MICROSOFT_CLIENT_SECRET?: string;
  RESEND_API_KEY?: string;
  OTP_EMAIL_FROM?: string;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_FROM_NUMBER?: string;
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  OPENAI_API_KEY?: string;
}

export const OAUTH_STATE_COOKIE = "ti_oauth_state";

export function makeOAuthStateCookie(state: string, request: Request, clear = false): string {
  const isHttps = request.url.startsWith("https://");
  const parts = [
    `${OAUTH_STATE_COOKIE}=${clear ? "" : encodeURIComponent(state)}`,
    "Path=/api/auth/oauth",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${clear ? 0 : 600}`,
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

export async function getOAuthAvailability(env: PagesEnv) {
  return {
    google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    meta: Boolean(env.META_APP_ID && env.META_APP_SECRET),
    apple: Boolean(env.APPLE_CLIENT_ID && env.APPLE_TEAM_ID && env.APPLE_KEY_ID && env.APPLE_PRIVATE_KEY),
    microsoft: Boolean(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET),
    emailOtp: Boolean(env.RESEND_API_KEY && env.OTP_EMAIL_FROM),
    smsOtp: Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM_NUMBER),
  };
}

export function randomOtp6(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(100000 + (buf[0] % 900000));
}

export function normalizePhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-()]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(cleaned)) return cleaned;
  // Friendly 10-digit Indian mobile shortcut
  if (/^[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned}`;
  return null;
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  password_salt: string;
  home_city: string;
  currency: string;
  units: string;
  created_at: string;
}

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  homeCity: string;
  currency: string;
  units: string;
  createdAt: string;
}

export const SESSION_COOKIE = "ti_session";
const SESSION_DAYS = 30;
const PBKDF2_ITERS = 100_000;

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function randomTokenHex(bytes = 24): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return toHex(digest);
}

export async function hashPassword(password: string, saltHex?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBytes as BufferSource, iterations: PBKDF2_ITERS, hash: "SHA-256" },
    key,
    256
  );
  return { hash: toHex(bits), salt: toHex(saltBytes) };
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    homeCity: row.home_city,
    currency: row.currency,
    units: row.units,
    createdAt: row.created_at,
  };
}

export function getCookie(request: Request, name: string): string | null {
  const raw = request.headers.get("Cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export function getBearerToken(request: Request): string | null {
  const auth = request.headers.get("Authorization");
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
}

export function getSessionToken(request: Request): string | null {
  return getBearerToken(request) ?? getCookie(request, SESSION_COOKIE);
}

export function isMobileClient(request: Request): boolean {
  return request.headers.get("X-Client-Platform")?.toLowerCase() === "mobile";
}

export function makeSessionCookie(token: string, request: Request, clear = false): string {
  const isHttps = request.url.startsWith("https://");
  const maxAge = clear ? 0 : SESSION_DAYS * 86400;
  const parts = [
    `${SESSION_COOKIE}=${clear ? "" : encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (isHttps) parts.push("Secure");
  return parts.join("; ");
}

export async function createSession(db: D1Database, userId: string): Promise<string> {
  const token = randomTokenHex(32);
  const tokenHash = await sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
  await db
    .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(tokenHash, userId, expiresAt)
    .run();
  return token;
}

export async function getSessionUser(request: Request, db: D1Database): Promise<UserRow | null> {
  const token = getSessionToken(request);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    )
    .bind(tokenHash, new Date().toISOString())
    .first<UserRow>();
  return row ?? null;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

const COMMON_WEAK = new Set([
  "password",
  "password1",
  "password123",
  "12345678",
  "123456789",
  "qwerty123",
  "admin123",
  "welcome123",
  "tripinside",
]);

export function checkPasswordPolicy(password: string): string | null {
  if (password.length < 8 || password.length > 128) return "Password must be 8–128 characters.";
  if (COMMON_WEAK.has(password.toLowerCase())) return "Choose a less common password.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return "Password must include uppercase, lowercase, and a number.";
  }
  return null;
}

/**
 * Verifies same-origin for cookie-authenticated state-changing requests (CSRF defense).
 */
export function verifyCsrfOrigin(request: Request): boolean {
  // Bearer-authenticated native mobile requests are not vulnerable to browser cookie CSRF
  if (getBearerToken(request)) return true;
  const origin = request.headers.get("Origin");
  if (!origin) return true; // non-browser CLI/same-origin requests omit Origin
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function logAuditEvent(
  db: D1Database,
  userId: string | null,
  event: string,
  detail: string,
  request?: Request
): Promise<void> {
  try {
    const rawIp = request?.headers.get("CF-Connecting-IP") || "";
    const ipHint = rawIp ? `${rawIp.split(".").slice(0, 2).join(".")}.*.*` : "";
    await db
      .prepare(
        "INSERT INTO audit_logs (id, user_id, event, detail, ip_hint, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .bind(
        `aud_${randomTokenHex(8)}`,
        userId,
        event.slice(0, 48),
        detail.slice(0, 180),
        ipHint,
        new Date().toISOString()
      )
      .run();
  } catch {
    // never block auth flow on audit failure
  }
}

export async function checkRateLimit(
  db: D1Database,
  bucket: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  const now = Date.now();
  const row = await db
    .prepare("SELECT count, reset_at FROM rate_limits WHERE bucket = ?")
    .bind(bucket)
    .first<{ count: number; reset_at: number }>();
  if (!row || row.reset_at <= now) {
    await db
      .prepare("INSERT OR REPLACE INTO rate_limits (bucket, count, reset_at) VALUES (?, 1, ?)")
      .bind(bucket, now + windowMs)
      .run();
    return true;
  }
  if (row.count >= limit) return false;
  await db.prepare("UPDATE rate_limits SET count = count + 1 WHERE bucket = ?").bind(bucket).run();
  return true;
}
