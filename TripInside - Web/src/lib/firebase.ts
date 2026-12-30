import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  FacebookAuthProvider,
  OAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut as fbSignOut,
  onAuthStateChanged,
  type Auth,
  type ConfirmationResult,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  type Firestore,
} from "firebase/firestore";
import type { AuthUser, Trip, UserVaultPayload } from "../types";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "tripinside-c1834.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "tripinside-c1834",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "tripinside-c1834.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || "",
};

/**
 * True only when real Firebase web app credentials are present in `.env.local` / build env.
 */
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.appId && firebaseConfig.projectId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  auth.useDeviceLanguage();
  db = getFirestore(app);
}

export function getFirebaseAuth(): Auth | null {
  return auth;
}

export function getFirebaseDb(): Firestore | null {
  return db;
}

export function mapFirebaseUser(u: FirebaseUser): AuthUser {
  return {
    id: u.uid,
    email: u.email || `${u.uid}@firebase.tripinside.local`,
    name: u.displayName || (u.email ? u.email.split("@")[0] : "Traveler"),
    homeCity: "Ahmedabad",
    currency: "INR",
    units: "km",
    createdAt: u.metadata.creationTime || new Date().toISOString(),
  };
}

export async function firebaseSocialSignIn(
  providerId: "google" | "meta" | "apple" | "microsoft"
): Promise<{ user?: AuthUser; error?: string }> {
  if (!auth) return { error: "Firebase is not configured yet (add VITE_FIREBASE_API_KEY & VITE_FIREBASE_APP_ID)." };
  try {
    const provider =
      providerId === "google"
        ? new GoogleAuthProvider()
        : providerId === "meta"
          ? new FacebookAuthProvider()
          : providerId === "apple"
            ? new OAuthProvider("apple.com")
            : new OAuthProvider("microsoft.com");
    const cred = await signInWithPopup(auth, provider);
    return { user: mapFirebaseUser(cred.user) };
  } catch (err) {
    const code = (err as { code?: string }).code || "";
    if (code === "auth/popup-closed-by-user") return { error: "Sign-in window closed." };
    if (code === "auth/unauthorized-domain") {
      return { error: "Add this domain (e.g. localhost or 127.0.0.1) in Firebase Console → Authentication → Settings → Authorized domains." };
    }
    return { error: (err as Error).message || "Firebase social sign-in failed." };
  }
}

export async function firebaseEmailSignIn(
  email: string,
  password: string
): Promise<{ user?: AuthUser; error?: string }> {
  if (!auth) return { error: "Firebase not configured." };
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    return { user: mapFirebaseUser(cred.user) };
  } catch (err) {
    return { error: (err as Error).message || "Invalid email or password." };
  }
}

export async function firebaseEmailSignUp(
  name: string,
  email: string,
  password: string
): Promise<{ user?: AuthUser; error?: string }> {
  if (!auth) return { error: "Firebase not configured." };
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (name.trim()) await updateProfile(cred.user, { displayName: name.trim() });
    return { user: mapFirebaseUser(cred.user) };
  } catch (err) {
    return { error: (err as Error).message || "Could not create Firebase account." };
  }
}

export async function firebaseSignOut(): Promise<void> {
  if (auth) await fbSignOut(auth);
}

let activeRecaptcha: RecaptchaVerifier | null = null;
let pendingConfirmation: ConfirmationResult | null = null;

export function clearFirebasePhoneRecaptcha(): void {
  try {
    activeRecaptcha?.clear();
  } catch {
    // ignore cleanup errors
  }
  activeRecaptcha = null;
  pendingConfirmation = null;
}

/**
 * Sends a real SMS OTP via Firebase Phone Authentication (invisible reCAPTCHA).
 */
export async function firebaseSendPhoneOtp(
  phoneE164: string,
  recaptchaContainerId: string
): Promise<{ ok: boolean; error?: string }> {
  if (!auth) return { ok: false, error: "Firebase is not configured." };
  try {
    if (activeRecaptcha) {
      try {
        activeRecaptcha.clear();
      } catch {
        // ignore
      }
      activeRecaptcha = null;
    }
    const container = document.getElementById(recaptchaContainerId);
    if (!container) return { ok: false, error: "reCAPTCHA container missing." };

    activeRecaptcha = new RecaptchaVerifier(auth, recaptchaContainerId, {
      size: "invisible",
    });
    pendingConfirmation = await signInWithPhoneNumber(auth, phoneE164, activeRecaptcha);
    return { ok: true };
  } catch (err) {
    const code = (err as { code?: string }).code || "";
    clearFirebasePhoneRecaptcha();
    if (code === "auth/operation-not-allowed") {
      return { ok: false, error: "Phone Auth is disabled in Firebase Console. Enable it under Authentication → Sign-in method → Phone." };
    }
    if (code === "auth/billing-not-enabled") {
      return { ok: false, error: "Firebase SMS requires the Blaze plan (or test phone numbers in Authentication → Phone)." };
    }
    if (code === "auth/invalid-phone-number") {
      return { ok: false, error: "Enter a valid mobile number including country code (e.g. +919876543210)." };
    }
    if (code === "auth/unauthorized-domain") {
      return { ok: false, error: "Add this domain (localhost / 127.0.0.1) in Firebase Console → Authentication → Settings → Authorized domains." };
    }
    if (code === "auth/too-many-requests") {
      return { ok: false, error: "Too many SMS requests. Wait a few minutes and try again." };
    }
    return { ok: false, error: (err as Error).message || "Could not send Firebase SMS OTP." };
  }
}

export async function firebaseVerifyPhoneOtp(
  code: string
): Promise<{ user?: AuthUser; error?: string }> {
  if (!pendingConfirmation) return { error: "No pending SMS OTP challenge. Request a new code." };
  try {
    const cred = await pendingConfirmation.confirm(code);
    clearFirebasePhoneRecaptcha();
    return { user: mapFirebaseUser(cred.user) };
  } catch (err) {
    const errCode = (err as { code?: string }).code || "";
    if (errCode === "auth/invalid-verification-code") {
      return { error: "Incorrect 6-digit SMS code. Check your messages and try again." };
    }
    if (errCode === "auth/code-expired") {
      clearFirebasePhoneRecaptcha();
      return { error: "SMS code expired. Request a new code." };
    }
    return { error: (err as Error).message || "SMS verification failed." };
  }
}

export function observeFirebaseAuth(cb: (user: AuthUser | null) => void): () => void {
  if (!auth) return () => {};
  return onAuthStateChanged(auth, (fbUser) => cb(fbUser ? mapFirebaseUser(fbUser) : null));
}

/**
 * Sync trips & vault to Cloud Firestore under users/{uid} (owner-scoped).
 */
export async function syncTripsToFirestore(uid: string, trips: Trip[]): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, "users", uid), { trips, updatedAt: new Date().toISOString() }, { merge: true });
}

export async function syncVaultToFirestore(uid: string, vault: UserVaultPayload): Promise<void> {
  if (!db) return;
  await setDoc(doc(db, "users", uid), { vault, updatedAt: new Date().toISOString() }, { merge: true });
}

export async function pullUserDataFromFirestore(
  uid: string
): Promise<{ trips?: Trip[]; vault?: Partial<UserVaultPayload> } | null> {
  if (!db) return null;
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) return null;
  return snap.data() as { trips?: Trip[]; vault?: Partial<UserVaultPayload> };
}
