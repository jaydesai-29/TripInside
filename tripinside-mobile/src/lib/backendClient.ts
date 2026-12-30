import {
  getApiBase,
  getSessionToken,
  saveStoredUser,
  setSessionToken,
  type StoredUser,
} from "./apiConfig";
import type { Trip } from "../types";

export interface HealthResult {
  ok: boolean;
  latencyMs: number;
  runtime?: string;
  database?: string;
  paymentsConfigured?: boolean;
  error?: string;
}

export type AiProviderId = "auto" | "groq" | "gemini" | "openai" | "local";

export interface AiModelOption {
  id: string;
  provider: "groq" | "gemini" | "openai";
  label: string;
  shortLabel: string;
  vendor: string;
  speed: "Instant" | "Fast" | "Balanced";
  tier: string;
  description: string;
  configured: boolean;
}

export interface AiProviderStatus {
  id: "groq" | "gemini" | "openai";
  label: string;
  vendor: string;
  configured: boolean;
  tier: string;
  models?: AiModelOption[];
}

export interface LiveAiRagInfo {
  hits: Array<{ id: string; title: string; kind: string; score: number }>;
  retrievalMs: number;
  cacheHit: boolean;
  indexedDocs: number;
}

export interface LiveAiReply {
  ok: boolean;
  provider?: string;
  modelId?: string;
  model?: string;
  reply?: string;
  latencyMs?: number;
  cached?: boolean;
  failoverUsed?: boolean;
  fallbackToLocal?: boolean;
  rag?: LiveAiRagInfo;
  error?: string;
}

export interface AuditEvent {
  id: string;
  event: string;
  detail: string;
  ip_hint?: string;
  created_at: string;
}

export interface ActiveSession {
  id: string;
  current: boolean;
  createdAt?: string;
  expiresAt: string;
}

export interface BookingSummary {
  id: string;
  reference_code: string;
  amountMinor: number;
  currency: string;
  status: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  category: string;
  title: string;
  body: string;
  is_read: number;
  createdAt: string;
}

export interface AuthResponse {
  user?: StoredUser;
  sessionToken?: string;
  error?: string;
}

export interface AuthProvidersStatus {
  google: boolean;
  meta: boolean;
  apple: boolean;
  microsoft: boolean;
  emailOtp: boolean;
  smsOtp: boolean;
}

