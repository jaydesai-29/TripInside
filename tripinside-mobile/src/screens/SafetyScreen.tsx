import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import GUIDES_RAW from "../data/countryGuides.json";
import { isSafeExternalUrl, sanitizeUserInput } from "../lib/security";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";
import { GlassCard, PulseDot, RevealView } from "../components/MotionPrimitives";
import { SafetyRadarGraphic, TopoBackdrop } from "../components/AtlasGraphics";
import type { CountryGuide } from "../types";

const GUIDES = GUIDES_RAW as Record<string, CountryGuide>;
const COUNTRIES = Object.keys(GUIDES);
const PASSPORTS = ["IN", "US", "EU", "JP"] as const;
const PASSPORT_LABEL: Record<(typeof PASSPORTS)[number], string> = {
  IN: "Indian",
  US: "US",
  EU: "EU",
  JP: "Japanese",
};

const CONTACTS_KEY = "ti_mob_ice_contacts_v1";
const ICE_KEY = "ti_mob_ice_medical_v1";

interface IceContact {
  id: string;
  name: string;
  phone: string;
  relation: string;
}

interface IceProfile {
  bloodGroup: string;
  allergies: string;
  policyNo: string;
}

interface SafetyScreenProps {
  vaultCount: number;
  defaultCountry?: string;
  defaultCity?: string;
  seedNonce?: number;
  onOpenVault: () => void;
  onOpenPlanB?: () => void;
  onAskAi?: (prompt: string) => void;
}

