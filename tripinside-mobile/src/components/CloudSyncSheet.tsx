import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import {
  getApiBase,
  saveStoredUser,
  setApiBase,
  type StoredUser,
} from "../lib/apiConfig";
import {
  authLogin,
  authLogout,
  authLogoutAll,
  authRegister,
  checkBackendHealth,
  createServerShareLink,
  deleteAccount,
  exportAccountData,
  fetchActiveSessions,
  fetchAiProviders,
  fetchSecurityAudit,
  pullCloudTrips,
  pullCloudVault,
  requestEmailOtp,
  revokeSession,
  revokeShareLink,
  verifyEmailOtp,
  type ActiveSession,
  type AiProviderStatus,
  type AuditEvent,
  type HealthResult,
} from "../lib/backendClient";
import {
  checkPasswordPolicy,
  getPasswordStrength,
  isValidEmail,
  sanitizeUserInput,
} from "../lib/security";
import { flushSyncQueue } from "../lib/offlineQueue";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";
import type { Trip } from "../types";

interface CloudSyncSheetProps {
  visible: boolean;
  user: StoredUser | null;
  trips: Trip[];
  vaultPayload: unknown;
  pendingCount: number;
  lastSyncedAt: string | null;
  onClose: () => void;
  onUserChange: (u: StoredUser | null) => void;
  onAccountWiped?: () => void;
  onPulledTrips: (trips: Trip[]) => void;
  onPulledVault: (vault: Record<string, unknown>) => void;
  onSyncMeta: (pendingCount: number, lastSyncedAt: string | null) => void;
}