async function reqJson<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 9000
): Promise<{ status: number; data: T | null; latencyMs: number; error?: string }> {
  const url = `${getApiBase()}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const t0 = Date.now();
  const token = getSessionToken();

  try {
    const res = await fetch(url, {
      ...options,
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-store",
        "X-Client-Platform": "mobile",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers ?? {}),
      },
      signal: controller.signal,
    });
    const latencyMs = Date.now() - t0;
    const data = (await res.json().catch(() => null)) as T | null;

    // Auto-clear revoked/expired Bearer session on 401 from authenticated endpoints
    if (res.status === 401 && token && !path.startsWith("/api/auth/login") && !path.startsWith("/api/auth/register")) {
      await setSessionToken(null);
      await saveStoredUser(null);
    }

    if (!res.ok) {
      const errMsg = (data as { error?: string } | null)?.error || `HTTP ${res.status}`;
      return { status: res.status, data, latencyMs, error: errMsg };
    }
    return { status: res.status, data, latencyMs };
  } catch (e) {
    const isAbort = e instanceof Error && e.name === "AbortError";
    return {
      status: 0,
      data: null,
      latencyMs: Date.now() - t0,
      error: isAbort ? "Request timed out" : "Server unreachable (offline mode)",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkBackendHealth(): Promise<HealthResult> {
  const r = await reqJson<{ ok?: boolean; runtime?: string; database?: string; paymentsConfigured?: boolean }>(
    "/api/health",
    { method: "GET" },
    6000
  );
  if (!r.data || !r.data.ok) {
    return { ok: false, latencyMs: r.latencyMs, error: r.error || "Health check failed" };
  }
  return {
    ok: true,
    latencyMs: r.latencyMs,
    runtime: r.data.runtime,
    database: r.data.database,
    paymentsConfigured: r.data.paymentsConfigured,
  };
}

export async function fetchFeatureFlags(): Promise<Record<string, boolean>> {
  const r = await reqJson<{ flags?: Record<string, boolean> }>("/api/feature-flags", { method: "GET" }, 6000);
  return r.data?.flags ?? {};
}

export async function fetchAiProviders(): Promise<{
  anyLive: boolean;
  defaultModel: string;
  providers: AiProviderStatus[];
  models: AiModelOption[];
  offline?: boolean;
}> {
  const r = await reqJson<{
    anyLive?: boolean;
    defaultModel?: string;
    providers?: AiProviderStatus[];
    models?: AiModelOption[];
  }>("/api/ai/providers", { method: "GET" }, 6000);
  if (!r.data || !Array.isArray(r.data.providers)) {
    return { anyLive: false, defaultModel: "local", providers: [], models: [], offline: r.status === 0 };
  }
  const flatModels = Array.isArray(r.data.models)
    ? r.data.models
    : r.data.providers.flatMap((p) =>
        Array.isArray(p.models)
          ? p.models
          : [
              {
                id: `${p.id}-default`,
                provider: p.id,
                label: p.label,
                shortLabel: p.label,
                vendor: p.vendor,
                speed: "Fast" as const,
                tier: p.tier,
                description: `${p.vendor} live model`,
                configured: p.configured,
              },
            ]
      );
  return {
    anyLive: Boolean(r.data.anyLive),
    defaultModel: r.data.defaultModel || "local",
    providers: r.data.providers,
    models: flatModels,
    offline: false,
  };
}

export async function sendLiveAiChat(
  messages: Array<{ role: "user" | "assistant"; content: string }>,
  context: { currency: string; activeTripsSummary: string },
  options: { provider?: AiProviderId; modelId?: string; strictProvider?: boolean } = {}
): Promise<LiveAiReply> {
  const t0 = Date.now();
  const r = await reqJson<LiveAiReply>(
    "/api/ai/chat",
    {
      method: "POST",
      body: JSON.stringify({
        provider: options.provider ?? "auto",
        ...(options.modelId ? { modelId: options.modelId } : {}),
        ...(options.strictProvider ? { strictProvider: true } : {}),
        messages: messages.slice(-10),
        context: {
          homeCity: "India",
          currency: context.currency,
          currentPlaceCount: 110,
          activeTripsSummary: context.activeTripsSummary,
        },
      }),
    },
    22_000
  );
  if (!r.data || !r.data.ok || !r.data.reply) {
    return {
      ok: false,
      fallbackToLocal: true,
      latencyMs: Date.now() - t0,
      error: r.error || "Live AI unavailable",
    };
  }
  return {
    ...r.data,
    latencyMs: r.data.latencyMs ?? r.latencyMs,
  };
}

/** Verifies stored Bearer token against server on app launch (detects revocation/expiry). */
export async function verifySession(): Promise<{ user: StoredUser | null; offline?: boolean }> {
  if (!getSessionToken()) return { user: null };
  const r = await reqJson<{ user?: StoredUser | null }>("/api/auth/me", { method: "GET" }, 6000);
  if (r.status === 0) return { user: null, offline: true };
  if (r.data?.user) {
    await saveStoredUser(r.data.user);
    return { user: r.data.user };
  }
  await setSessionToken(null);
  await saveStoredUser(null);
  return { user: null };
}

export async function authLogin(email: string, password: string): Promise<AuthResponse> {
  const r = await reqJson<{ user?: StoredUser; sessionToken?: string }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  if (r.data?.user) {
    if (r.data.sessionToken) await setSessionToken(r.data.sessionToken);
    await saveStoredUser(r.data.user);
    return { user: r.data.user, sessionToken: r.data.sessionToken };
  }
  return { error: r.error || "Sign in failed" };
}

export async function fetchAuthProviders(): Promise<AuthProvidersStatus> {
  const r = await reqJson<{ providers?: Partial<AuthProvidersStatus> }>("/api/auth/providers", { method: "GET" }, 6000);
  const p = r.data?.providers ?? {};
  return {
    google: Boolean(p.google),
    meta: Boolean(p.meta),
    apple: Boolean(p.apple),
    microsoft: Boolean(p.microsoft),
    emailOtp: Boolean(p.emailOtp),
    smsOtp: Boolean(p.smsOtp),
  };
}

export async function authRegister(
  name: string,
  email: string,
  password: string,
  homeCity = "Ahmedabad"
): Promise<AuthResponse> {
  const r = await reqJson<{ user?: StoredUser; sessionToken?: string }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password, homeCity }),
  });
  if (r.data?.user) {
    if (r.data.sessionToken) await setSessionToken(r.data.sessionToken);
    await saveStoredUser(r.data.user);
    return { user: r.data.user, sessionToken: r.data.sessionToken };
  }
  return { error: r.error || "Registration failed" };
}

export async function authLogout(): Promise<void> {
  await reqJson("/api/auth/logout", { method: "POST" });
  await setSessionToken(null);
  await saveStoredUser(null);
}

export async function authLogoutAll(): Promise<{ ok: boolean; error?: string }> {
  const r = await reqJson<{ ok?: boolean }>("/api/auth/logout-all", { method: "POST" });
  if (r.data?.ok) {
    await setSessionToken(null);
    await saveStoredUser(null);
    return { ok: true };
  }
  return { ok: false, error: r.error || "Could not revoke all sessions" };
}

export async function fetchActiveSessions(): Promise<{ sessions: ActiveSession[]; error?: string }> {
  const r = await reqJson<{ sessions?: ActiveSession[] }>("/api/auth/sessions", { method: "GET" });
  return Array.isArray(r.data?.sessions) ? { sessions: r.data!.sessions } : { sessions: [], error: r.error };
}

export async function revokeSession(shortId: string): Promise<{ ok: boolean; error?: string }> {
  const r = await reqJson<{ ok?: boolean }>(`/api/auth/sessions?id=${encodeURIComponent(shortId)}`, {
    method: "DELETE",
  });
  return r.data?.ok ? { ok: true } : { ok: false, error: r.error || "Could not revoke session" };
}

export async function revokeShareLink(token: string): Promise<{ ok: boolean; error?: string }> {
  const r = await reqJson<{ ok?: boolean }>(`/api/shares/${encodeURIComponent(token)}`, {
    method: "DELETE",
  });
  return r.data?.ok ? { ok: true } : { ok: false, error: r.error || "Could not revoke share link" };
}

export async function fetchBookings(): Promise<{ bookings: BookingSummary[]; error?: string }> {
  const r = await reqJson<{ bookings?: BookingSummary[] }>("/api/bookings", { method: "GET" });
  return Array.isArray(r.data?.bookings) ? { bookings: r.data!.bookings } : { bookings: [], error: r.error };
}

export async function fetchNotifications(): Promise<{ notifications: NotificationItem[]; error?: string }> {
  const r = await reqJson<{ notifications?: NotificationItem[] }>("/api/notifications", { method: "GET" });
  return Array.isArray(r.data?.notifications)
    ? { notifications: r.data!.notifications }
    : { notifications: [], error: r.error };
}

export async function markAllNotificationsRead(): Promise<boolean> {
  const r = await reqJson<{ ok?: boolean }>("/api/notifications", {
    method: "POST",
    body: JSON.stringify({ action: "mark_all_read" }),
  });
  return Boolean(r.data?.ok);
}

export async function requestOtp(
  channel: "email" | "sms",
  destination: string
): Promise<{ challengeId?: string; error?: string }> {
  const r = await reqJson<{ challengeId?: string }>("/api/auth/otp/request", {
    method: "POST",
    body: JSON.stringify({ channel, destination }),
  });
  return r.data?.challengeId ? { challengeId: r.data.challengeId } : { error: r.error || "OTP request failed" };
}

export async function requestEmailOtp(email: string): Promise<{ challengeId?: string; error?: string }> {
  return requestOtp("email", email);
}

export async function verifyOtp(challengeId: string, code: string): Promise<AuthResponse> {
  const r = await reqJson<{ user?: StoredUser; sessionToken?: string }>("/api/auth/otp/verify", {
    method: "POST",
    body: JSON.stringify({ challengeId, code }),
  });
  if (r.data?.user) {
    if (r.data.sessionToken) await setSessionToken(r.data.sessionToken);
    await saveStoredUser(r.data.user);
    return { user: r.data.user, sessionToken: r.data.sessionToken };
  }
  return { error: r.error || "Invalid code" };
}

export async function verifyEmailOtp(challengeId: string, code: string): Promise<AuthResponse> {
  return verifyOtp(challengeId, code);
}

export async function fetchSecurityAudit(): Promise<{ events: AuditEvent[]; error?: string }> {
  const r = await reqJson<{ events?: AuditEvent[] }>("/api/account/audit", { method: "GET" });
  return Array.isArray(r.data?.events) ? { events: r.data!.events } : { events: [], error: r.error };
}

export async function exportAccountData(): Promise<{ data?: Record<string, unknown>; error?: string }> {
  const r = await reqJson<Record<string, unknown>>("/api/account/export", { method: "GET" });
  return r.data ? { data: r.data } : { error: r.error || "Export failed" };
}

export async function pushCloudTrips(trips: Trip[]): Promise<{ ok: boolean; error?: string }> {
  const r = await reqJson<{ ok?: boolean }>("/api/sync/trips", {
    method: "PUT",
    body: JSON.stringify({ trips }),
  });
  return r.data?.ok ? { ok: true } : { ok: false, error: r.error || "Trip sync failed" };
}

export async function pullCloudTrips(): Promise<{ trips?: Trip[]; error?: string }> {
  const r = await reqJson<{ trips?: Trip[] }>("/api/sync/trips", { method: "GET" });
  return Array.isArray(r.data?.trips) ? { trips: r.data!.trips } : { error: r.error || "Could not load cloud trips" };
}

export async function pushCloudVault(vault: unknown): Promise<{ ok: boolean; error?: string }> {
  const r = await reqJson<{ ok?: boolean }>("/api/sync/vault", {
    method: "PUT",
    body: JSON.stringify({ vault }),
  });
  return r.data?.ok ? { ok: true } : { ok: false, error: r.error || "Vault sync failed" };
}

export async function pullCloudVault(): Promise<{ vault?: Record<string, unknown>; error?: string }> {
  const r = await reqJson<{ vault?: Record<string, unknown> }>("/api/sync/vault", { method: "GET" });
  return r.data?.vault ? { vault: r.data.vault } : { error: r.error || "No cloud vault yet" };
}

export async function createServerShareLink(
  trip: Trip,
  expiresInDays = 30
): Promise<{ shareUrl?: string; token?: string; error?: string }> {
  const r = await reqJson<{ token?: string }>("/api/shares", {
    method: "POST",
    body: JSON.stringify({ trip, mode: "view", expiresInDays }),
  });
  if (!r.data?.token) return { error: r.error || "Could not create share link" };
  return {
    token: r.data.token,
    shareUrl: `${getApiBase()}/?share=${encodeURIComponent(r.data.token)}`,
  };
}

export async function deleteAccount(confirmation: {
  password?: string;
  confirmEmail?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const r = await reqJson<{ ok?: boolean; deleted?: boolean }>("/api/account/delete", {
    method: "DELETE",
    body: JSON.stringify(confirmation),
  });
  if (r.data?.ok || r.data?.deleted) {
    await setSessionToken(null);
    await saveStoredUser(null);
    return { ok: true };
  }
  return { ok: false, error: r.error || "Account deletion failed" };
}

export interface StudentHubCloudPayload {
  calc: {
    groupSize: number;
    nights: number;
    distanceKm: number;
    overnight: boolean;
    railTier: "ur" | "2s" | "sl" | "bus";
    stayPerNightUsd: number;
    foodPerDayUsd: number;
  };
  journeys: Array<{
    id: string;
    semester: string;
    title: string;
    city: string;
    groupSize: number;
    mode: string;
    spentPerStudentUsd: number;
    note: string;
  }>;
  checks: Array<{ id: string; label: string; done: boolean }>;
  members: string[];
  expenses: Array<{ id: string; label: string; paidBy: string; amountLocal: number }>;
}

export interface StudentBatchShareSummary {
  token: string;
  title: string;
  destination: string;
  viewCount: number;
  expiresAt: string | null;
  createdAt: string;
}

export async function pushStudentHub(
  studentHub: StudentHubCloudPayload
): Promise<{ ok: boolean; updatedAt?: string; error?: string }> {
  const r = await reqJson<{ ok?: boolean; updatedAt?: string }>("/api/sync/student", {
    method: "PUT",
    body: JSON.stringify({ studentHub }),
  });
  return r.data?.ok
    ? { ok: true, updatedAt: r.data.updatedAt }
    : { ok: false, error: r.error || "Student Hub sync failed" };
}

export async function pullStudentHub(): Promise<{
  studentHub?: StudentHubCloudPayload | null;
  updatedAt?: string | null;
  error?: string;
}> {
  const r = await reqJson<{
    studentHub?: StudentHubCloudPayload | null;
    updatedAt?: string | null;
  }>("/api/sync/student", { method: "GET" });
  if (!r.data) return { error: r.error || "Could not load Student Hub" };
  return { studentHub: r.data.studentHub ?? null, updatedAt: r.data.updatedAt ?? null };
}

export async function listStudentShares(): Promise<{
  shares: StudentBatchShareSummary[];
  error?: string;
}> {
  const r = await reqJson<{ shares?: StudentBatchShareSummary[] }>("/api/student/shares", {
    method: "GET",
  });
  return {
    shares: Array.isArray(r.data?.shares) ? r.data!.shares : [],
    error: r.error,
  };
}

export async function createStudentShare(input: {
  title: string;
  destination: string;
  currency: string;
  expiresInDays?: number;
  studentHub: StudentHubCloudPayload;
}): Promise<{ token?: string; shareUrl?: string; apiUrl?: string; error?: string }> {
  const r = await reqJson<{ token?: string }>("/api/student/shares", {
    method: "POST",
    body: JSON.stringify(input),
  });
  if (!r.data?.token) return { error: r.error || "Could not publish batch link" };
  return {
    token: r.data.token,
    apiUrl: `${getApiBase()}/api/student/shares/${encodeURIComponent(r.data.token)}`,
    shareUrl: `${getApiBase()}/?batch=${encodeURIComponent(r.data.token)}`,
  };
}

export async function revokeStudentShare(token: string): Promise<{ ok: boolean; error?: string }> {
  const r = await reqJson<{ ok?: boolean }>(
    `/api/student/shares?token=${encodeURIComponent(token)}`,
    { method: "DELETE" }
  );
  return r.data?.ok ? { ok: true } : { ok: false, error: r.error || "Could not revoke link" };
}