export function SafetyScreen({
  vaultCount,
  defaultCountry,
  defaultCity,
  seedNonce,
  onOpenVault,
  onOpenPlanB,
  onAskAi,
}: SafetyScreenProps) {
  const { colors: C, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(C, isDark), [C, isDark]);

  const initialCountry =
    defaultCountry && GUIDES[defaultCountry] ? defaultCountry : "India";
  const [country, setCountry] = useState(initialCountry);
  const [countryQuery, setCountryQuery] = useState("");
  const [passport, setPassport] = useState<(typeof PASSPORTS)[number]>("IN");
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (defaultCountry && GUIDES[defaultCountry]) {
      setCountry(defaultCountry);
    }
  }, [defaultCountry, seedNonce]);

  // Live GPS location (foreground on-demand only — never background)
  const [gpsCoords, setGpsCoords] = useState<{
    lat: number;
    lng: number;
    accuracyM?: number;
    updatedAt: string;
  } | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  // Trusted ICE Contacts
  const [contacts, setContacts] = useState<IceContact[]>([]);
  const [addContactOpen, setAddContactOpen] = useState(false);
  const [cName, setCName] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cRel, setCRel] = useState("");

  // Offline Medical ICE Card
  const [ice, setIce] = useState<IceProfile>({
    bloodGroup: "Not set",
    allergies: "None listed",
    policyNo: "",
  });
  const [iceEditOpen, setIceEditOpen] = useState(false);
  const [iceCardFullOpen, setIceCardFullOpen] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const rawC = await AsyncStorage.getItem(CONTACTS_KEY);
        if (rawC) setContacts(JSON.parse(rawC) as IceContact[]);
        const rawI = await AsyncStorage.getItem(ICE_KEY);
        if (rawI) setIce(JSON.parse(rawI) as IceProfile);
      } catch {
        // ignore storage errors
      }
    })();
  }, []);

  const filteredCountries = useMemo(() => {
    const q = countryQuery.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter((c) => c.toLowerCase().includes(q));
  }, [countryQuery]);

  const guide = GUIDES[country] ?? {
    country: countryQuery.trim() || "International",
    emergency: { police: "112", ambulance: "112" },
    tapWater: "Verify locally",
    plugType: "Universal adapter advised",
    tipping: "Check local etiquette.",
    transportApp: "Google Maps / Uber",
    simTip: "Airport prepaid SIM or eSIM.",
    scams: ["Use official metered taxis or rideshare apps.", "Keep passport copies offline."],
    phrases: [],
    visa: {},
    packingTips: [],
  };

  const sosPinUrl = gpsCoords
    ? `https://www.google.com/maps?q=${gpsCoords.lat},${gpsCoords.lng}`
    : null;
  const locationLabel = gpsCoords
    ? `My Live GPS Location (${gpsCoords.lat}, ${gpsCoords.lng})`
    : `${defaultCity ? `${defaultCity}, ` : ""}${country}`;

  const safeOpen = (url: string) => {
    if (!isSafeExternalUrl(url)) return;
    void Linking.openURL(url);
  };

  const buildSosMessage = () => {
    const lines = [
      `🚨 SOS EMERGENCY ALERT`,
      `Location: ${locationLabel}`,
      sosPinUrl ? `Live GPS pin: ${sosPinUrl}` : "",
      `Local Police: ${guide.emergency.police} · Medical: ${guide.emergency.ambulance}${guide.emergency.tourist ? ` · Tourist: ${guide.emergency.tourist}` : ""}`,
      ice.bloodGroup !== "Not set" ? `Blood Group: ${ice.bloodGroup}` : "",
      ice.allergies !== "None listed" ? `Allergies: ${ice.allergies}` : "",
      ice.policyNo ? `Insurance Policy: ${ice.policyNo}` : "",
      `Time: ${new Date().toLocaleString()}`,
    ].filter(Boolean);
    return lines.join("\n");
  };

  const handleUseGps = async () => {
    if (gpsBusy) return;
    setGpsBusy(true);
    setGpsStatus("Getting your live coordinates…");
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setGpsStatus("Location permission denied — showing selected trip city/country instead.");
        return;
      }

      const servicesOn = await Location.hasServicesEnabledAsync();
      if (!servicesOn) {
        setGpsStatus("Turn on device GPS / Location Services to pin your live coordinates.");
        return;
      }

      let pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      }).catch(() => null);

      if (!pos) {
        pos = await Location.getLastKnownPositionAsync().catch(() => null);
      }

      if (!pos) {
        setGpsStatus("Could not lock GPS signal right now — try again outdoors or share city fallback.");
        return;
      }

      const lat = Number(pos.coords.latitude.toFixed(5));
      const lng = Number(pos.coords.longitude.toFixed(5));
      const accuracyM =
        typeof pos.coords.accuracy === "number" && Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : undefined;
      const updatedAt = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      setGpsCoords({ lat, lng, accuracyM, updatedAt });
      setGpsStatus(`GPS locked: ${lat}, ${lng}${accuracyM ? ` (±${accuracyM}m)` : ""}`);
      if (Platform.OS !== "web") {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch {
      setGpsStatus("Unable to read live GPS — showing selected trip city/country instead.");
    } finally {
      setGpsBusy(false);
    }
  };

  const clearGps = () => {
    setGpsCoords(null);
    setGpsStatus(null);
  };

  const dial = (num: string) => {
    const clean = num.replace(/[^\d+]/g, "");
    if (!clean) return;
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    safeOpen(`tel:${clean}`);
  };

  const smsAlert = (phone: string) => {
    const clean = phone.replace(/[^\d+]/g, "");
    if (!clean) return;
    const pinLine = sosPinUrl ? ` Live pin: ${sosPinUrl}` : "";
    const body = encodeURIComponent(
      `SOS — I need help near ${locationLabel}.${pinLine} Local Police: ${guide.emergency.police}, Medical: ${guide.emergency.ambulance}. Please call me back right away.`
    );
    void Linking.openURL(`sms:${clean}${Platform.OS === "ios" ? "&" : "?"}body=${body}`);
  };

  const shareSos = async () => {
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    try {
      await Share.share({ message: buildSosMessage() });
    } catch {
      // ignore dismiss
    }
  };

  const shareWhatsAppSos = () => {
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    const primaryPhone = contacts[0]?.phone.replace(/\D/g, "") ?? "";
    const text = encodeURIComponent(buildSosMessage());
    safeOpen(`https://wa.me/${primaryPhone}?text=${text}`);
  };

  const copyGpsPin = async () => {
    if (!sosPinUrl) return;
    await Clipboard.setStringAsync(sosPinUrl);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCopied("gps");
    setTimeout(() => setCopied(null), 1600);
  };

  const openNearby = (what: string) => {
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (gpsCoords) {
      safeOpen(
        `https://www.google.com/maps/search/${encodeURIComponent(what)}/@${gpsCoords.lat},${gpsCoords.lng},14z`
      );
      return;
    }
    const loc = defaultCity && GUIDES[defaultCountry || ""]?.country === country ? `${defaultCity}, ${country}` : country;
    safeOpen(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${what} in ${loc}`)}`);
  };

  const copyPhrase = async (text: string) => {
    await Clipboard.setStringAsync(text);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCopied(text);
    setTimeout(() => setCopied(null), 1600);
  };

  const saveContact = () => {
    const nm = sanitizeUserInput(cName, 40);
    const ph = cPhone.replace(/[^\d+\-\s]/g, "").trim().slice(0, 22);
    const rl = sanitizeUserInput(cRel, 24) || "Trusted";
    if (!nm || !ph) return;
    const next = [{ id: `ice_${Date.now()}`, name: nm, phone: ph, relation: rl }, ...contacts].slice(0, 6);
    setContacts(next);
    void AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(next));
    setCName("");
    setCPhone("");
    setCRel("");
    setAddContactOpen(false);
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const removeContact = (id: string) => {
    const next = contacts.filter((c) => c.id !== id);
    setContacts(next);
    void AsyncStorage.setItem(CONTACTS_KEY, JSON.stringify(next));
  };

  const saveIce = () => {
    const cleaned: IceProfile = {
      bloodGroup: sanitizeUserInput(ice.bloodGroup, 10) || "Not set",
      allergies: sanitizeUserInput(ice.allergies, 80) || "None listed",
      policyNo: sanitizeUserInput(ice.policyNo, 40),
    };
    setIce(cleaned);
    void AsyncStorage.setItem(ICE_KEY, JSON.stringify(cleaned));
    setIceEditOpen(false);
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const visa = guide.visa[passport];
  const heroColors: [string, string, string] = isDark
    ? ["#1F0A12", "#2D0C18", "#10151C"]
    : ["#7F1D1D", "#9F1239", "#4C0519"];

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {/* Top Bar */}
      <RevealView>
        <View style={styles.topRow}>
          <View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <PulseDot color={C.coral} size={6} />
              <Text style={styles.kicker}>POCKET SAFETY &amp; SOS RADAR</Text>
            </View>
            <Text style={styles.title}>Help in one tap</Text>
          </View>
          <Pressable
            onPress={onOpenVault}
            style={styles.vaultPill}
            accessibilityLabel={`Open encrypted Vault with ${vaultCount} items`}
          >
            <Ionicons name="lock-closed" size={13} color={C.emerald} />
            <Text style={styles.vaultTxt}>{`Vault (${vaultCount})`}</Text>
          </Pressable>
        </View>
      </RevealView>

      {/* Editorial Crimson SOS Radar Hero Card */}
      <RevealView delay={50}>
        <View style={styles.heroCard}>
          <LinearGradient colors={heroColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <TopoBackdrop opacity={0.22} />
          <View style={styles.radarInner}>
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={styles.heroBadge}>
                {gpsCoords
                  ? `LIVE GPS PIN LOCKED · ${gpsCoords.updatedAt}`
                  : `${country.toUpperCase()} · OFFLINE READY`}
              </Text>
              <Text style={styles.radarTitle}>{`${country} SOS Active`}</Text>
              <Text style={styles.radarSub}>
                {gpsCoords
                  ? `Live pin ready for sharing and nearby map searches. Local Police: ${guide.emergency.police}.`
                  : "Tap Use My GPS to attach a live Google Maps pin, or dial local emergency numbers offline."}
              </Text>
            </View>
            <SafetyRadarGraphic />
          </View>

          {gpsCoords ? (
            <View style={styles.gpsChipRow}>
              <Pressable onPress={() => sosPinUrl && safeOpen(sosPinUrl)} style={styles.gpsCoordChip}>
                <Ionicons name="location" size={13} color="#86EFAC" />
                <Text style={styles.gpsCoordTxt} numberOfLines={1}>
                  {`${gpsCoords.lat}, ${gpsCoords.lng}${gpsCoords.accuracyM ? ` · ±${gpsCoords.accuracyM}m` : ""}`}
                </Text>
              </Pressable>
              <Pressable onPress={() => void copyGpsPin()} style={styles.gpsMiniBtn} hitSlop={6}>
                <Ionicons
                  name={copied === "gps" ? "checkmark" : "copy-outline"}
                  size={13}
                  color={copied === "gps" ? "#86EFAC" : "#FFFFFF"}
                />
              </Pressable>
              <Pressable onPress={clearGps} style={styles.gpsMiniBtn} hitSlop={6} accessibilityLabel="Clear live GPS pin">
                <Ionicons name="close" size={13} color="#FECACA" />
              </Pressable>
            </View>
          ) : null}

          <View style={styles.heroActions}>
            <Pressable onPress={() => void handleUseGps()} style={styles.gpsBtn} disabled={gpsBusy}>
              {gpsBusy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="locate" size={15} color="#FFFFFF" />
              )}
              <Text style={styles.gpsBtnTxt}>
                {gpsBusy ? "Locating…" : gpsCoords ? "Refresh GPS" : "Use My GPS"}
              </Text>
            </Pressable>
            <Pressable onPress={() => void shareSos()} style={styles.shareSosBtn}>
              <Ionicons name="share-social" size={15} color="#7F1D1D" />
              <Text style={styles.shareSosTxt}>{gpsCoords ? "Share Pin" : "Share SOS"}</Text>
            </Pressable>
            <Pressable
              onPress={shareWhatsAppSos}
              style={styles.waSosBtn}
              accessibilityLabel="Share SOS pin on WhatsApp"
            >
              <Ionicons name="logo-whatsapp" size={15} color="#FFFFFF" />
              <Text style={styles.waSosTxt}>WhatsApp</Text>
            </Pressable>
          </View>

          {gpsStatus ? <Text style={styles.gpsStatusTxt}>{gpsStatus}</Text> : null}
        </View>
      </RevealView>

      {onOpenPlanB || onAskAi ? (
        <RevealView delay={70}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {onOpenPlanB ? (
              <Pressable
                onPress={onOpenPlanB}
                style={[styles.cPill, { flex: 1, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, backgroundColor: C.amberSoft, borderColor: `${C.amber}55` }]}
              >
                <Ionicons name="shuffle" size={14} color={C.amber} />
                <Text style={[styles.cText, { color: C.amber }]}>Open Plan B</Text>
              </Pressable>
            ) : null}
            {onAskAi ? (
              <Pressable
                onPress={() =>
                  onAskAi(
                    `Key safety, scam alerts, emergency tips, and embassy contacts for traveling in ${defaultCity ? `${defaultCity}, ` : ""}${country}.`
                  )
                }
                style={[styles.cPill, { flex: 1, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, backgroundColor: C.emeraldSoft, borderColor: `${C.emerald}55` }]}
              >
                <Ionicons name="sparkles" size={14} color={C.emerald} />
                <Text style={[styles.cText, { color: C.emerald }]}>Ask AI Safety</Text>
              </Pressable>
            ) : null}
          </View>
        </RevealView>
      ) : null}

      {/* Country Search + Selector Pills */}
      <RevealView delay={80}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color={C.textMuted} />
          <TextInput
            value={countryQuery}
            onChangeText={setCountryQuery}
            placeholder={`Search ${COUNTRIES.length} offline country guides…`}
            placeholderTextColor={C.textMuted}
            style={styles.searchInput}
          />
          {countryQuery ? (
            <Pressable onPress={() => setCountryQuery("")} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={C.textMuted} />
            </Pressable>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.countryRow}>
          {filteredCountries.map((c) => {
            const on = c === country;
            return (
              <Pressable
                key={c}
                onPress={() => {
                  if (Platform.OS !== "web") void Haptics.selectionAsync();
                  setCountry(c);
                }}
                style={[styles.cPill, on && { backgroundColor: C.coralDeep, borderColor: C.coral }]}
              >
                <Text style={[styles.cText, on && { color: "#FFFFFF" }]}>{c}</Text>
              </Pressable>
            );
          })}
          {filteredCountries.length === 0 ? (
            <View style={[styles.cPill, { borderColor: C.amber }]}>
              <Text style={[styles.cText, { color: C.amber }]}>Global 112 fallback active</Text>
            </View>
          ) : null}
        </ScrollView>
      </RevealView>

      {/* One-Tap Emergency Dialer Grid */}
      <RevealView delay={110}>
        <View style={styles.dialRow}>
          <View style={{ flex: 1 }}>
            <GlassCard
              onPress={() => dial(guide.emergency.police)}
              accessibilityLabel={`Call police ${guide.emergency.police}`}
              highlight="transparent"
              style={[styles.sosTile, { borderColor: C.coral, backgroundColor: isDark ? "#241117" : "#FEF2F2" }]}
            >
              <Ionicons name="call" size={19} color={C.coral} />
              <Text style={[styles.sosNum, { color: C.coral }]}>{guide.emergency.police}</Text>
              <Text style={styles.sosLbl}>Police</Text>
            </GlassCard>
          </View>
          <View style={{ flex: 1 }}>
            <GlassCard
              onPress={() => dial(guide.emergency.ambulance)}
              accessibilityLabel={`Call medical ${guide.emergency.ambulance}`}
              highlight="transparent"
              style={[styles.sosTile, { borderColor: C.amber, backgroundColor: isDark ? "#241B0E" : "#FFFBEB" }]}
            >
              <Ionicons name="medkit" size={19} color={C.amber} />
              <Text style={[styles.sosNum, { color: C.amber }]}>{guide.emergency.ambulance}</Text>
              <Text style={styles.sosLbl}>Medical</Text>
            </GlassCard>
          </View>
          {guide.emergency.tourist ? (
            <View style={{ flex: 1 }}>
              <GlassCard
                onPress={() => dial(guide.emergency.tourist!)}
                accessibilityLabel={`Call tourist helpline ${guide.emergency.tourist}`}
                highlight="transparent"
                style={[styles.sosTile, { borderColor: C.cyan, backgroundColor: isDark ? "#0D202C" : "#F0F9FF" }]}
              >
                <Ionicons name="information-circle" size={19} color={C.cyan} />
                <Text style={[styles.sosNum, { color: C.cyan, fontSize: guide.emergency.tourist.length > 6 ? 15 : 22 }]}>
                  {guide.emergency.tourist}
                </Text>
                <Text style={styles.sosLbl}>Tourist</Text>
              </GlassCard>
            </View>
          ) : null}
        </View>
      </RevealView>

      {/* Live Nearby Emergency Finder (Uses exact GPS pin when locked) */}
      <RevealView delay={140}>
        <View style={styles.nearbyHeader}>
          <Text style={[styles.sectionLbl, { marginBottom: 0 }]}>FIND NEARBY HELP (LIVE MAPS)</Text>
          <View
            style={[
              styles.nearbyModePill,
              gpsCoords
                ? { backgroundColor: C.emeraldSoft, borderColor: `${C.emerald}55` }
                : { backgroundColor: C.surface2, borderColor: C.border },
            ]}
          >
            <Ionicons
              name={gpsCoords ? "locate" : "location-outline"}
              size={11}
              color={gpsCoords ? C.emerald : C.textMuted}
            />
            <Text style={[styles.nearbyModeTxt, { color: gpsCoords ? C.emerald : C.textMuted }]}>
              {gpsCoords ? "Live GPS" : "City Fallback"}
            </Text>
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <View style={styles.twoCol}>
            <Pressable onPress={() => openNearby("hospital")} style={[styles.nearbyTile, { borderColor: `${C.coral}55` }]}>
              <Ionicons name="medical" size={18} color={C.coral} />
              <Text style={styles.nearbyTxt}>Hospitals</Text>
            </Pressable>
            <Pressable onPress={() => openNearby("police station")} style={[styles.nearbyTile, { borderColor: `${C.amber}55` }]}>
              <Ionicons name="shield" size={18} color={C.amber} />
              <Text style={styles.nearbyTxt}>Police Stations</Text>
            </Pressable>
          </View>
          <View style={styles.twoCol}>
            <Pressable onPress={() => openNearby("24 hour pharmacy")} style={[styles.nearbyTile, { borderColor: `${C.emerald}55` }]}>
              <Ionicons name="bandage" size={18} color={C.emerald} />
              <Text style={styles.nearbyTxt}>24h Pharmacy</Text>
            </Pressable>
            <Pressable
              onPress={() => openNearby(`${PASSPORT_LABEL[passport]} embassy consulate`)}
              style={[styles.nearbyTile, { borderColor: C.borderStrong }]}
            >
              <Ionicons name="business" size={18} color={C.cyan} />
              <Text style={styles.nearbyTxt}>{`${passport} Embassy`}</Text>
            </Pressable>
          </View>
        </View>
      </RevealView>

      {/* Trusted Emergency Contacts (Local ICE) */}
      <RevealView delay={165}>
        <GlassCard style={styles.card} highlight="transparent">
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>Trusted Contacts (ICE)</Text>
            <Pressable onPress={() => setAddContactOpen((v) => !v)} hitSlop={8}>
              <Text style={styles.linkTxt}>{addContactOpen ? "Close" : "+ Add"}</Text>
            </Pressable>
          </View>

          {addContactOpen ? (
            <View style={{ gap: 8 }}>
              <TextInput
                value={cName}
                onChangeText={setCName}
                placeholder="Name (e.g. Mom / Partner)"
                placeholderTextColor={C.textMuted}
                style={styles.input}
              />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={cPhone}
                  onChangeText={setCPhone}
                  keyboardType="phone-pad"
                  placeholder="+91 98765…"
                  placeholderTextColor={C.textMuted}
                  style={[styles.input, { flex: 1.3 }]}
                />
                <TextInput
                  value={cRel}
                  onChangeText={setCRel}
                  placeholder="Relation"
                  placeholderTextColor={C.textMuted}
                  style={[styles.input, { flex: 0.7 }]}
                />
              </View>
              <Pressable onPress={saveContact} style={styles.addBtn}>
                <Text style={styles.addBtnTxt}>Save Emergency Contact</Text>
              </Pressable>
            </View>
          ) : null}

          {contacts.length === 0 && !addContactOpen ? (
            <Text style={styles.tipText}>
              Add family or hotel contacts for 1-tap call &amp; pre-filled SOS SMS alerts.
            </Text>
          ) : (
            contacts.map((ct) => (
              <View key={ct.id} style={styles.contactRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.contactName}>{ct.name} <Text style={styles.contactRel}>· {ct.relation}</Text></Text>
                  <Text style={styles.contactPhone}>{ct.phone}</Text>
                </View>
                <Pressable onPress={() => dial(ct.phone)} style={styles.miniCall} accessibilityLabel={`Call ${ct.name}`}>
                  <Ionicons name="call" size={15} color={C.emerald} />
                </Pressable>
                <Pressable onPress={() => smsAlert(ct.phone)} style={styles.miniSms} accessibilityLabel={`Send SOS SMS to ${ct.name}`}>
                  <Ionicons name="chatbubble-ellipses" size={15} color={C.amber} />
                </Pressable>
                <Pressable onPress={() => removeContact(ct.id)} hitSlop={8} accessibilityLabel={`Remove ${ct.name}`}>
                  <Ionicons name="trash-outline" size={16} color={C.textMuted} />
                </Pressable>
              </View>
            ))
          )}
        </GlassCard>
      </RevealView>

      {/* Offline Medical Quick-Card (Show to Paramedic) */}
      <RevealView delay={190}>
        <GlassCard style={styles.card} highlight="transparent">
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>Medical ID Card (Offline)</Text>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Pressable onPress={() => setIceCardFullOpen(true)} hitSlop={8}>
                <Text style={[styles.linkTxt, { color: C.coral }]}>Show Full</Text>
              </Pressable>
              <Pressable onPress={() => setIceEditOpen((v) => !v)} hitSlop={8}>
                <Text style={styles.linkTxt}>{iceEditOpen ? "Done" : "Edit"}</Text>
              </Pressable>
            </View>
          </View>
          {iceEditOpen ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={ice.bloodGroup}
                  onChangeText={(t) => setIce((p) => ({ ...p, bloodGroup: t }))}
                  placeholder="Blood (O+)"
                  placeholderTextColor={C.textMuted}
                  style={[styles.input, { flex: 0.7 }]}
                />
                <TextInput
                  value={ice.policyNo}
                  onChangeText={(t) => setIce((p) => ({ ...p, policyNo: t }))}
                  placeholder="Insurance Policy #"
                  placeholderTextColor={C.textMuted}
                  style={[styles.input, { flex: 1.3 }]}
                />
              </View>
              <TextInput
                value={ice.allergies}
                onChangeText={(t) => setIce((p) => ({ ...p, allergies: t }))}
                placeholder="Allergies / medications"
                placeholderTextColor={C.textMuted}
                style={styles.input}
              />
              <Pressable onPress={saveIce} style={styles.addBtn}>
                <Text style={styles.addBtnTxt}>Save Medical Card</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.iceGrid}>
              <View style={styles.iceBox}>
                <Text style={styles.iceLbl}>BLOOD</Text>
                <Text style={[styles.iceVal, { color: C.coral }]}>{ice.bloodGroup}</Text>
              </View>
              <View style={[styles.iceBox, { flex: 1.6 }]}>
                <Text style={styles.iceLbl}>ALLERGIES / MEDS</Text>
                <Text style={styles.iceVal} numberOfLines={1}>{ice.allergies}</Text>
              </View>
            </View>
          )}
        </GlassCard>
      </RevealView>

      {/* Visa & Country Essentials (now includes Transport App & SIM tip!) */}
      <RevealView delay={210}>
        <GlassCard style={styles.card} highlight="transparent">
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>{`Visa & Essentials (${country})`}</Text>
            <View style={styles.passRow}>
              {PASSPORTS.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => setPassport(p)}
                  hitSlop={6}
                  style={[styles.pPill, passport === p && { backgroundColor: C.cyan }]}
                >
                  <Text style={[styles.pText, passport === p && { color: C.onAccent }]}>{p}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Text style={styles.visaStatus}>
            {visa?.status ?? "Verify with embassy"} ·{" "}
            <Text style={{ color: C.textSub }}>{visa?.days ?? "varies"}</Text>
          </Text>
          <View style={styles.essGrid}>
            <View style={styles.essRowItem}>
              <Ionicons name="water-outline" size={15} color={C.cyan} />
              <Text style={styles.essItem}>{`Water: ${guide.tapWater}`}</Text>
            </View>
            <View style={styles.essRowItem}>
              <Ionicons name="flash-outline" size={15} color={C.amber} />
              <Text style={styles.essItem}>{guide.plugType}</Text>
            </View>
            <View style={styles.essRowItem}>
              <Ionicons name="car-outline" size={15} color={C.emerald} />
              <Text style={styles.essItem}>{guide.transportApp}</Text>
            </View>
            <View style={styles.essRowItem}>
              <Ionicons name="cellular-outline" size={15} color={C.cyan} />
              <Text style={styles.essItem}>{guide.simTip}</Text>
            </View>
          </View>
          <Text style={styles.tipText}>{guide.tipping}</Text>
        </GlassCard>
      </RevealView>

      {/* Scam-Shield */}
      <RevealView delay={230}>
        <GlassCard style={[styles.card, { borderColor: `${C.amber}66` }]} highlight="transparent">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="warning" size={18} color={C.amber} />
            <Text style={[styles.cardTitle, { color: C.amber }]}>Scam-Shield Alerts</Text>
          </View>
          {guide.scams.map((s, i) => (
            <Text key={i} style={styles.scamLine}>{`• ${s}`}</Text>
          ))}
        </GlassCard>
      </RevealView>

      {/* Tap to Copy Local Phrases */}
      {guide.phrases.length > 0 ? (
        <RevealView delay={250}>
          <GlassCard style={styles.card} highlight="transparent">
            <Text style={styles.cardTitle}>Tap to Copy Local Phrases</Text>
            {guide.phrases.map((ph, i) => (
              <Pressable key={i} onPress={() => void copyPhrase(ph.local)} style={styles.phraseRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.phraseLocal}>{ph.local}</Text>
                  <Text style={styles.phraseMeta}>{`${ph.meaning} · ${ph.pronunciation}`}</Text>
                </View>
                <Ionicons
                  name={copied === ph.local ? "checkmark-circle" : "copy-outline"}
                  size={18}
                  color={copied === ph.local ? C.emerald : C.cyan}
                />
              </Pressable>
            ))}
          </GlassCard>
        </RevealView>
      ) : null}

      {/* Full-Screen High-Contrast Paramedic Medical ID Modal */}
      <Modal visible={iceCardFullOpen} transparent animationType="fade" onRequestClose={() => setIceCardFullOpen(false)}>
        <View style={styles.fullIceBackdrop}>
          <View style={styles.fullIceCard}>
            <Text style={styles.fullIceKicker}>EMERGENCY MEDICAL ID</Text>
            <Text style={styles.fullIceBig}>{ice.bloodGroup}</Text>
            <Text style={styles.fullIceLbl}>BLOOD GROUP</Text>
            <View style={styles.fullIceDiv} />
            <Text style={styles.fullIceLbl}>ALLERGIES / MEDICATIONS</Text>
            <Text style={styles.fullIceVal}>{ice.allergies}</Text>
            {ice.policyNo ? (
              <>
                <View style={styles.fullIceDiv} />
                <Text style={styles.fullIceLbl}>INSURANCE POLICY #</Text>
                <Text style={styles.fullIceVal}>{ice.policyNo}</Text>
              </>
            ) : null}
            {contacts[0] ? (
              <>
                <View style={styles.fullIceDiv} />
                <Text style={styles.fullIceLbl}>{`CALL ${contacts[0].name.toUpperCase()} (${contacts[0].relation.toUpperCase()})`}</Text>
                <Pressable onPress={() => dial(contacts[0].phone)} style={styles.fullCallBtn}>
                  <Ionicons name="call" size={18} color="#FFFFFF" />
                  <Text style={styles.fullCallTxt}>{contacts[0].phone}</Text>
                </Pressable>
              </>
            ) : null}
            <Pressable onPress={() => setIceCardFullOpen(false)} style={styles.fullCloseBtn}>
              <Text style={styles.fullCloseTxt}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const makeStyles = (C: ThemePalette, isDark: boolean) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },
    content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 124, gap: 14 },
    topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    kicker: { ...MONO, fontSize: 10, color: C.coral, fontWeight: "700", letterSpacing: 1.4 },
    title: { fontSize: 28, fontWeight: "700", color: C.text, letterSpacing: -0.6 },
    vaultPill: {
      flexDirection: "row", alignItems: "center", gap: 6,
      paddingHorizontal: 12, paddingVertical: 8, borderRadius: RADIUS.full,
      backgroundColor: C.emeraldSoft, borderWidth: 1, borderColor: `${C.emerald}55`,
    },
    vaultTxt: { ...MONO, fontSize: 11, fontWeight: "700", color: C.emerald },

    heroCard: {
      borderRadius: RADIUS.r24, overflow: "hidden",
      borderWidth: 1, borderColor: isDark ? "rgba(244,63,94,0.35)" : "rgba(127,29,29,0.2)",
    },
    radarInner: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10 },
    heroBadge: { ...MONO, fontSize: 9.5, fontWeight: "700", color: "#FECACA", letterSpacing: 1 },
    radarTitle: { fontSize: 20, fontWeight: "700", color: "#FFFFFF" },
    radarSub: { fontSize: 12, color: "#E2E8F0", lineHeight: 17 },
    gpsChipRow: {
      flexDirection: "row", alignItems: "center", gap: 6,
      paddingHorizontal: 16, paddingBottom: 8,
    },
    gpsCoordChip: {
      flex: 1, flexDirection: "row", alignItems: "center", gap: 6,
      paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.full,
      backgroundColor: "rgba(0,0,0,0.28)", borderWidth: 1, borderColor: "rgba(134,239,172,0.35)",
    },
    gpsCoordTxt: { ...MONO, fontSize: 11, fontWeight: "700", color: "#DCFCE7" },
    gpsMiniBtn: {
      width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center",
      backgroundColor: "rgba(0,0,0,0.28)", borderWidth: 1, borderColor: "rgba(255,255,255,0.22)",
    },
    heroActions: {
      flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8,
      paddingHorizontal: 16, paddingBottom: 14,
    },
    gpsBtn: {
      flexDirection: "row", alignItems: "center", gap: 5,
      paddingHorizontal: 12, paddingVertical: 9, borderRadius: RADIUS.full,
      backgroundColor: "rgba(255,255,255,0.16)", borderWidth: 1, borderColor: "rgba(255,255,255,0.32)",
    },
    gpsBtnTxt: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
    shareSosBtn: {
      flexDirection: "row", alignItems: "center", gap: 5,
      paddingHorizontal: 13, paddingVertical: 9, borderRadius: RADIUS.full,
      backgroundColor: "#FFFFFF",
    },
    shareSosTxt: { fontSize: 12, fontWeight: "700", color: "#7F1D1D" },
    waSosBtn: {
      flexDirection: "row", alignItems: "center", gap: 5,
      paddingHorizontal: 12, paddingVertical: 9, borderRadius: RADIUS.full,
      backgroundColor: "#15803D",
    },
    waSosTxt: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
    gpsStatusTxt: {
      fontSize: 11, fontWeight: "600", color: "#FDE68A",
      paddingHorizontal: 16, paddingBottom: 14, marginTop: -6,
    },

    searchWrap: {
      flexDirection: "row", alignItems: "center", gap: 8, height: 42,
      paddingHorizontal: 12, borderRadius: RADIUS.full,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, marginBottom: 8,
    },
    searchInput: { flex: 1, color: C.text, fontSize: 13.5 },
    countryRow: { gap: 8 },
    cPill: {
      paddingHorizontal: 14, paddingVertical: 7, borderRadius: RADIUS.full,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    cText: { fontSize: 12, fontWeight: "700", color: C.textSub },

    dialRow: { flexDirection: "row", gap: 10 },
    sosTile: {
      width: "100%", paddingVertical: 16, paddingHorizontal: 8,
      alignItems: "center", gap: 4, borderWidth: 1.5,
    },
    sosNum: { ...MONO, fontSize: 22, fontWeight: "700" },
    sosLbl: { fontSize: 11, fontWeight: "700", color: C.textSub },

    sectionLbl: { ...MONO, fontSize: 10, fontWeight: "700", color: C.textMuted, letterSpacing: 1, marginBottom: 8 },
    nearbyHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 8 },
    nearbyModePill: {
      flexDirection: "row", alignItems: "center", gap: 4,
      paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, borderWidth: 1,
    },
    nearbyModeTxt: { ...MONO, fontSize: 9.5, fontWeight: "700" },
    twoCol: { flexDirection: "row", gap: 10 },
    nearbyTile: {
      flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
      height: 46, borderRadius: RADIUS.r12, backgroundColor: C.surface, borderWidth: 1,
    },
    nearbyTxt: { fontSize: 13, fontWeight: "700", color: C.text },

    card: { padding: 16, gap: 10 },
    cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 },
    cardTitle: { fontSize: 15, fontWeight: "700", color: C.text },
    linkTxt: { fontSize: 12, fontWeight: "700", color: C.cyan },
    input: {
      height: 42, borderRadius: RADIUS.r8, paddingHorizontal: 12,
      backgroundColor: C.surface2, color: C.text, fontSize: 13,
      borderWidth: 1, borderColor: C.border,
    },
    addBtn: {
      height: 42, borderRadius: RADIUS.full, alignItems: "center", justifyContent: "center",
      backgroundColor: C.cyan,
    },
    addBtnTxt: { fontSize: 13, fontWeight: "700", color: C.onAccent },
    contactRow: {
      flexDirection: "row", alignItems: "center", gap: 8,
      padding: 11, borderRadius: RADIUS.r12, backgroundColor: C.surface2,
    },
    contactName: { fontSize: 13.5, fontWeight: "700", color: C.text },
    contactRel: { fontSize: 12, fontWeight: "600", color: C.textMuted },
    contactPhone: { ...MONO, fontSize: 12, color: C.textSub, marginTop: 1 },
    miniCall: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: C.emeraldSoft },
    miniSms: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: C.amberSoft },

    iceGrid: { flexDirection: "row", gap: 10 },
    iceBox: { flex: 1, padding: 12, borderRadius: RADIUS.r12, backgroundColor: C.surface2, gap: 2 },
    iceLbl: { ...MONO, fontSize: 9, fontWeight: "700", color: C.textMuted, letterSpacing: 0.8 },
    iceVal: { fontSize: 15, fontWeight: "700", color: C.text },

    passRow: { flexDirection: "row", gap: 6 },
    pPill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: RADIUS.pill, backgroundColor: C.surface2 },
    pText: { ...MONO, fontSize: 10, fontWeight: "700", color: C.textSub },
    visaStatus: { fontSize: 18, fontWeight: "700", color: C.emerald },
    essGrid: { gap: 8 },
    essRowItem: { flexDirection: "row", alignItems: "center", gap: 8 },
    essItem: { flex: 1, fontSize: 12.5, color: C.text, fontWeight: "600" },
    tipText: { fontSize: 12, color: C.textSub, lineHeight: 18 },
    scamLine: { fontSize: 13, color: C.textSub, lineHeight: 19 },
    phraseRow: {
      flexDirection: "row", alignItems: "center", justifyContent: "space-between",
      backgroundColor: C.surface2, borderRadius: RADIUS.sm, padding: 12,
    },
    phraseLocal: { fontSize: 17, fontWeight: "700", color: C.text },
    phraseMeta: { fontSize: 12, color: C.textSub, marginTop: 2 },

    fullIceBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.88)", justifyContent: "center", padding: 20 },
    fullIceCard: {
      backgroundColor: "#FFFFFF", borderRadius: RADIUS.r24, padding: 24, alignItems: "center", gap: 10,
    },
    fullIceKicker: { ...MONO, fontSize: 11, fontWeight: "700", color: "#BE123C", letterSpacing: 1.5 },
    fullIceBig: { fontSize: 52, fontWeight: "700", color: "#9F1239" },
    fullIceLbl: { ...MONO, fontSize: 10, fontWeight: "700", color: "#64748B", letterSpacing: 1 },
    fullIceVal: { fontSize: 18, fontWeight: "700", color: "#0F172A", textAlign: "center" },
    fullIceDiv: { width: "100%", height: 1, backgroundColor: "#E2E8F0", marginVertical: 4 },
    fullCallBtn: {
      flexDirection: "row", alignItems: "center", gap: 8,
      paddingHorizontal: 22, paddingVertical: 12, borderRadius: RADIUS.full, backgroundColor: "#BE123C",
    },
    fullCallTxt: { ...MONO, fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
    fullCloseBtn: { marginTop: 10, paddingHorizontal: 20, paddingVertical: 10 },
    fullCloseTxt: { fontSize: 14, fontWeight: "700", color: "#475569" },
  });
