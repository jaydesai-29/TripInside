import { useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import type { AuthUser } from "../types";
import {
  fetchOAuthProviders,
  loginUser,
  logoutUser,
  registerUser,
  requestOtp,
  verifyOtp,
  type OAuthProvidersStatus,
} from "../lib/apiClient";
import {
  clearFirebasePhoneRecaptcha,
  firebaseEmailSignIn,
  firebaseEmailSignUp,
  firebaseSendPhoneOtp,
  firebaseSignOut,
  firebaseSocialSignIn,
  firebaseVerifyPhoneOtp,
  isFirebaseConfigured,
} from "../lib/firebase";

interface AuthModalProps {
  user: AuthUser | null;
  syncStatus: "idle" | "syncing" | "synced" | "error";
  lastSyncedAt: string | null;
  onClose: () => void;
  onAuthChange: (user: AuthUser | null) => void;
  onManualSync: () => void;
}

const COUNTRY_CODES = [
  { code: "+91", label: "IN +91" },
  { code: "+1", label: "US +1" },
  { code: "+44", label: "GB +44" },
  { code: "+971", label: "AE +971" },
  { code: "+65", label: "SG +65" },
  { code: "+81", label: "JP +81" },
  { code: "+33", label: "FR +33" },
  { code: "+49", label: "DE +49" },
  { code: "+61", label: "AU +61" },
];

function detectChannel(raw: string): "email" | "sms" | null {
  const s = raw.trim();
  if (!s) return null;
  if (s.includes("@")) return "email";
  const digits = s.replace(/[\s\-()+]/g, "");
  if (/^\d{7,15}$/.test(digits)) return "sms";
  return null;
}

export function AuthModal({
  user,
  syncStatus,
  lastSyncedAt,
  onClose,
  onAuthChange,
  onManualSync,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [usePassword, setUsePassword] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [acceptedTerms, setAcceptedTerms] = useState(true);

  const [name, setName] = useState("");
  const [homeCity, setHomeCity] = useState("Ahmedabad");
  const [countryCode, setCountryCode] = useState("+91");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpSource, setOtpSource] = useState<"firebase" | "api">("api");
  const [otpChannel, setOtpChannel] = useState<"email" | "sms">("email");
  const [otpCode, setOtpCode] = useState("");
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providers, setProviders] = useState<OAuthProvidersStatus>({
    google: false,
    meta: false,
    apple: false,
    microsoft: false,
  });

  useEffect(() => {
    let active = true;
    void fetchOAuthProviders().then((p) => {
      if (active) setProviders(p);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = window.setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [resendIn]);

  const detected = detectChannel(identifier);
  const normalizedDestination = () => {
    const raw = identifier.trim();
    if (detected === "sms" && !raw.startsWith("+")) {
      return `${countryCode}${raw.replace(/\D/g, "")}`;
    }
    return raw;
  };

  useEffect(() => {
    return () => {
      clearFirebasePhoneRecaptcha();
    };
  }, []);

  const resetChallenge = () => {
    clearFirebasePhoneRecaptcha();
    setOtpChallengeId(null);
    setOtpCode("");
    setOtpNotice(null);
    setError(null);
    setResendIn(0);
  };

  const handleOAuthClick = async (provider: "google" | "meta" | "apple" | "microsoft") => {
    setError(null);
    // Prefer real Firebase popup auth when Firebase keys are configured
    if (isFirebaseConfigured) {
      setLoading(true);
      const res = await firebaseSocialSignIn(provider);
      setLoading(false);
      if (res.error || !res.user) {
        setError(res.error || "Firebase sign-in failed.");
        return;
      }
      onAuthChange(res.user);
      onClose();
      return;
    }
    if (!providers[provider]) {
      const envHint: Record<typeof provider, string> = {
        google: "GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET",
        meta: "META_APP_ID & META_APP_SECRET",
        apple: "APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID & APPLE_PRIVATE_KEY",
        microsoft: "MICROSOFT_CLIENT_ID & MICROSOFT_CLIENT_SECRET",
      };
      setError(
        `Add your Firebase Web App keys (VITE_FIREBASE_API_KEY & VITE_FIREBASE_APP_ID for tripinside-c1834) OR server OAuth secrets (${envHint[provider]}) to activate ${provider}.`
      );
      return;
    }
    window.location.href = `/api/auth/oauth/${provider}`;
  };

  const sendOtpNow = async (ch: "email" | "sms") => {
    setLoading(true);
    setError(null);
    const dest = normalizedDestination();

    // Use real Firebase Phone Auth SMS OTP when channel is SMS and Firebase is configured
    if (ch === "sms" && isFirebaseConfigured) {
      const fbRes = await firebaseSendPhoneOtp(dest, "ti-firebase-recaptcha");
      setLoading(false);
      if (!fbRes.ok) {
        setError(fbRes.error || "Could not send Firebase SMS OTP.");
        return;
      }
      setOtpSource("firebase");
      setOtpChannel("sms");
      setOtpChallengeId("firebase-sms");
      setResendIn(30);
      setOtpNotice(`Real SMS verification code sent via Firebase to ${dest}.`);
      return;
    }

    const res = await requestOtp(ch, dest);
    setLoading(false);
    if (!res.ok || !res.challengeId) {
      setError(res.error || "Could not send verification code.");
      return;
    }
    setOtpSource("api");
    setOtpChannel(ch);
    setOtpChallengeId(res.challengeId);
    setResendIn(30);
    setOtpNotice(`We sent a 6-digit code to your ${ch === "sms" ? "mobile number" : "email"} (expires in 5m).`);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "register" && !acceptedTerms && !otpChallengeId) {
      setError("Please accept the Terms & Privacy Policy to create an account.");
      return;
    }

    if (otpChallengeId) {
      setLoading(true);
      const res =
        otpSource === "firebase"
          ? await firebaseVerifyPhoneOtp(otpCode)
          : await verifyOtp(otpChallengeId, otpCode);
      setLoading(false);
      if (res.error || !res.user) {
        setError(res.error || "Invalid verification code.");
        return;
      }
      onAuthChange(res.user);
      onClose();
      return;
    }

    if (usePassword) {
      if (!identifier.includes("@")) {
        setError("Password sign-in requires an email address — or switch to SMS OTP.");
        return;
      }
      if (mode === "register" && password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      setLoading(true);
      const res = isFirebaseConfigured
        ? mode === "register"
          ? await firebaseEmailSignUp(name.trim() || "Traveler", identifier.trim(), password)
          : await firebaseEmailSignIn(identifier.trim(), password)
        : mode === "register"
          ? await registerUser({ name: name.trim() || "Traveler", email: identifier.trim(), password, homeCity })
          : await loginUser({ email: identifier.trim(), password });
      setLoading(false);
      if (res.error || !res.user) {
        setError(res.error || "Authentication failed.");
        return;
      }
      onAuthChange(res.user);
      onClose();
      return;
    }

    const ch = detectChannel(identifier);
    if (!ch) {
      setError("Enter a valid email address or mobile number (e.g. 9876543210).");
      return;
    }
    await sendOtpNow(ch);
  };

  const handleLogout = async () => {
    setLoading(true);
    if (isFirebaseConfigured) await firebaseSignOut();
    await logoutUser();
    setLoading(false);
    onAuthChange(null);
  };

  const pwdChecks = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[a-z]/.test(password),
    /\d/.test(password),
  ];
  const pwdScore = pwdChecks.filter(Boolean).length;
  const pwdColors = ["bg-red-500", "bg-red-500", "bg-amber-500", "bg-sky-500", "bg-emerald-500"];
  const pwdLabels = ["Too weak", "Weak", "Fair", "Good", "Strong"];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1D2B]/60 p-3 backdrop-blur-sm sm:p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className={`relative grid w-full overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white shadow-2xl ${
          user ? "max-w-md" : "max-w-3xl lg:grid-cols-12"
        }`}
      >
        {/* Left Editorial Destination Panel (Split-Screen Desktop) */}
        {!user ? (
          <div className="relative hidden flex-col justify-between overflow-hidden bg-[#0F1D2B] p-7 text-white lg:col-span-5 lg:flex">
            <img
              src="/images/dest-udaipur.jpg"
              alt="Lake Pichola, Udaipur at golden hour"
              className="absolute inset-0 h-full w-full object-cover opacity-70"
            />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-[#071524]/95 via-[#071524]/45 to-[#071524]/45" />

            <div className="relative z-10 flex items-center gap-2">
              <BrandLogo size={34} withWordmark inverted />
            </div>

            <div className="relative z-10 space-y-3">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300 backdrop-blur">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                One Calm Travel Atlas
              </span>
              <h3 className="font-display text-2xl font-bold leading-tight">
                Sync every trip, passport alert & Plan B across devices.
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-200">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  PBKDF2-SHA256 &amp; HttpOnly session security
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Masked Document Vault (last 4 digits only)
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Export or delete your data anytime
                </li>
              </ul>
            </div>
          </div>
        ) : null}

        {/* Right Form Panel */}
        <div data-lenis-prevent className={`max-h-[90vh] overflow-y-auto p-6 ${user ? "" : "lg:col-span-7"}`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F3F8] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#085476]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Secure Sign-In
              </span>
              <h2 id="auth-modal-title" className="mt-1.5 font-display text-xl font-bold text-[#0F1D2B]">
                {user ? "Your TripInside Account" : mode === "register" ? "Create Account" : "Welcome back"}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close account modal"
              className="cursor-pointer rounded-lg p-1.5 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F1D2B]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {user ? (
            <div className="mt-5 space-y-4">
              <div className="flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F7F9FB] p-4">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#0B6E99] text-white">
                  <User className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-base font-bold text-[#0F1D2B]">{user.name}</p>
                  <p className="truncate text-xs text-[#4B6075]">{user.email}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                  <Cloud className="h-3 w-3" aria-hidden="true" />
                  Synced
                </span>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 text-xs text-[#4B6075]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#0F1D2B]">Cloud Sync Status</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#085476]">
                    {syncStatus === "syncing" ? (
                      <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : syncStatus === "error" ? (
                      <CloudOff className="h-3 w-3 text-red-600" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    )}
                    {syncStatus === "syncing" ? "Syncing…" : syncStatus === "error" ? "Offline / retry" : "Up to date"}
                  </span>
                </div>
                {lastSyncedAt ? (
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Last synced: {new Date(lastSyncedAt).toLocaleTimeString()}
                  </p>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onManualSync}
                  className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0B6E99] text-xs font-bold text-white hover:bg-[#085476]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Sync Now
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loading}
                  className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 text-xs font-bold text-red-700 hover:bg-red-100"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sign Out
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* 2×2 Social OAuth Grid: Google, Meta, Apple, Microsoft */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleOAuthClick("google")}
                  className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#0F1D2B] hover:bg-[#F7F9FB]"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  <span>Google</span>
                  {!isFirebaseConfigured && !providers.google ? <span className="rounded bg-[#F1F5F9] px-1 py-0.5 text-[9px] font-semibold text-[#64748B]">Setup</span> : null}
                </button>

                <button
                  type="button"
                  onClick={() => handleOAuthClick("meta")}
                  className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#1877F2]/25 bg-[#1877F2]/8 px-3 text-xs font-bold text-[#145DB8] hover:bg-[#1877F2]/14"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M12 2.04c-5.5 0-10 4.49-10 10.02 0 5 3.66 9.15 8.44 9.9v-7H7.9v-2.9h2.54V9.85c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.24.19 2.24.19v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.9h-2.33v7a10 10 0 0 0 8.44-9.9c0-5.53-4.5-10.02-10-10.02z"/>
                  </svg>
                  <span>Meta</span>
                  {!isFirebaseConfigured && !providers.meta ? <span className="rounded bg-white/80 px-1 py-0.5 text-[9px] font-semibold text-[#64748B]">Setup</span> : null}
                </button>

                <button
                  type="button"
                  onClick={() => handleOAuthClick("apple")}
                  className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#0F1D2B] bg-[#0F1D2B] px-3 text-xs font-bold text-white hover:bg-[#1E293B]"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
                  </svg>
                  <span>Apple</span>
                  {!isFirebaseConfigured && !providers.apple ? <span className="rounded bg-white/15 px-1 py-0.5 text-[9px] font-semibold text-slate-200">Setup</span> : null}
                </button>

                <button
                  type="button"
                  onClick={() => handleOAuthClick("microsoft")}
                  className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-bold text-[#0F1D2B] hover:bg-[#F7F9FB]"
                >
                  <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
                    <rect x="1" y="1" width="9" height="9" fill="#F25022"/>
                    <rect x="11" y="1" width="9" height="9" fill="#7FBA00"/>
                    <rect x="1" y="11" width="9" height="9" fill="#00A4EF"/>
                    <rect x="11" y="11" width="9" height="9" fill="#FFB900"/>
                  </svg>
                  <span>Microsoft</span>
                  {!isFirebaseConfigured && !providers.microsoft ? <span className="rounded bg-[#F1F5F9] px-1 py-0.5 text-[9px] font-semibold text-[#64748B]">Setup</span> : null}
                </button>
              </div>

              <div id="ti-firebase-recaptcha" />
            <div className="my-3 flex items-center gap-3 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                <span className="h-px flex-1 bg-[#E2E8F0]" />
                <span>or</span>
                <span className="h-px flex-1 bg-[#E2E8F0]" />
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F1F5F9] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    resetChallenge();
                  }}
                  className={`cursor-pointer rounded-lg py-1.5 text-xs font-bold transition-colors ${
                    mode === "login" ? "bg-white text-[#0F1D2B] shadow-sm" : "text-[#4B6075]"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    resetChallenge();
                  }}
                  className={`cursor-pointer rounded-lg py-1.5 text-xs font-bold transition-colors ${
                    mode === "register" ? "bg-white text-[#0F1D2B] shadow-sm" : "text-[#4B6075]"
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-3.5 space-y-3 text-xs">
                {mode === "register" && !otpChallengeId ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <label className="block font-semibold text-[#0F1D2B]">
                      Full Name
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Jay Patel"
                        className="mt-1 h-10 w-full rounded-xl border border-[#CBD5E1] px-3 font-normal focus:border-[#0B6E99] focus:outline-none"
                      />
                    </label>
                    <label className="block font-semibold text-[#0F1D2B]">
                      Home City
                      <input
                        type="text"
                        value={homeCity}
                        onChange={(e) => setHomeCity(e.target.value)}
                        placeholder="Ahmedabad"
                        className="mt-1 h-10 w-full rounded-xl border border-[#CBD5E1] px-3 font-normal focus:border-[#0B6E99] focus:outline-none"
                      />
                    </label>
                  </div>
                ) : null}

                <label className="block font-semibold text-[#0F1D2B]">
                  <span className="flex items-center justify-between">
                    <span>Email or Mobile Number</span>
                    {detected ? (
                      <span className="rounded bg-[#E6F3F8] px-1.5 py-0.5 text-[10px] font-bold text-[#085476]">
                        {detected === "sms" ? "SMS OTP" : "Email"}
                      </span>
                    ) : null}
                  </span>
                  <div className="mt-1 flex gap-2">
                    {detected === "sms" && !identifier.trim().startsWith("+") ? (
                      <select
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        aria-label="Country code"
                        disabled={Boolean(otpChallengeId)}
                        className="h-10 rounded-xl border border-[#CBD5E1] bg-[#F7F9FB] px-2 text-xs font-semibold text-[#0F1D2B]"
                      >
                        {COUNTRY_CODES.map((c) => (
                          <option key={c.code} value={c.code}>{c.label}</option>
                        ))}
                      </select>
                    ) : null}
                    <input
                      type="text"
                      required
                      disabled={Boolean(otpChallengeId)}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="you@example.com or 9876543210"
                      className="h-10 min-w-0 flex-1 rounded-xl border border-[#CBD5E1] px-3 font-normal focus:border-[#0B6E99] focus:outline-none disabled:opacity-60"
                    />
                  </div>
                </label>

                {usePassword && !otpChallengeId ? (
                  <>
                    <label className="block font-semibold text-[#0F1D2B]">
                      Password {mode === "register" ? <span className="font-normal text-[#64748B]">(8+ chars, A–Z, a–z, 0–9)</span> : null}
                      <div className="relative mt-1">
                        <input
                          type={showPwd ? "text" : "password"}
                          required
                          minLength={mode === "register" ? 8 : 1}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="••••••••"
                          className="h-10 w-full rounded-xl border border-[#CBD5E1] pl-3 pr-10 font-normal focus:border-[#0B6E99] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPwd((v) => !v)}
                          aria-label={showPwd ? "Hide password" : "Show password"}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-[#64748B] hover:text-[#0F1D2B]"
                        >
                          {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </label>

                    {mode === "register" ? (
                      <>
                        <label className="block font-semibold text-[#0F1D2B]">
                          Confirm Password
                          <input
                            type={showPwd ? "text" : "password"}
                            required
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            placeholder="Re-enter password"
                            className="mt-1 h-10 w-full rounded-xl border border-[#CBD5E1] px-3 font-normal focus:border-[#0B6E99] focus:outline-none"
                          />
                        </label>
                        {password.length > 0 ? (
                          <div className="space-y-1">
                            <div className="flex h-1.5 gap-1">
                              {[0, 1, 2, 3].map((i) => (
                                <div key={i} className={`h-full flex-1 rounded-full ${i < pwdScore ? pwdColors[pwdScore] : "bg-[#E2E8F0]"}`} />
                              ))}
                            </div>
                            <p className="text-[11px] font-medium text-[#4B6075]">
                              Strength: <strong className={pwdScore === 4 ? "text-emerald-700" : "text-[#0F1D2B]"}>{pwdLabels[pwdScore]}</strong>
                            </p>
                          </div>
                        ) : null}
                      </>
                    ) : null}
                  </>
                ) : null}

                {otpChallengeId ? (
                  <label className="block font-semibold text-[#0F1D2B]">
                    6-Digit Code <span className="font-normal text-[#64748B]">({otpChannel === "sms" ? "SMS" : "Email"})</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      autoFocus
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="123456"
                      className="mt-1 h-11 w-full rounded-xl border border-[#0B6E99] px-3 text-center font-mono text-lg font-bold tracking-[0.4em] focus:outline-none"
                    />
                  </label>
                ) : null}

                {!otpChallengeId ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B6075]">
                    <label className="flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#0B6E99]"
                      />
                      Keep me signed in
                    </label>
                    {usePassword && mode === "login" ? (
                      <button
                        type="button"
                        onClick={() => {
                          setUsePassword(false);
                          setError(null);
                        }}
                        className="cursor-pointer font-semibold text-[#0B6E99] hover:underline"
                      >
                        Forgot password? (Use OTP)
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {mode === "register" && !otpChallengeId ? (
                  <label className="flex cursor-pointer items-start gap-2 text-[11px] text-[#4B6075]">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="mt-0.5 h-3.5 w-3.5 accent-[#0B6E99]"
                    />
                    <span>I accept TripInside’s Terms of Service and Privacy Policy.</span>
                  </label>
                ) : null}

                {otpNotice ? (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-900">
                    {otpNotice}
                  </p>
                ) : null}

                {error ? (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {error}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0B6E99] text-sm font-bold text-white shadow-sm hover:bg-[#085476] disabled:opacity-60"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  {loading
                    ? "Processing…"
                    : otpChallengeId
                      ? mode === "register" ? "Verify & Create Account" : "Verify & Sign In"
                      : usePassword
                        ? mode === "register" ? "Create Account" : "Sign In"
                        : detected === "sms"
                          ? "Send SMS OTP"
                          : detected === "email"
                            ? "Send Email OTP"
                            : "Continue with OTP"}
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                  {otpChallengeId ? (
                    <>
                      <button
                        type="button"
                        onClick={resetChallenge}
                        className="cursor-pointer font-semibold text-[#4B6075] hover:text-[#0B6E99]"
                      >
                        Change email / mobile
                      </button>
                      <button
                        type="button"
                        disabled={resendIn > 0 || loading}
                        onClick={() => void sendOtpNow(otpChannel)}
                        className="cursor-pointer font-semibold text-[#0B6E99] hover:underline disabled:cursor-not-allowed disabled:text-[#94A3B8]"
                      >
                        {resendIn > 0 ? `Resend OTP in ${resendIn}s` : "Resend OTP"}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setUsePassword((v) => !v);
                          setError(null);
                        }}
                        className="cursor-pointer font-semibold text-[#4B6075] hover:text-[#0B6E99]"
                      >
                        {usePassword ? "Use 6-digit OTP instead" : "Use password instead"}
                      </button>
                      <button
                        type="button"
                        onClick={onClose}
                        className="cursor-pointer font-semibold text-[#64748B] hover:text-[#0F1D2B]"
                      >
                        Continue as Guest →
                      </button>
                    </>
                  )}
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
