import React, { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  ImageBackground,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path, Rect } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { getPhotoForDest } from "../data/photoMap";
import { getApiBase, type StoredUser } from "../lib/apiConfig";
import {
  authLogin,
  authLogout,
  authRegister,
  checkBackendHealth,
  fetchAuthProviders,
  requestOtp,
  verifyOtp,
  type AuthProvidersStatus,
  type HealthResult,
} from "../lib/backendClient";
import {
  checkPasswordPolicy,
  getPasswordStrength,
  isValidEmail,
  sanitizeUserInput,
} from "../lib/security";
import { BrandMark } from "./BrandMark";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";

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

type OAuthProvider = "google" | "meta" | "apple" | "microsoft";

function detectChannel(raw: string): "email" | "sms" | null {
  const s = raw.trim();
  if (!s) return null;
  if (s.includes("@")) return "email";
  const digits = s.replace(/[\s\-()+]/g, "");
  if (/^\d{7,15}$/.test(digits)) return "sms";
  return null;
}

function GoogleIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <Path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <Path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
      <Path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </Svg>
  );
}

function MetaIcon({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path fill={color} d="M12 2.04c-5.5 0-10 4.49-10 10.02 0 5 3.66 9.15 8.44 9.9v-7H7.9v-2.9h2.54V9.85c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.24.19 2.24.19v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.9h-2.33v7a10 10 0 0 0 8.44-9.9c0-5.53-4.5-10.02-10-10.02z" />
    </Svg>
  );
}

function AppleIcon({ color }: { color: string }) {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24">
      <Path fill={color} d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
    </Svg>
  );
}

function MicrosoftIcon() {
  return (
    <Svg width={14} height={14} viewBox="0 0 21 21">
      <Rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <Rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <Rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <Rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </Svg>
  );
}

interface AuthSheetProps {
  visible: boolean;
  user: StoredUser | null;
  pendingCount: number;
  lastSyncedAt: string | null;
  onClose: () => void;
  onAuthChange: (user: StoredUser | null) => void;
  onManualSync: () => Promise<void>;
  onOpenSecuritySettings: () => void;
}

