import AsyncStorage from "@react-native-async-storage/async-storage";
import { loadSecureToken, saveSecureToken } from "./secureVault";

const API_URL_KEY = "ti_mob_api_url_v1";
const AUTH_USER_KEY = "ti_mob_auth_user_v1";

// Default production backend URL (configurable in Cloud & Sync sheet, e.g. LAN dev IP http://192.168.x.x:5173)
export const DEFAULT_API_BASE = "https://tripinside.pages.dev";

let cachedBase: string = DEFAULT_API_BASE;
let cachedToken: string | null = null;

function isPrivateDevHost(host: string): boolean {
  const h = host.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "10.0.2.2") return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  return false;
}

/**
 * Enforces HTTPS for all public domains.
 * Plain HTTP is allowed only for private LAN / loopback dev servers.
 */
export function normalizeBaseUrl(raw: string): { url: string; upgradedToHttps: boolean } {
  let s = raw.trim().replace(/\/+$/, "");
  if (!s) return { url: DEFAULT_API_BASE, upgradedToHttps: false };
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const parsed = new URL(s);
    if (parsed.protocol === "http:" && !isPrivateDevHost(parsed.hostname)) {
      parsed.protocol = "https:";
      return { url: parsed.toString().replace(/\/+$/, ""), upgradedToHttps: true };
    }
    return { url: `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/+$/, ""), upgradedToHttps: false };
  } catch {
    return { url: DEFAULT_API_BASE, upgradedToHttps: false };
  }
}

export async function loadApiBase(): Promise<string> {
  try {
    const saved = await AsyncStorage.getItem(API_URL_KEY);
    cachedBase = saved ? normalizeBaseUrl(saved).url : DEFAULT_API_BASE;
  } catch {
    cachedBase = DEFAULT_API_BASE;
  }
  cachedToken = await loadSecureToken();
  return cachedBase;
}

export function getApiBase(): string {
  return cachedBase;
}

export async function setApiBase(url: string): Promise<{ url: string; upgradedToHttps: boolean }> {
  const next = normalizeBaseUrl(url);
  cachedBase = next.url;
  try {
    await AsyncStorage.setItem(API_URL_KEY, next.url);
  } catch {
    // ignore storage errors
  }
  return next;
}

export function getSessionToken(): string | null {
  return cachedToken;
}

export async function setSessionToken(token: string | null): Promise<void> {
  cachedToken = token;
  await saveSecureToken(token);
}

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  homeCity?: string;
}

export async function loadStoredUser(): Promise<StoredUser | null> {
  try {
    const raw = await AsyncStorage.getItem(AUTH_USER_KEY);
    return raw ? (JSON.parse(raw) as StoredUser) : null;
  } catch {
    return null;
  }
}

export async function saveStoredUser(user: StoredUser | null): Promise<void> {
  try {
    if (user) await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
    else await AsyncStorage.removeItem(AUTH_USER_KEY);
  } catch {
    // ignore storage errors
  }
}