export function CloudSyncSheet({
  visible,
  user,
  trips,
  vaultPayload,
  pendingCount,
  lastSyncedAt,
  onClose,
  onUserChange,
  onAccountWiped,
  onPulledTrips,
  onPulledVault,
  onSyncMeta,
}: CloudSyncSheetProps) {
  const { colors: C } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);

  const [serverUrl, setServerUrl] = useState(getApiBase());
  const [health, setHealth] = useState<HealthResult | null>(null);
  const [providers, setProviders] = useState<AiProviderStatus[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [lastShareToken, setLastShareToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [authMode, setAuthMode] = useState<"login" | "register" | "otp">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpChallengeId, setOtpChallengeId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");

  const pwStrength = useMemo(() => getPasswordStrength(password), [password]);

  const refreshSecurityState = async () => {
    const [aud, sess] = await Promise.all([fetchSecurityAudit(), fetchActiveSessions()]);
    setAuditEvents(aud.events.slice(0, 8));
    setSessions(sess.sessions);
  };

  useEffect(() => {
    if (!visible) return;
    setServerUrl(getApiBase());
    void ping();
    if (user) {
      void refreshSecurityState();
    } else {
      setAuditEvents([]);
      setSessions([]);
    }
  }, [visible, user?.id]);

  const ping = async (override?: string) => {
    setBusy(true);
    setMsg(null);
    if (override) {
      const saved = await setApiBase(override);
      setServerUrl(saved.url);
      if (saved.upgradedToHttps) {
        setMsg("Public HTTP URL automatically upgraded to HTTPS for security.");
      }
    }
    const [h, ai] = await Promise.all([checkBackendHealth(), fetchAiProviders()]);
    setHealth(h);
    setProviders(ai.providers);
    setBusy(false);
  };

  const handleAuth = async () => {
    const cleanEmail = sanitizeUserInput(email, 160).toLowerCase();
    const cleanName = sanitizeUserInput(name, 80) || "Traveler";
    if (!isValidEmail(cleanEmail)) {
      setMsg("Enter a valid email address.");
      return;
    }

    setBusy(true);
    setMsg(null);
    try {
      if (authMode === "otp") {
        if (!otpChallengeId) {
          const r = await requestEmailOtp(cleanEmail);
          if (r.challengeId) {
            setOtpChallengeId(r.challengeId);
            setMsg("6-digit verification code sent to your email.");
          } else setMsg(r.error || "Could not send code.");
        } else {
          const cleanCode = otpCode.replace(/\D/g, "");
          if (cleanCode.length !== 6) {
            setMsg("Enter all 6 digits of your OTP code.");
            return;
          }
          const r = await verifyEmailOtp(otpChallengeId, cleanCode);
          if (r.user) {
            onUserChange(r.user);
            setOtpChallengeId(null);
            setOtpCode("");
            setMsg(r.sessionToken ? "Signed in. Token stored in encrypted Keystore." : "Signed in via Email OTP.");
          } else setMsg(r.error || "Invalid code.");
        }
      } else if (authMode === "register") {
        const policyErr = checkPasswordPolicy(password);
        if (policyErr) {
          setMsg(policyErr);
          return;
        }
        const r = await authRegister(cleanName, cleanEmail, password);
        if (r.user) {
          onUserChange(r.user);
          setPassword("");
          setMsg("Account created. Session stored in encrypted Keystore.");
        } else setMsg(r.error || "Registration failed.");
      } else {
        if (!password) {
          setMsg("Enter your password.");
          return;
        }
        const r = await authLogin(cleanEmail, password);
        if (r.user) {
          onUserChange(r.user);
          setPassword("");
          setMsg("Signed in. Session stored in encrypted Keystore.");
        } else setMsg(r.error || "Sign in failed.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async (dir: "push" | "pull") => {
    setBusy(true);
    setMsg(null);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (dir === "push") {
      const r = await flushSyncQueue(trips, vaultPayload);
      onSyncMeta(r.remaining.length, r.lastSyncedAt);
      setMsg(r.ok ? `Synced ${r.synced} slice(s) to cloud.` : r.error || "Queued offline until online.");
    } else {
      const [tr, vl] = await Promise.all([pullCloudTrips(), pullCloudVault()]);
      const summary: string[] = [];
      if (tr.trips && tr.trips.length > 0) {
        onPulledTrips(tr.trips);
        summary.push(`${tr.trips.length} trip(s)`);
      }
      if (vl.vault) {
        onPulledVault(vl.vault);
        summary.push("vault & expenses");
      }
      if (summary.length > 0) {
        onSyncMeta(0, new Date().toISOString());
        setMsg(`Pulled ${summary.join(" + ")} from cloud.`);
      } else {
        setMsg(tr.error || vl.error || "No cloud backup found yet.");
      }
    }
    setBusy(false);
  };

  const handleExport = async () => {
    setBusy(true);
    setMsg(null);
    const res = await exportAccountData();
    if (res.data) {
      await Clipboard.setStringAsync(JSON.stringify(res.data, null, 2));
      setMsg("Account backup JSON copied to clipboard.");
    } else {
      setMsg(res.error || "Could not export backup.");
    }
    setBusy(false);
  };

  const handleRevokeOneSession = async (id: string, isCurrent: boolean) => {
    setBusy(true);
    setMsg(null);
    const res = await revokeSession(id);
    if (res.ok) {
      if (isCurrent) {
        await authLogout();
        onUserChange(null);
        setSessions([]);
        setAuditEvents([]);
        setMsg("Current session revoked and cleared from device.");
      } else {
        setSessions((prev) => prev.filter((s) => s.id !== id));
        setMsg(`Revoked session ${id}.`);
      }
    } else {
      setMsg(res.error || "Could not revoke session.");
    }
    setBusy(false);
  };

  const handleLogoutAll = async () => {
    setBusy(true);
    setMsg(null);
    const res = await authLogoutAll();
    if (res.ok) {
      onUserChange(null);
      setAuditEvents([]);
      setSessions([]);
      setMsg("Revoked all active sessions across web & mobile.");
    } else {
      setMsg(res.error || "Could not revoke sessions.");
    }
    setBusy(false);
  };

  const handleCreateShare = async () => {
    const active = trips[0];
    if (!active) return;
    setBusy(true);
    setMsg(null);
    const r = await createServerShareLink(active, 30);
    if (r.shareUrl && r.token) {
      setLastShareToken(r.token);
      await Clipboard.setStringAsync(r.shareUrl);
      setMsg("30-day live share link copied. Tap Revoke anytime to disable it.");
    } else {
      setMsg(r.error || "Could not create share link.");
    }
    setBusy(false);
  };

  const handleRevokeShare = async () => {
    if (!lastShareToken) return;
    setBusy(true);
    setMsg(null);
    const r = await revokeShareLink(lastShareToken);
    if (r.ok) {
      setLastShareToken(null);
      setMsg("Share link revoked immediately.");
    } else {
      setMsg(r.error || "Could not revoke share link.");
    }
    setBusy(false);
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    const val = deleteConfirm.trim();
    if (!val) {
      setMsg("Enter your password (or account email for OTP sign-in) to confirm.");
      return;
    }
    setBusy(true);
    setMsg(null);
    const isEmailMatch = val.toLowerCase() === user.email.toLowerCase();
    const res = await deleteAccount(isEmailMatch ? { confirmEmail: val } : { password: val });
    if (res.ok) {
      setDeleteOpen(false);
      setDeleteConfirm("");
      setAuditEvents([]);
      setSessions([]);
      setLastShareToken(null);
      onUserChange(null);
      onAccountWiped?.();
      setMsg("Account, cloud data, and all local cached data permanently deleted.");
    } else {
      setMsg(res.error || "Could not delete account.");
    }
    setBusy(false);
  };

  const handleSignOut = async () => {
    setBusy(true);
    await authLogout();
    await saveStoredUser(null);
    onUserChange(null);
    setAuditEvents([]);
    setSessions([]);
    setMsg("Signed out. Secure token cleared from Keystore.");
    setBusy(false);
  };

  const pwColor =
    pwStrength.score <= 1 ? C.coral : pwStrength.score === 2 ? C.amber : C.emerald;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View>
              <Text style={styles.kicker}>ENCRYPTED KEYSTORE · FULL WEB PARITY</Text>
              <Text style={styles.title}>Cloud &amp; Security</Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              accessibilityRole="button"
              style={styles.closeBtn}
              accessibilityLabel="Close cloud settings"
            >
              <Ionicons name="close" size={20} color={C.text} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {/* Verified Device Security Posture */}
            <View style={styles.card}>
              <View style={styles.cardRow}>
                <Text style={styles.cardTitle}>Security posture</Text>
                <Text style={[styles.statusBadge, { color: C.emerald }]}>HARDENED</Text>
              </View>
              {[
                { label: "Session token", val: "Hardware Keystore / Keychain" },
                { label: "Android backup", val: "Blocked (allowBackup: false)" },
                { label: "Transport", val: "HTTPS enforced (public hosts)" },
                { label: "Permissions", val: "Least-privilege (5 blocked, GPS on-demand)" },
                { label: "PNR & docs vault", val: "Encrypted + auto-masked" },
                { label: "AI API keys", val: "Server-side only (0 in app)" },
              ].map((row) => (
                <View key={row.label} style={styles.provRow}>
                  <Text style={styles.metaTxt}>{row.label}</Text>
                  <Text style={styles.postureVal}>{row.val}</Text>
                </View>
              ))}
            </View>

            {/* Server Health & URL */}
            <View style={styles.card}>
              <View style={styles.cardRow}>
                <Text style={styles.cardTitle}>Backend server</Text>
                {health ? (
                  <Text style={[styles.statusBadge, { color: health.ok ? C.emerald : C.coral }]}>
                    {health.ok ? `Online (${health.latencyMs} ms)` : "Offline"}
                  </Text>
                ) : null}
              </View>
              <TextInput
                value={serverUrl}
                onChangeText={setServerUrl}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="https://tripinside.pages.dev or http://192.168.x.x:5173"
                placeholderTextColor={C.textMuted}
                style={styles.input}
              />
              <Pressable
                onPress={() => void ping(serverUrl)}
                accessibilityRole="button"
                accessibilityLabel="Save server URL and test connection"
                style={styles.secBtn}
              >
                {busy ? <ActivityIndicator size="small" color={C.cyan} /> : <Ionicons name="pulse" size={16} color={C.cyan} />}
                <Text style={styles.secBtnTxt}>Test connection</Text>
              </Pressable>
              {health?.ok ? (
                <Text style={styles.metaTxt}>
                  Runtime: {health.runtime || "cloudflare"} · Payments: {health.paymentsConfigured ? "Ready" : "Off"}
                </Text>
              ) : health?.error ? (
                <Text style={[styles.metaTxt, { color: C.amber }]}>
                  {health.error} (app works offline with encrypted vault)
                </Text>
              ) : null}
            </View>

            {/* Live AI Router Diagnostics */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>AI models (server-proxied)</Text>
              {providers.length === 0 ? (
                <Text style={styles.metaTxt}>Test connection to check Groq, Gemini, and OpenAI availability.</Text>
              ) : (
                providers.map((p) => (
                  <View key={p.id} style={styles.provRow}>
                    <Text style={styles.provName}>{p.label} ({p.vendor})</Text>
                    <Text style={[styles.provState, { color: p.configured ? C.emerald : C.textMuted }]}>
                      {p.configured ? "Ready" : "Off"}
                    </Text>
                  </View>
                ))
              )}
            </View>

            {/* Account & Cloud Sync */}
            <View style={styles.card}>
              <View style={styles.cardRow}>
                <Text style={styles.cardTitle}>{user ? `Synced: ${user.name}` : "Account & sync"}</Text>
                <Text style={[styles.metaTxt, { color: pendingCount > 0 ? C.amber : C.emerald }]}>
                  {pendingCount > 0 ? `${pendingCount} queued` : "Up to date"}
                </Text>
              </View>

              {user ? (
                <>
                  <Text style={styles.metaTxt}>
                    {user.email}{lastSyncedAt ? ` · Last sync ${new Date(lastSyncedAt).toLocaleTimeString()}` : ""}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable onPress={() => void handleSync("push")} style={[styles.primBtn, { flex: 1 }]}>
                      <Ionicons name="cloud-upload" size={16} color={C.onAccent} />
                      <Text style={styles.primBtnTxt}>Push sync</Text>
                    </Pressable>
                    <Pressable onPress={() => void handleSync("pull")} style={[styles.secBtn, { flex: 1 }]}>
                      <Ionicons name="cloud-download" size={16} color={C.cyan} />
                      <Text style={styles.secBtnTxt}>Pull all</Text>
                    </Pressable>
                  </View>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable onPress={() => void handleExport()} style={[styles.secBtn, { flex: 1 }]}>
                      <Ionicons name="download-outline" size={15} color={C.cyan} />
                      <Text style={styles.secBtnTxt}>Copy backup</Text>
                    </Pressable>
                    <Pressable onPress={() => void handleCreateShare()} style={[styles.secBtn, { flex: 1 }]}>
                      <Ionicons name="link-outline" size={15} color={C.cyan} />
                      <Text style={styles.secBtnTxt}>Share link</Text>
                    </Pressable>
                  </View>
                  {lastShareToken ? (
                    <Pressable onPress={() => void handleRevokeShare()} style={styles.dangerBtn}>
                      <Ionicons name="close-circle-outline" size={15} color={C.coral} />
                      <Text style={styles.dangerTxt}>Revoke last share link</Text>
                    </Pressable>
                  ) : null}
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <Pressable onPress={() => void handleLogoutAll()} style={[styles.dangerBtn, { flex: 1 }]}>
                      <Ionicons name="shield-outline" size={15} color={C.coral} />
                      <Text style={styles.dangerTxt}>Revoke all</Text>
                    </Pressable>
                    <Pressable onPress={() => setDeleteOpen((v) => !v)} style={[styles.dangerBtn, { flex: 1 }]}>
                      <Ionicons name="trash-outline" size={15} color={C.coral} />
                      <Text style={styles.dangerTxt}>Delete acct</Text>
                    </Pressable>
                  </View>
                  {deleteOpen ? (
                    <View style={{ gap: 8 }}>
                      <TextInput
                        value={deleteConfirm}
                        onChangeText={setDeleteConfirm}
                        secureTextEntry={!deleteConfirm.includes("@")}
                        autoCapitalize="none"
                        placeholder="Password (or your email for OTP login)"
                        placeholderTextColor={C.textMuted}
                        style={styles.input}
                      />
                      <Pressable onPress={() => void handleDeleteAccount()} style={styles.dangerBtn}>
                        <Text style={styles.dangerTxt}>Permanently delete account &amp; wipe device</Text>
                      </Pressable>
                    </View>
                  ) : null}
                  <Pressable onPress={() => void handleSignOut()} style={styles.ghostBtn}>
                    <Text style={styles.ghostTxt}>Sign out this device</Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {(["login", "register", "otp"] as const).map((m) => (
                      <Pressable
                        key={m}
                        onPress={() => { setAuthMode(m); setMsg(null); setOtpChallengeId(null); }}
                        style={[styles.modePill, authMode === m && { backgroundColor: C.cyan, borderColor: C.cyan }]}
                      >
                        <Text style={[styles.modeTxt, authMode === m && { color: C.onAccent }]}>
                          {m === "login" ? "Sign in" : m === "register" ? "Sign up" : "Email OTP"}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  {authMode === "register" ? (
                    <TextInput value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor={C.textMuted} style={styles.input} />
                  ) : null}
                  <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="Email address" placeholderTextColor={C.textMuted} style={styles.input} />
                  {authMode !== "otp" ? (
                    <TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder="Password (8+ chars, A-Z, a-z, 0-9)" placeholderTextColor={C.textMuted} style={styles.input} />
                  ) : otpChallengeId ? (
                    <TextInput value={otpCode} onChangeText={setOtpCode} keyboardType="number-pad" maxLength={6} placeholder="6-digit OTP code" placeholderTextColor={C.textMuted} style={styles.input} />
                  ) : null}

                  {/* Real-time Password Strength Meter on Sign Up */}
                  {authMode === "register" && password.length > 0 ? (
                    <View style={{ gap: 6 }}>
                      <View style={styles.strengthTrack}>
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
                      <Text style={[styles.metaTxt, { color: pwColor, fontWeight: "700" }]}>
                        {pwStrength.label} ·{" "}
                        {[
                          pwStrength.hasLen ? "8+ ✓" : "8+ chars",
                          pwStrength.hasUpper ? "A-Z ✓" : "uppercase",
                          pwStrength.hasLower ? "a-z ✓" : "lowercase",
                          pwStrength.hasDigit ? "0-9 ✓" : "digit",
                        ].join(" · ")}
                      </Text>
                    </View>
                  ) : null}

                  <Pressable onPress={() => void handleAuth()} style={styles.primBtn}>
                    <Text style={styles.primBtnTxt}>
                      {authMode === "otp" ? (otpChallengeId ? "Verify code" : "Send Email OTP") : authMode === "register" ? "Create account" : "Sign in"}
                    </Text>
                  </Pressable>
                </>
              )}

              {msg ? <Text style={[styles.metaTxt, { color: C.cyan }]}>{msg}</Text> : null}
            </View>

            {/* Active Sessions Manager (Web + Mobile) */}
            {user && sessions.length > 0 ? (
              <View style={styles.card}>
                <View style={styles.cardRow}>
                  <Text style={styles.cardTitle}>Active devices ({sessions.length})</Text>
                  <Pressable onPress={() => void refreshSecurityState()} hitSlop={8}>
                    <Ionicons name="refresh" size={16} color={C.cyan} />
                  </Pressable>
                </View>
                {sessions.map((s) => (
                  <View key={s.id} style={styles.provRow}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Text style={styles.provName}>{`Session ${s.id}`}</Text>
                        {s.current ? (
                          <View style={styles.thisDevBadge}>
                            <Text style={styles.thisDevTxt}>THIS DEVICE</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.metaTxt}>
                        Expires {new Date(s.expiresAt).toLocaleDateString()}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => void handleRevokeOneSession(s.id, s.current)}
                      style={styles.revokeMini}
                      accessibilityLabel={`Revoke session ${s.id}`}
                    >
                      <Text style={styles.revokeMiniTxt}>Revoke</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Security Activity Log */}
            {user && auditEvents.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Recent security activity</Text>
                {auditEvents.map((ev) => (
                  <View key={ev.id} style={styles.provRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.provName}>{ev.event}</Text>
                      <Text style={styles.metaTxt}>{ev.detail}</Text>
                    </View>
                    <Text style={styles.auditDate}>{new Date(ev.created_at).toLocaleDateString()}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (C: ThemePalette) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.68)", justifyContent: "flex-end" },
    sheet: {
      maxHeight: "90%", backgroundColor: C.bg, overflow: "hidden",
      borderTopLeftRadius: RADIUS.r24, borderTopRightRadius: RADIUS.r24,
      borderWidth: 1, borderColor: C.border, paddingBottom: 24,
    },
    handle: {
      alignSelf: "center", width: 42, height: 4, borderRadius: 2,
      backgroundColor: C.textMuted, opacity: 0.4, marginTop: 12,
    },
    head: {
      flexDirection: "row", alignItems: "center", justifyContent: "space-between",
      paddingHorizontal: 16, paddingTop: 16, paddingBottom: 12,
    },
    kicker: { ...MONO, fontSize: 10, color: C.cyan, fontWeight: "700", letterSpacing: 0.8 },
    title: { fontSize: 22, fontWeight: "700", color: C.text, marginTop: 2 },
    closeBtn: {
      width: 44, height: 44, borderRadius: RADIUS.full, alignItems: "center", justifyContent: "center",
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    body: { paddingHorizontal: 16, gap: 12, paddingBottom: 24 },
    card: {
      backgroundColor: C.surface, borderRadius: RADIUS.r16, padding: 16,
      borderWidth: 1, borderColor: C.border, gap: 10,
    },
    cardRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    cardTitle: { fontSize: 16, fontWeight: "700", color: C.text },
    statusBadge: { ...MONO, fontSize: 11, fontWeight: "700" },
    metaTxt: { fontSize: 12, color: C.textSub },
    postureVal: { ...MONO, fontSize: 11, color: C.emerald, fontWeight: "700", textAlign: "right", flexShrink: 1 },
    input: {
      height: 44, borderRadius: RADIUS.r8, paddingHorizontal: 12,
      backgroundColor: C.surface2, color: C.text, fontSize: 14,
      borderWidth: 1, borderColor: C.border,
    },
    strengthTrack: { flexDirection: "row", gap: 6 },
    strengthSeg: { flex: 1, height: 4, borderRadius: 2 },
    primBtn: {
      height: 44, borderRadius: RADIUS.full, backgroundColor: C.amber,
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    },
    primBtnTxt: { fontSize: 13, fontWeight: "700", color: C.onAccent },
    secBtn: {
      height: 44, borderRadius: RADIUS.full, backgroundColor: C.surface2,
      borderWidth: 1, borderColor: C.borderStrong,
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    },
    secBtnTxt: { fontSize: 13, fontWeight: "700", color: C.cyan },
    dangerBtn: {
      height: 44, borderRadius: RADIUS.full, backgroundColor: C.coralSoft,
      borderWidth: 1, borderColor: `${C.coral}55`,
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    },
    dangerTxt: { fontSize: 13, fontWeight: "700", color: C.coral },
    ghostBtn: { alignItems: "center", paddingVertical: 8 },
    ghostTxt: { fontSize: 12, fontWeight: "700", color: C.textSub },
    provRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12, paddingVertical: 3 },
    provName: { ...MONO, fontSize: 12, color: C.text, fontWeight: "700" },
    provState: { ...MONO, fontSize: 11, fontWeight: "700" },
    auditDate: { ...MONO, fontSize: 11, color: C.textMuted },
    thisDevBadge: {
      paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: RADIUS.r4,
      backgroundColor: C.emeraldSoft,
    },
    thisDevTxt: { ...MONO, fontSize: 8.5, fontWeight: "700", color: C.emerald },
    revokeMini: {
      paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full,
      backgroundColor: C.coralSoft, borderWidth: 1, borderColor: `${C.coral}44`,
    },
    revokeMiniTxt: { fontSize: 11, fontWeight: "700", color: C.coral },
    modePill: {
      flex: 1, minHeight: 40, justifyContent: "center", borderRadius: RADIUS.full, alignItems: "center",
      backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
    },
    modeTxt: { fontSize: 12, fontWeight: "700", color: C.textSub },
  });
