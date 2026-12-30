import type { AuthUser, Trip, UserVaultPayload } from "../types";

async function reqJson<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  let data = {} as T;
  try {
    data = (await res.json()) as T;
  } catch {
    // non-json response
  }
  return { ok: res.ok, status: res.status, data };
}

export interface HealthStatus {
  ok: boolean;
  runtime: string;
  database: string;
  paymentsConfigured: boolean;
}

export async function fetchApiHealth(): Promise<HealthStatus | null> {
  try {
    const res = await reqJson<HealthStatus>("/api/health");
    return res.ok ? res.data : null;
  } catch {
    return null;
  }
}

export interface OAuthProvidersStatus {
  google: boolean;
  meta: boolean;
  apple: boolean;
  microsoft?: boolean;
  emailOtp?: boolean;
  smsOtp?: boolean;
}

export async function requestOtp(
  channel: "email" | "sms",
  destination: string
): Promise<{ ok: boolean; challengeId?: string; delivery?: string; error?: string }> {
  try {
    const res = await reqJson<{ challengeId?: string; delivery?: string; error?: string }>(
      "/api/auth/otp/request",
      { method: "POST", body: JSON.stringify({ channel, destination }) }
    );
    return res.ok
      ? { ok: true, challengeId: res.data.challengeId, delivery: res.data.delivery }
      : { ok: false, error: res.data.error || "Could not send code." };
  } catch {
    return { ok: false, error: "Network error requesting code." };
  }
}

export async function verifyOtp(
  challengeId: string,
  code: string
): Promise<{ user?: AuthUser; error?: string }> {
  try {
    const res = await reqJson<{ user?: AuthUser; error?: string }>("/api/auth/otp/verify", {
      method: "POST",
      body: JSON.stringify({ challengeId, code }),
    });
    return res.ok ? { user: res.data.user } : { error: res.data.error || "Invalid code." };
  } catch {
    return { error: "Network error verifying code." };
  }
}

export async function fetchOAuthProviders(): Promise<OAuthProvidersStatus> {
  try {
    const res = await reqJson<{ providers?: OAuthProvidersStatus }>("/api/auth/providers");
    if (res.ok && res.data.providers) return res.data.providers;
  } catch {
    // ignore
  }
  return { google: false, meta: false, apple: false };
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const res = await reqJson<{ user: AuthUser | null }>("/api/auth/me");
    return res.ok ? res.data.user : null;
  } catch {
    return null;
  }
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  homeCity: string;
}): Promise<{ user?: AuthUser; error?: string }> {
  try {
    const res = await reqJson<{ user?: AuthUser; error?: string }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.ok ? { user: res.data.user } : { error: res.data.error || "Sign up failed." };
  } catch {
    return { error: "Could not reach backend server." };
  }
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ user?: AuthUser; error?: string }> {
  try {
    const res = await reqJson<{ user?: AuthUser; error?: string }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.ok ? { user: res.data.user } : { error: res.data.error || "Sign in failed." };
  } catch {
    return { error: "Could not reach backend server." };
  }
}

export async function logoutUser(): Promise<void> {
  try {
    await reqJson("/api/auth/logout", { method: "POST" });
  } catch {
    // ignore
  }
}

export async function logoutAllDevices(): Promise<boolean> {
  try {
    const res = await reqJson("/api/auth/logout-all", { method: "POST" });
    return res.ok;
  } catch {
    return false;
  }
}

export interface AuditEvent {
  id: string;
  event: string;
  detail: string;
  ip_hint: string;
  created_at: string;
}

export async function fetchAuditLogs(): Promise<AuditEvent[]> {
  try {
    const res = await reqJson<{ events?: AuditEvent[] }>("/api/account/audit");
    return res.ok && Array.isArray(res.data.events) ? res.data.events : [];
  } catch {
    return [];
  }
}

export async function exportAccountArchive(): Promise<unknown | null> {
  try {
    const res = await reqJson<unknown>("/api/account/export");
    return res.ok ? res.data : null;
  } catch {
    return null;
  }
}

export async function deleteAccount(password: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await reqJson<{ ok?: boolean; error?: string }>("/api/account/delete", {
      method: "DELETE",
      body: JSON.stringify({ password }),
    });
    return res.ok ? { ok: true } : { ok: false, error: res.data.error || "Could not delete account." };
  } catch {
    return { ok: false, error: "Network error reaching server." };
  }
}

export async function pullCloudTrips(): Promise<Trip[] | null> {
  try {
    const res = await reqJson<{ trips?: Trip[] }>("/api/sync/trips");
    return res.ok && Array.isArray(res.data.trips) ? res.data.trips : null;
  } catch {
    return null;
  }
}

export async function pushCloudTrips(trips: Trip[]): Promise<boolean> {
  try {
    const res = await reqJson("/api/sync/trips", {
      method: "PUT",
      body: JSON.stringify({ trips }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function pullCloudVault(): Promise<Partial<UserVaultPayload> | null> {
  try {
    const res = await reqJson<{ vault?: Partial<UserVaultPayload> | null }>("/api/sync/vault");
    return res.ok ? res.data.vault ?? null : null;
  } catch {
    return null;
  }
}

export async function pushCloudVault(vault: UserVaultPayload): Promise<boolean> {
  try {
    const res = await reqJson("/api/sync/vault", {
      method: "PUT",
      body: JSON.stringify({ vault }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
