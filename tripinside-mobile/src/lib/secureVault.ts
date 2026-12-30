import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";

const SESSION_TOKEN_KEY = "ti_sec_session_token_v1";
const VAULT_KEY_SECURE = "ti_sec_vault_v1";
const LEGACY_VAULT_KEY = "ti_mob_vault_v1";

const canUseSecureStore = Platform.OS === "ios" || Platform.OS === "android";

async function setSecure(key: string, value: string): Promise<void> {
  if (canUseSecureStore) {
    await SecureStore.setItemAsync(key, value, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } else {
    await AsyncStorage.setItem(key, value);
  }
}

async function getSecure(key: string): Promise<string | null> {
  if (canUseSecureStore) {
    return SecureStore.getItemAsync(key);
  }
  return AsyncStorage.getItem(key);
}

async function deleteSecure(key: string): Promise<void> {
  if (canUseSecureStore) {
    await SecureStore.deleteItemAsync(key);
  } else {
    await AsyncStorage.removeItem(key);
  }
}

/**
 * Hardware-backed session token storage (Android Keystore / iOS Keychain).
 * Never written to plaintext AsyncStorage on native devices.
 */
export async function loadSecureToken(): Promise<string | null> {
  try {
    return await getSecure(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function saveSecureToken(token: string | null): Promise<void> {
  try {
    if (token) await setSecure(SESSION_TOKEN_KEY, token);
    else await deleteSecure(SESSION_TOKEN_KEY);
  } catch {
    // ignore keystore errors on unsupported environments
  }
}

/**
 * Encrypted PNR & document vault storage with one-time migration from legacy plaintext AsyncStorage.
 * Removes the plaintext copy immediately after migrating.
 */
export async function loadSecureVault<T>(): Promise<T | null> {
  try {
    const encrypted = await getSecure(VAULT_KEY_SECURE);
    if (encrypted) return JSON.parse(encrypted) as T;

    const legacy = await AsyncStorage.getItem(LEGACY_VAULT_KEY);
    if (legacy) {
      await setSecure(VAULT_KEY_SECURE, legacy);
      await AsyncStorage.removeItem(LEGACY_VAULT_KEY);
      return JSON.parse(legacy) as T;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveSecureVault(vault: unknown): Promise<void> {
  try {
    const serialized = JSON.stringify(vault);
    await setSecure(VAULT_KEY_SECURE, serialized);
    // Ensure no legacy plaintext copy lingers
    await AsyncStorage.removeItem(LEGACY_VAULT_KEY);
  } catch {
    // ignore storage errors
  }
}