export function AuthSheet({
  visible,
  user,
  pendingCount,
  lastSyncedAt,
  onClose,
  onAuthChange,
  onManualSync,
  onOpenSecuritySettings,
}: AuthSheetProps) {
  const { colors: C, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(C, isDark), [C, isDark]);
  const heroPhoto = getPhotoForDest("udaipur");

  const [mode, setMode] = useState<"login" | "register">("login");
  const [usePassword, setUsePassword] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [acceptedTerms, setAcceptedTerms] = useState(true);

  const [name, setName] = useState("");
  const [homeCity, setHomeCity] = useState("Ahmedabad");
  const [countryCode, setCountryCode] = useState("+91");
  const [ccPickerOpen, setCcPickerOpen] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpChannel, setOtpChannel] = useState<"email" | "sms">("email");
  const [otpCode, setOtpCode] = useState("");
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthResult | null>(null);
  const otpInputRef = useRef<ComponentRef<typeof TextInput> | null>(null);
  const [providers, setProviders] = useState<AuthProvidersStatus>({
    google: false,
    meta: false,
    apple: false,
    microsoft: false,
    emailOtp: false,
    smsOtp: false,
  });

  useEffect(() => {
    if (!visible) return;
    setError(null);
    void Promise.all([fetchAuthProviders(), checkBackendHealth()]).then(([p, h]) => {
      setProviders(p);
      setHealth(h);
    });
  }, [visible]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  const detected = detectChannel(identifier);
  const pwStrength = useMemo(() => getPasswordStrength(password), [password]);
  const pwColor = pwStrength.score <= 1 ? C.coral : pwStrength.score === 2 ? C.amber : C.emerald;

  const normalizedDestination = () => {
    const raw = identifier.trim();
    if (detected === "sms" && !raw.startsWith("+")) {
      return `${countryCode}${raw.replace(/\D/g, "")}`;
    }
    return raw.toLowerCase();
  };

  const resetChallenge = () => {
    setOtpChallengeId(null);
    setOtpCode("");
    setOtpNotice(null);
    setError(null);
    setResendIn(0);
  };

  const handleOAuthClick = async (provider: OAuthProvider) => {
    setError(null);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!providers[provider]) {
      const envHint: Record<OAuthProvider, string> = {
        google: "GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET",
        meta: "META_APP_ID & META_APP_SECRET",
        apple: "APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID & APPLE_PRIVATE_KEY",
        microsoft: "MICROSOFT_CLIENT_ID & MICROSOFT_CLIENT_SECRET",
      };
      setError(`Configure server OAuth secrets (${envHint[provider]}) to activate ${provider}.`);
      return;
    }
    const url = `${getApiBase()}/api/auth/oauth/${provider}?client=mobile`;
    try {
      await Linking.openURL(url);
    } catch {
      setError(`Could not open ${provider} sign-in browser window.`);
    }
  };

  const sendOtpNow = async (ch: "email" | "sms") => {
    const dest = normalizedDestination();
    if (ch === "email" && !isValidEmail(dest)) {
      setError("Enter a valid email address.");
      return;
    }
    setLoading(true);
    setError(null);
    const res = await requestOtp(ch, dest);
    setLoading(false);
    if (!res.challengeId) {
      setError(res.error || "Could not send verification code.");
      return;
    }
    setOtpChannel(ch);
    setOtpChallengeId(res.challengeId);
    setResendIn(30);
    setOtpNotice(
      `We sent a 6-digit code to your ${ch === "sms" ? "mobile number" : "email"} (expires in 5m).`
    );
  };

  const handleSubmit = async () => {
    setError(null);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (mode === "register" && !acceptedTerms && !otpChallengeId) {
      setError("Please accept the Terms & Privacy Policy to create an account.");
      return;
    }

    if (otpChallengeId) {
      const cleanCode = otpCode.replace(/\D/g, "");
      if (cleanCode.length !== 6) {
        setError("Enter all 6 digits of your verification code.");
        return;
      }
      setLoading(true);
      const res = await verifyOtp(otpChallengeId, cleanCode);
      setLoading(false);
      if (res.error || !res.user) {
        setError(res.error || "Invalid verification code.");
        return;
      }
      resetChallenge();
      onAuthChange(res.user);
      onClose();
      return;
    }

    if (usePassword) {
      const cleanEmail = sanitizeUserInput(identifier, 160).toLowerCase();
      if (!isValidEmail(cleanEmail)) {
        setError("Password sign-in requires a valid email address — or switch to SMS OTP.");
        return;
      }
      if (mode === "register") {
        const policyErr = checkPasswordPolicy(password);
        if (policyErr) {
          setError(policyErr);
          return;
        }
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }
      } else if (!password) {
        setError("Enter your password.");
        return;
      }

      setLoading(true);
      const res =
        mode === "register"
          ? await authRegister(
              sanitizeUserInput(name, 80) || "Traveler",
              cleanEmail,
              password,
              sanitizeUserInput(homeCity, 60) || "Ahmedabad"
            )
          : await authLogin(cleanEmail, password);
      setLoading(false);
      if (res.error || !res.user) {
        setError(res.error || "Authentication failed.");
        return;
      }
      setPassword("");
      setConfirmPassword("");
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

  const handleSignOut = async () => {
    setLoading(true);
    await authLogout();
    setLoading(false);
    onAuthChange(null);
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    await onManualSync();
    setSyncing(false);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.sheet}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 28 }}
          >
            {/* Editorial Destination Hero Header (Mirrors Web AuthModal Left Panel) */}
            {!user ? (
              <View style={styles.heroWrap}>
                <ImageBackground source={heroPhoto ?? undefined} style={styles.heroImg}>
                  <LinearGradient
                    colors={["rgba(7,21,36,0.45)", "rgba(7,21,36,0.68)", C.bg]}
                    style={styles.heroScrim}
                  >
                    <View style={styles.heroTop}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        <BrandMark size={30} />
                        <Text style={styles.heroBrand}>
                          Trip<Text style={{ color: "#38BDF8" }}>Inside</Text>
                        </Text>
                      </View>
                      <Pressable onPress={onClose} style={styles.heroClose} accessibilityLabel="Close sign-in">
                        <Ionicons name="close" size={20} color="#FFFFFF" />
                      </Pressable>
                    </View>
                    <View style={{ gap: 6 }}>
                      <View style={styles.heroBadge}>
                        <Ionicons name="sparkles" size={11} color="#FBBF24" />
                        <Text style={styles.heroBadgeTxt}>ONE CALM TRAVEL ATLAS</Text>
                      </View>
                      <Text style={styles.heroTitle}>
                        Sync every trip, passport alert &amp; Plan B across devices.
                      </Text>
                      <View style={styles.trustRow}>
                        <Text style={styles.trustItem}>✓ PBKDF2-SHA256</Text>
                        <Text style={styles.trustItem}>✓ Keystore Vault</Text>
                        <Text style={styles.trustItem}>✓ Delete anytime</Text>
                      </View>
                    </View>
                  </LinearGradient>
                </ImageBackground>
              </View>
            ) : (
              <View style={styles.accountHead}>
                <View>
                  <View style={styles.lockPill}>
                    <Ionicons name="lock-closed" size={11} color={C.cyan} />
                    <Text style={styles.lockPillTxt}>SECURE ACCOUNT</Text>
                  </View>
                  <Text style={styles.title}>Your TripInside Account</Text>
                </View>
                <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close account sheet">
                  <Ionicons name="close" size={20} color={C.text} />
                </Pressable>
              </View>
            )}

            <View style={styles.body}>
              {user ? (
                <View style={{ gap: 12 }}>
                  <View style={styles.userCard}>
                    <View style={styles.avatar}>
                      <Ionicons name="person" size={20} color={C.onAccent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.userName} numberOfLines={1}>{user.name}</Text>
                      <Text style={styles.userEmail} numberOfLines={1}>{user.email}</Text>
                    </View>
                    <View style={styles.syncedPill}>
                      <Ionicons name="cloud-done" size={12} color={C.emerald} />
                      <Text style={styles.syncedTxt}>Synced</Text>
                    </View>
                  </View>

                  <View style={styles.syncCard}>
                    <View style={styles.syncRow}>
                      <Text style={styles.syncLbl}>Cloud Sync Status</Text>
                      <Text style={[styles.syncVal, { color: pendingCount > 0 ? C.amber : C.emerald }]}>
                        {syncing ? "Syncing…" : pendingCount > 0 ? `${pendingCount} queued` : "Up to date"}
                      </Text>
                    </View>
                    {lastSyncedAt ? (
                      <Text style={styles.syncMeta}>
                        Last synced: {new Date(lastSyncedAt).toLocaleTimeString()}
                      </Text>
                    ) : null}
                  </View>

                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable onPress={() => void handleSyncNow()} style={[styles.primaryBtn, { flex: 1 }]}>
                      {syncing ? (
                        <ActivityIndicator size="small" color={C.onAccent} />
                      ) : (
                        <Ionicons name="sync" size={16} color={C.onAccent} />
                      )}
                      <Text style={styles.primaryBtnTxt}>Sync Now</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handleSignOut()}
                      disabled={loading}
                      style={styles.signOutBtn}
                    >
                      <Ionicons name="log-out-outline" size={16} color={C.coral} />
                      <Text style={styles.signOutTxt}>Sign Out</Text>
                    </Pressable>
                  </View>

                  <Pressable
                    onPress={() => {
                      onClose();
                      onOpenSecuritySettings();
                    }}
                    style={styles.secLinkBtn}
                  >
                    <Ionicons name="shield-checkmark-outline" size={16} color={C.cyan} />
                    <Text style={styles.secLinkTxt}>Cloud, Active Devices &amp; Security Settings →</Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <View style={styles.titleRow}>
                    <Text style={styles.formHeading}>
                      {mode === "register" ? "Create Account" : "Welcome back"}
                    </Text>
                    {health ? (
                      <Pressable
                        onPress={() => {
                          onClose();
                          onOpenSecuritySettings();
                        }}
                        style={[
                          styles.serverChip,
                          { borderColor: health.ok ? `${C.emerald}55` : `${C.amber}55`, backgroundColor: health.ok ? C.emeraldSoft : C.amberSoft },
                        ]}
                        accessibilityLabel="Open server settings"
                      >
                        <View style={[styles.serverDot, { backgroundColor: health.ok ? C.emerald : C.amber }]} />
                        <Text style={[styles.serverChipTxt, { color: health.ok ? C.emerald : C.amber }]}>
                          {health.ok ? "Live" : "Offline"}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {/* 2×2 Social OAuth Grid (Google, Meta, Apple, Microsoft) */}
                  <View style={styles.oauthGrid}>
                    <Pressable onPress={() => void handleOAuthClick("google")} style={styles.oauthBtn}>
                      <GoogleIcon />
                      <Text style={styles.oauthTxt}>Google</Text>
                      {!providers.google ? <Text style={styles.setupTag}>Setup</Text> : null}
                    </Pressable>
                    <Pressable
                      onPress={() => void handleOAuthClick("meta")}
                      style={[styles.oauthBtn, { borderColor: "rgba(24,119,242,0.32)", backgroundColor: "rgba(24,119,242,0.09)" }]}
                    >
                      <MetaIcon color="#1877F2" />
                      <Text style={[styles.oauthTxt, { color: isDark ? "#60A5FA" : "#145DB8" }]}>Meta</Text>
                      {!providers.meta ? <Text style={styles.setupTag}>Setup</Text> : null}
                    </Pressable>
                    <Pressable
                      onPress={() => void handleOAuthClick("apple")}
                      style={[styles.oauthBtn, { backgroundColor: isDark ? "#FFFFFF" : "#0F172A", borderColor: isDark ? "#FFFFFF" : "#0F172A" }]}
                    >
                      <AppleIcon color={isDark ? "#0F172A" : "#FFFFFF"} />
                      <Text style={[styles.oauthTxt, { color: isDark ? "#0F172A" : "#FFFFFF" }]}>Apple</Text>
                      {!providers.apple ? (
                        <Text style={[styles.setupTag, { color: isDark ? "#475569" : "#CBD5E1", backgroundColor: isDark ? "#E2E8F0" : "rgba(255,255,255,0.16)" }]}>
                          Setup
                        </Text>
                      ) : null}
                    </Pressable>
                    <Pressable onPress={() => void handleOAuthClick("microsoft")} style={styles.oauthBtn}>
                      <MicrosoftIcon />
                      <Text style={styles.oauthTxt}>Microsoft</Text>
                      {!providers.microsoft ? <Text style={styles.setupTag}>Setup</Text> : null}
                    </Pressable>
                  </View>

                  <View style={styles.divider}>
                    <View style={styles.divLine} />
                    <Text style={styles.divTxt}>OR</Text>
                    <View style={styles.divLine} />
                  </View>

                  {/* Segmented Mode Toggle */}
                  <View style={styles.segWrap}>
                    {(["login", "register"] as const).map((m) => (
                      <Pressable
                        key={m}
                        onPress={() => {
                          setMode(m);
                          resetChallenge();
                        }}
                        style={[styles.segBtn, mode === m && styles.segBtnOn]}
                      >
                        <Text style={[styles.segTxt, mode === m && styles.segTxtOn]}>
                          {m === "login" ? "Sign In" : "Create Account"}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  {mode === "register" && !otpChallengeId ? (
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={styles.lbl}>Full Name</Text>
                        <TextInput
                          value={name}
                          onChangeText={setName}
                          placeholder="Jay Patel"
                          placeholderTextColor={C.textMuted}
                          style={styles.input}
                        />
                      </View>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={styles.lbl}>Home City</Text>
                        <TextInput
                          value={homeCity}
                          onChangeText={setHomeCity}
                          placeholder="Ahmedabad"
                          placeholderTextColor={C.textMuted}
                          style={styles.input}
                        />
                      </View>
                    </View>
                  ) : null}

                  {/* Smart Auto-Detect Email or Mobile Input */}
                  <View style={{ gap: 4 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={styles.lbl}>Email or Mobile Number</Text>
                      {detected ? (
                        <View style={styles.detectPill}>
                          <Text style={styles.detectTxt}>
                            {detected === "sms" ? "SMS OTP" : "Email"}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      {detected === "sms" && !identifier.trim().startsWith("+") ? (
                        <Pressable
                          disabled={Boolean(otpChallengeId)}
                          onPress={() => setCcPickerOpen((v) => !v)}
                          style={styles.ccBtn}
                        >
                          <Text style={styles.ccTxt}>{countryCode}</Text>
                          <Ionicons name="chevron-down" size={12} color={C.textMuted} />
                        </Pressable>
                      ) : null}
                      <TextInput
                        value={identifier}
                        editable={!otpChallengeId}
                        onChangeText={setIdentifier}
                        autoCapitalize="none"
                        keyboardType="email-address"
                        placeholder="you@example.com or 9876543210"
                        placeholderTextColor={C.textMuted}
                        style={[styles.input, { flex: 1 }, Boolean(otpChallengeId) && { opacity: 0.6 }]}
                      />
                    </View>
                    {ccPickerOpen ? (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingTop: 4 }}>
                        {COUNTRY_CODES.map((cc) => (
                          <Pressable
                            key={cc.code}
                            onPress={() => {
                              setCountryCode(cc.code);
                              setCcPickerOpen(false);
                            }}
                            style={[styles.ccChip, countryCode === cc.code && { borderColor: C.cyan, backgroundColor: C.cyanSoft }]}
                          >
                            <Text style={[styles.ccChipTxt, countryCode === cc.code && { color: C.cyan }]}>{cc.label}</Text>
                          </Pressable>
                        ))}
                      </ScrollView>
                    ) : null}
                  </View>

                  {/* Password + Show/Hide + Confirm Password + Strength Meter */}
                  {usePassword && !otpChallengeId ? (
                    <View style={{ gap: 10 }}>
                      <View style={{ gap: 4 }}>
                        <Text style={styles.lbl}>
                          Password{mode === "register" ? " (8+ chars, A–Z, a–z, 0–9)" : ""}
                        </Text>
                        <View style={styles.pwdWrap}>
                          <TextInput
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry={!showPwd}
                            placeholder="••••••••"
                            placeholderTextColor={C.textMuted}
                            style={[styles.input, { flex: 1, borderWidth: 0, backgroundColor: "transparent" }]}
                          />
                          <Pressable
                            onPress={() => setShowPwd((v) => !v)}
                            hitSlop={10}
                            accessibilityLabel={showPwd ? "Hide password" : "Show password"}
                            style={{ paddingRight: 12 }}
                          >
                            <Ionicons name={showPwd ? "eye-off-outline" : "eye-outline"} size={18} color={C.textMuted} />
                          </Pressable>
                        </View>
                      </View>
                      {mode === "register" ? (
                        <>
                          <View style={{ gap: 4 }}>
                            <Text style={styles.lbl}>Confirm Password</Text>
                            <TextInput
                              value={confirmPassword}
                              onChangeText={setConfirmPassword}
                              secureTextEntry={!showPwd}
                              placeholder="Re-enter password"
                              placeholderTextColor={C.textMuted}
                              style={styles.input}
                            />
                          </View>
                          {password.length > 0 ? (
                            <View style={{ gap: 5 }}>
                              <View style={styles.strengthRow}>
                                {[1, 2, 3, 4].map((seg) => (
                                  <View
                                    key={seg}
                                    style={[
                                      styles.strengthSeg,
                                      { backgroundColor: pwStrength.score >= seg ? pwColor : C.surface2 },
                                    ]}
                                  />
                                ))}
                              </View>
                              <Text style={[styles.hintTxt, { color: pwColor, fontWeight: "700" }]}>
                                Strength: {pwStrength.label}
                              </Text>
                            </View>
                          ) : null}
                        </>
                      ) : null}
                    </View>
                  ) : null}

                  {/* Interactive 6-Box Visual OTP Input */}
                  {otpChallengeId ? (
                    <View style={{ gap: 6 }}>
                      <Text style={styles.lbl}>
                        6-Digit Code ({otpChannel === "sms" ? "SMS" : "Email"})
                      </Text>
                      <Pressable
                        onPress={() => otpInputRef.current?.focus()}
                        style={styles.otpBoxesRow}
                        accessibilityLabel="Enter 6-digit verification code"
                      >
                        {[0, 1, 2, 3, 4, 5].map((idx) => {
                          const digit = otpCode[idx] || "";
                          const isFocused = otpCode.length === idx || (otpCode.length === 6 && idx === 5);
                          return (
                            <View
                              key={idx}
                              style={[
                                styles.otpBox,
                                digit ? styles.otpBoxFilled : null,
                                isFocused ? styles.otpBoxActive : null,
                              ]}
                            >
                              <Text style={styles.otpBoxTxt}>{digit || "–"}</Text>
                            </View>
                          );
                        })}
                        <TextInput
                          ref={otpInputRef}
                          value={otpCode}
                          onChangeText={(t) => setOtpCode(t.replace(/\D/g, "").slice(0, 6))}
                          keyboardType="number-pad"
                          textContentType="oneTimeCode"
                          autoComplete="sms-otp"
                          maxLength={6}
                          autoFocus
                          style={styles.otpHiddenInput}
                        />
                      </Pressable>
                    </View>
                  ) : null}

                  {/* Remember Me & Forgot Password */}
                  {!otpChallengeId ? (
                    <View style={styles.checkRow}>
                      <Pressable onPress={() => setRememberMe((v) => !v)} style={styles.checkPress}>
                        <Ionicons
                          name={rememberMe ? "checkbox" : "square-outline"}
                          size={18}
                          color={rememberMe ? C.cyan : C.textMuted}
                        />
                        <Text style={styles.hintTxt}>Keep me signed in</Text>
                      </Pressable>
                      {usePassword && mode === "login" ? (
                        <Pressable
                          onPress={() => {
                            setUsePassword(false);
                            setError(null);
                          }}
                        >
                          <Text style={styles.linkTxt}>Forgot? Use OTP</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}

                  {mode === "register" && !otpChallengeId ? (
                    <Pressable onPress={() => setAcceptedTerms((v) => !v)} style={styles.checkPress}>
                      <Ionicons
                        name={acceptedTerms ? "checkbox" : "square-outline"}
                        size={18}
                        color={acceptedTerms ? C.cyan : C.textMuted}
                      />
                      <Text style={[styles.hintTxt, { flex: 1 }]}>
                        I accept TripInside’s Terms of Service and Privacy Policy.
                      </Text>
                    </Pressable>
                  ) : null}

                  {otpNotice ? (
                    <View style={styles.okBanner}>
                      <Text style={styles.okTxt}>{otpNotice}</Text>
                    </View>
                  ) : null}

                  {error ? (
                    <View style={styles.errBanner}>
                      <Text style={styles.errTxt}>{error}</Text>
                    </View>
                  ) : null}

                  <Pressable
                    onPress={() => void handleSubmit()}
                    disabled={loading}
                    style={[styles.primaryBtn, loading && { opacity: 0.65 }]}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color={C.onAccent} />
                    ) : (
                      <Ionicons name="shield-checkmark" size={17} color={C.onAccent} />
                    )}
                    <Text style={styles.primaryBtnTxt}>
                      {loading
                        ? "Processing…"
                        : otpChallengeId
                          ? mode === "register"
                            ? "Verify & Create Account"
                            : "Verify & Sign In"
                          : usePassword
                            ? mode === "register"
                              ? "Create Account"
                              : "Sign In"
                            : detected === "sms"
                              ? "Send SMS OTP"
                              : detected === "email"
                                ? "Send Email OTP"
                                : "Continue with OTP"}
                    </Text>
                  </Pressable>

                  {/* Footer Actions (exact mirror of Web AuthModal) */}
                  <View style={styles.footRow}>
                    {otpChallengeId ? (
                      <>
                        <Pressable onPress={resetChallenge}>
                          <Text style={styles.footLink}>Change email / mobile</Text>
                        </Pressable>
                        <Pressable
                          disabled={resendIn > 0 || loading}
                          onPress={() => void sendOtpNow(otpChannel)}
                        >
                          <Text style={[styles.linkTxt, resendIn > 0 && { color: C.textMuted }]}>
                            {resendIn > 0 ? `Resend OTP in ${resendIn}s` : "Resend OTP"}
                          </Text>
                        </Pressable>
                      </>
                    ) : (
                      <>
                        <Pressable
                          onPress={() => {
                            setUsePassword((v) => !v);
                            setError(null);
                          }}
                        >
                          <Text style={styles.footLink}>
                            {usePassword ? "Use 6-digit OTP instead" : "Use password instead"}
                          </Text>
                        </Pressable>
                        <Pressable onPress={onClose}>
                          <Text style={styles.footLink}>Continue as Guest →</Text>
                        </Pressable>
                      </>
                    )}
                  </View>
                </>
              )}
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (C: ThemePalette, isDark: boolean) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.68)", justifyContent: "flex-end" },
    sheet: {
      maxHeight: "95%",
      backgroundColor: C.bg,
      borderTopLeftRadius: RADIUS.r24,
      borderTopRightRadius: RADIUS.r24,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: C.border,
    },
    titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    serverChip: {
      flexDirection: "row", alignItems: "center", gap: 5,
      paddingHorizontal: 9, paddingVertical: 4, borderRadius: RADIUS.full, borderWidth: 1,
    },
    serverDot: { width: 6, height: 6, borderRadius: 3 },
    serverChipTxt: { ...MONO, fontSize: 10, fontWeight: "700" },
    otpBoxesRow: { position: "relative", flexDirection: "row", gap: 7, justifyContent: "space-between" },
    otpBox: {
      flex: 1, height: 52, borderRadius: RADIUS.r12, alignItems: "center", justifyContent: "center",
      backgroundColor: C.surface, borderWidth: 1.5, borderColor: C.border,
    },
    otpBoxFilled: { borderColor: C.borderStrong, backgroundColor: C.cyanSoft },
    otpBoxActive: { borderColor: C.cyan },
    otpBoxTxt: { ...MONO, fontSize: 22, fontWeight: "700", color: C.text },
    otpHiddenInput: {
      position: "absolute", inset: 0, opacity: 0.01, color: "transparent",
    },
    heroWrap: { height: 178, width: "100%" },
    heroImg: { flex: 1 },
    heroScrim: { flex: 1, padding: 16, justifyContent: "space-between" },
    heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    heroBrand: { fontSize: 18, fontWeight: "700", color: "#FFFFFF" },
    heroClose: {
      width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center",
      backgroundColor: "rgba(0,0,0,0.45)", borderWidth: 1, borderColor: "rgba(255,255,255,0.22)",
    },
    heroBadge: {
      flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start",
      paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full,
      backgroundColor: "rgba(255,255,255,0.16)",
    },
    heroBadgeTxt: { ...MONO, fontSize: 9, fontWeight: "700", color: "#FDE68A", letterSpacing: 0.7 },
    heroTitle: { fontSize: 19, lineHeight: 24, fontWeight: "700", color: "#FFFFFF" },
    trustRow: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
    trustItem: { fontSize: 11, color: "#E2E8F0", fontWeight: "600" },
    accountHead: {
      flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between",
      paddingHorizontal: 18, paddingTop: 18, paddingBottom: 6,
    },
    lockPill: {
      flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start",
      paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, backgroundColor: C.cyanSoft,
    },
    lockPillTxt: { ...MONO, fontSize: 9, fontWeight: "700", color: C.cyan, letterSpacing: 0.8 },
    title: { fontSize: 22, fontWeight: "700", color: C.text, marginTop: 6 },
    closeBtn: {
      width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center",
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    body: { paddingHorizontal: 18, paddingTop: 10, gap: 12 },
    formHeading: { fontSize: 21, fontWeight: "700", color: C.text },
    oauthGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    oauthBtn: {
      width: "48.6%", height: 44, borderRadius: RADIUS.r12,
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    oauthTxt: { fontSize: 12, fontWeight: "700", color: C.text },
    setupTag: {
      fontSize: 9, fontWeight: "700", color: C.textMuted,
      backgroundColor: C.surface2, paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 4,
    },
    divider: { flexDirection: "row", alignItems: "center", gap: 10 },
    divLine: { flex: 1, height: 1, backgroundColor: C.border },
    divTxt: { ...MONO, fontSize: 10, color: C.textMuted, fontWeight: "700" },
    segWrap: {
      flexDirection: "row", gap: 4, padding: 4, borderRadius: RADIUS.r12,
      backgroundColor: C.surface2,
    },
    segBtn: { flex: 1, height: 36, borderRadius: RADIUS.r8, alignItems: "center", justifyContent: "center" },
    segBtnOn: { backgroundColor: isDark ? C.surface : "#FFFFFF", borderWidth: 1, borderColor: C.border },
    segTxt: { fontSize: 12, fontWeight: "700", color: C.textMuted },
    segTxtOn: { color: C.text },
    lbl: { fontSize: 12, fontWeight: "700", color: C.text },
    detectPill: {
      paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.r4, backgroundColor: C.cyanSoft,
    },
    detectTxt: { ...MONO, fontSize: 9.5, fontWeight: "700", color: C.cyan },
    input: {
      height: 44, borderRadius: RADIUS.r12, paddingHorizontal: 12,
      backgroundColor: C.surface, color: C.text, fontSize: 14,
      borderWidth: 1, borderColor: C.border,
    },
    pwdWrap: {
      flexDirection: "row", alignItems: "center", height: 44, borderRadius: RADIUS.r12,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    ccBtn: {
      flexDirection: "row", alignItems: "center", gap: 4, height: 44,
      paddingHorizontal: 10, borderRadius: RADIUS.r12,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    ccTxt: { ...MONO, fontSize: 12, fontWeight: "700", color: C.text },
    ccChip: {
      paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.full,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    ccChipTxt: { ...MONO, fontSize: 11, fontWeight: "700", color: C.textSub },
    otpInput: {
      height: 50, borderRadius: RADIUS.r12, borderWidth: 1.5, borderColor: C.cyan,
      backgroundColor: C.surface, color: C.text, textAlign: "center",
      ...MONO, fontSize: 22, fontWeight: "700", letterSpacing: 10,
    },
    strengthRow: { flexDirection: "row", gap: 6 },
    strengthSeg: { flex: 1, height: 5, borderRadius: 3 },
    checkRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    checkPress: { flexDirection: "row", alignItems: "center", gap: 7 },
    hintTxt: { fontSize: 12, color: C.textSub },
    linkTxt: { fontSize: 12, fontWeight: "700", color: C.cyan },
    okBanner: {
      borderRadius: RADIUS.r8, padding: 10,
      backgroundColor: C.emeraldSoft, borderWidth: 1, borderColor: `${C.emerald}55`,
    },
    okTxt: { fontSize: 12, color: C.emerald, fontWeight: "600" },
    errBanner: {
      borderRadius: RADIUS.r8, padding: 10,
      backgroundColor: C.coralSoft, borderWidth: 1, borderColor: `${C.coral}55`,
    },
    errTxt: { fontSize: 12, color: C.coral, fontWeight: "600" },
    primaryBtn: {
      height: 46, borderRadius: RADIUS.r12, backgroundColor: C.cyan,
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    },
    primaryBtnTxt: { fontSize: 14, fontWeight: "700", color: C.onAccent },
    footRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 2 },
    footLink: { fontSize: 12, fontWeight: "700", color: C.textSub },
    userCard: {
      flexDirection: "row", alignItems: "center", gap: 12,
      padding: 14, borderRadius: RADIUS.r16, backgroundColor: C.surface,
      borderWidth: 1, borderColor: C.border,
    },
    avatar: {
      width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center",
      backgroundColor: C.cyan,
    },
    userName: { fontSize: 16, fontWeight: "700", color: C.text },
    userEmail: { fontSize: 12, color: C.textSub, marginTop: 1 },
    syncedPill: {
      flexDirection: "row", alignItems: "center", gap: 4,
      paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.full,
      backgroundColor: C.emeraldSoft,
    },
    syncedTxt: { fontSize: 10, fontWeight: "700", color: C.emerald },
    syncCard: {
      padding: 14, borderRadius: RADIUS.r12, backgroundColor: C.surface,
      borderWidth: 1, borderColor: C.border, gap: 4,
    },
    syncRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    syncLbl: { fontSize: 13, fontWeight: "700", color: C.text },
    syncVal: { fontSize: 12, fontWeight: "700" },
    syncMeta: { fontSize: 11, color: C.textMuted },
    signOutBtn: {
      height: 46, paddingHorizontal: 16, borderRadius: RADIUS.r12,
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
      backgroundColor: C.coralSoft, borderWidth: 1, borderColor: `${C.coral}55`,
    },
    signOutTxt: { fontSize: 13, fontWeight: "700", color: C.coral },
    secLinkBtn: {
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
      paddingVertical: 12, borderRadius: RADIUS.r12,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.borderStrong,
    },
    secLinkTxt: { fontSize: 12, fontWeight: "700", color: C.cyan },
  });
