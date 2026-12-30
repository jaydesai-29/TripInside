import AsyncStorage from "@react-native-async-storage/async-storage";
import { pushCloudTrips, pushCloudVault } from "./backendClient";
import type { Trip } from "../types";

const QUEUE_KEY = "ti_mob_sync_queue_v1";
const LAST_SYNC_KEY = "ti_mob_last_sync_v1";

export type SyncKind = "trips" | "vault";

export interface SyncState {
  pending: SyncKind[];
  lastSyncedAt: string | null;
}

/**
 * Offline-first deduplicated sync outbox (last-write-wins per slice).
 * Queues trip/vault edits while offline and flushes cleanly once reconnected.
 */
export async function loadSyncState(): Promise<SyncState> {
  try {
    const rawQ = await AsyncStorage.getItem(QUEUE_KEY);
    const last = await AsyncStorage.getItem(LAST_SYNC_KEY);
    const parsed = rawQ ? (JSON.parse(rawQ) as SyncKind[]) : [];
    return {
      pending: Array.isArray(parsed) ? parsed : [],
      lastSyncedAt: last || null,
    };
  } catch {
    return { pending: [], lastSyncedAt: null };
  }
}

export async function enqueueSync(kind: SyncKind): Promise<SyncKind[]> {
  const cur = await loadSyncState();
  const next = cur.pending.includes(kind) ? cur.pending : [...cur.pending, kind];
  try {
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export async function flushSyncQueue(
  trips: Trip[],
  vault: unknown
): Promise<{ ok: boolean; synced: number; remaining: SyncKind[]; lastSyncedAt: string | null; error?: string }> {
  const cur = await loadSyncState();
  const todo: SyncKind[] = cur.pending.length > 0 ? cur.pending : ["trips", "vault"];
  const remaining: SyncKind[] = [];
  let synced = 0;
  let lastError: string | undefined;

  for (const slice of todo) {
    const res = slice === "trips" ? await pushCloudTrips(trips) : await pushCloudVault(vault);
    if (res.ok) {
      synced++;
    } else {
      remaining.push(slice);
      lastError = res.error;
    }
  }

  const nowIso = synced > 0 ? new Date().toISOString() : cur.lastSyncedAt;
  try {
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
    if (synced > 0 && nowIso) await AsyncStorage.setItem(LAST_SYNC_KEY, nowIso);
  } catch {
    // ignore storage errors
  }

  return {
    ok: remaining.length === 0,
    synced,
    remaining,
    lastSyncedAt: nowIso,
    error: lastError,
  };
}
