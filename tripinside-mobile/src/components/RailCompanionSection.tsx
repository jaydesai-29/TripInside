import React, { useEffect, useMemo, useRef, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, Vibration, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import {
  buildOfficialRailUrls,
  COACH_CLASSES,
  haversineKm,
  lookupBerth,
  MAJOR_STATIONS,
  RAKE_PRESETS,
  searchStations,
  type CoachClassId,
  type RakeCoach,
} from "../lib/railTools";
import { isSafeExternalUrl } from "../lib/security";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";

const RECENT_KEY = "ti_mob_rail_recent_v1";

interface RecentRail {
  pnrs: string[];
  trains: string[];
}

export function RailCompanionSection({
  onUseStationDest,
  onOpenRoutes,
}: {
  onUseStationDest?: (city: string) => void;
  onOpenRoutes?: (from: string, to: string) => void;
}) {
  const { colors: C, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(C, isDark), [C, isDark]);

  const [pnr, setPnr] = useState("");
  const [trainNo, setTrainNo] = useState("");
  const [recent, setRecent] = useState<RecentRail>({ pnrs: [], trains: [] });
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const [rakeKey, setRakeKey] = useState<keyof typeof RAKE_PRESETS>("lhb_express");
  const [flipEngine, setFlipEngine] = useState(false);

  const [coachClass, setCoachClass] = useState<CoachClassId>("SL");
  const [seatInput, setSeatInput] = useState("23");

  const [stQuery, setStQuery] = useState("");

  // Destination wake-up alarm (foreground GPS + sleep timer)
  const [alarmIdx, setAlarmIdx] = useState(7); // UDZ default
  const [radiusKm, setRadiusKm] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);
  const [alarmFired, setAlarmFired] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void AsyncStorage.getItem(RECENT_KEY).then((raw) => {
      if (raw) {
        try {
          setRecent(JSON.parse(raw) as RecentRail);
        } catch {
          // ignore
        }
      }
    });
  }, []);

  useEffect(() => {
    if (secondsLeft === null) return;
    if (secondsLeft <= 0) {
      setSecondsLeft(null);
      setAlarmFired(true);
      if (Platform.OS !== "web") {
        Vibration.vibrate([0, 400, 200, 400]);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
      return;
    }
    timerRef.current = setTimeout(() => setSecondsLeft((s) => (s === null ? null : s - 1)), 1000);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [secondsLeft]);

  const urls = useMemo(() => buildOfficialRailUrls({ pnr, trainNo }), [pnr, trainNo]);
  const berth = useMemo(() => lookupBerth(coachClass, Number(seatInput)), [coachClass, seatInput]);
  const stations = useMemo(() => searchStations(stQuery), [stQuery]);
  const rake = RAKE_PRESETS[rakeKey];
  const displayCoaches = flipEngine ? [...rake.coaches].reverse() : rake.coaches;
  const targetStation = MAJOR_STATIONS[alarmIdx] ?? MAJOR_STATIONS[0];

  const openUrl = (url: string) => {
    if (isSafeExternalUrl(url)) void Linking.openURL(url);
  };

  const saveRecent = (next: RecentRail) => {
    setRecent(next);
    void AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next));
  };

  const checkPnr = async () => {
    if (urls.validPnr) {
      await Clipboard.setStringAsync(urls.cleanPnr);
      saveRecent({ ...recent, pnrs: [urls.cleanPnr, ...recent.pnrs.filter((x) => x !== urls.cleanPnr)].slice(0, 3) });
    }
    openUrl(urls.pnrUrl);
  };

  const spotTrain = () => {
    if (urls.validTrain) {
      saveRecent({ ...recent, trains: [urls.cleanTrain, ...recent.trains.filter((x) => x !== urls.cleanTrain)].slice(0, 3) });
    }
    openUrl(urls.googleTrainUrl);
  };

  const checkGps = async () => {
    try {
      setGpsMsg("Checking GPS…");
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setGpsMsg("Location permission needed for distance check.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const km = haversineKm(pos.coords.latitude, pos.coords.longitude, targetStation.lat, targetStation.lng);
      if (km <= radiusKm) {
        setAlarmFired(true);
        if (Platform.OS !== "web") Vibration.vibrate([0, 400, 200, 400]);
        setGpsMsg(`Inside ${radiusKm} km of ${targetStation.name}!`);
      } else {
        setGpsMsg(`~${km} km from ${targetStation.name} (${targetStation.code})`);
      }
    } catch {
      setGpsMsg("GPS unavailable — try countdown alarm below.");
    }
  };

  const copyCode = async (code: string) => {
    await Clipboard.setStringAsync(code);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1400);
  };

  const coachColors = (kind: RakeCoach["kind"]) => {
    if (kind === "ur") return { bg: "#FBBF24", fg: "#061829", bd: "#D97706" };
    if (kind === "eng") return { bg: isDark ? "#E2E8F0" : "#0F1D2B", fg: isDark ? "#0F1D2B" : "#FFFFFF", bd: "transparent" };
    if (kind === "sl") return { bg: isDark ? "#132B3D" : "#E0F2FE", fg: isDark ? "#7DD3FC" : "#0369A1", bd: `${C.cyan}55` };
    if (kind === "3a") return { bg: isDark ? "#0F2920" : "#D1FAE5", fg: isDark ? "#6EE7B7" : "#065F46", bd: `${C.emerald}55` };
    if (kind === "2a") return { bg: isDark ? "#231936" : "#EDE9FE", fg: isDark ? "#C4B5FD" : "#5B21B6", bd: "#7C3AED55" };
    if (kind === "1a") return { bg: isDark ? "#2E151B" : "#FFE4E6", fg: isDark ? "#FDA4AF" : "#9F1239", bd: `${C.coral}55` };
    return { bg: C.surface2, fg: C.textSub, bd: C.border };
  };

  const fmtTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return h > 0 ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`;
  };

  return (
    <View style={{ gap: 12 }}>
      {/* Honest Rail Companion Header */}
      <View style={[styles.card, { backgroundColor: isDark ? "#0C2233" : "#E0F2FE", borderColor: `${C.cyan}55` }]}>
        <Text style={[styles.kicker, { color: C.cyan }]}>RAIL COMPANION · OFFLINE + OFFICIAL</Text>
        <Text style={styles.note}>
          Coach rake guide, seat/berth finder, 40 station codes &amp; GPS wake-up alarm — paired with official NTES, PNR &amp; UTS links (no fake live GPS).
        </Text>
        <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
          <Pressable onPress={() => openUrl(urls.ntesUrl)} style={[styles.pillBtn, { backgroundColor: C.cyan }]}>
            <Text style={[styles.pillBtnTxt, { color: C.onAccent }]}>NTES Live ↗</Text>
          </Pressable>
          <Pressable onPress={() => void Linking.openURL("tel:139")} style={[styles.pillBtn, { backgroundColor: C.coralSoft, borderWidth: 1, borderColor: `${C.coral}55` }]}>
            <Ionicons name="call" size={12} color={C.coral} />
            <Text style={[styles.pillBtnTxt, { color: C.coral }]}>RailMadad 139</Text>
          </Pressable>
        </View>
      </View>

      {/* PNR & Train Live Status Launcher */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>PNR Status &amp; Live Train Lookup</Text>
        <View style={{ gap: 8 }}>
          <View style={styles.inputRow}>
            <TextInput
              value={pnr}
              onChangeText={(t) => setPnr(t.replace(/\D/g, "").slice(0, 10))}
              placeholder="10-digit PNR (auto-copied)"
              placeholderTextColor={C.textMuted}
              keyboardType="number-pad"
              style={styles.input}
            />
            <Pressable onPress={() => void checkPnr()} style={[styles.actBtn, { backgroundColor: C.cyan }]}>
              <Text style={[styles.actBtnTxt, { color: C.onAccent }]}>PNR</Text>
            </Pressable>
          </View>
          {recent.pnrs.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {recent.pnrs.map((p) => (
                <Pressable key={p} onPress={() => setPnr(p)} style={styles.miniChip}>
                  <Text style={styles.miniChipTxt}>{p}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.inputRow}>
            <TextInput
              value={trainNo}
              onChangeText={(t) => setTrainNo(t.replace(/\D/g, "").slice(0, 5))}
              placeholder="5-digit Train No. (e.g. 12957)"
              placeholderTextColor={C.textMuted}
              keyboardType="number-pad"
              style={styles.input}
            />
            <Pressable onPress={spotTrain} style={[styles.actBtn, { backgroundColor: C.emerald }]}>
              <Text style={[styles.actBtnTxt, { color: "#061829" }]}>Spot</Text>
            </Pressable>
          </View>
          {recent.trains.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {recent.trains.map((t) => (
                <Pressable key={t} onPress={() => setTrainNo(t)} style={styles.miniChip}>
                  <Text style={styles.miniChipTxt}>{t}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </View>

      {/* Station Wake-Up Alarm */}
      <View style={[styles.card, alarmFired && { backgroundColor: C.amberSoft, borderColor: C.amber }]}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Station Wake-Up Alarm</Text>
          {alarmFired || secondsLeft !== null ? (
            <Pressable
              onPress={() => {
                setAlarmFired(false);
                setSecondsLeft(null);
              }}
              style={[styles.miniChip, { backgroundColor: C.coralSoft }]}
            >
              <Text style={[styles.miniChipTxt, { color: C.coral }]}>Stop</Text>
            </Pressable>
          ) : null}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {MAJOR_STATIONS.slice(0, 14).map((s, idx) => (
            <Pressable
              key={s.code}
              onPress={() => setAlarmIdx(idx)}
              style={[styles.chip, alarmIdx === idx && { backgroundColor: C.cyan, borderColor: C.cyan }]}
            >
              <Text style={[styles.chipTxt, alarmIdx === idx && { color: C.onAccent }]}>{s.code}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          {[10, 25, 50].map((km) => (
            <Pressable
              key={km}
              onPress={() => setRadiusKm(km)}
              style={[styles.miniChip, radiusKm === km && { backgroundColor: C.amber }]}
            >
              <Text style={[styles.miniChipTxt, radiusKm === km && { color: "#061829" }]}>{`${km} km`}</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => void checkGps()} style={[styles.pillBtn, { backgroundColor: C.cyan }]}>
            <Ionicons name="navigate" size={12} color={C.onAccent} />
            <Text style={[styles.pillBtnTxt, { color: C.onAccent }]}>Check GPS</Text>
          </Pressable>
          {[30, 60].map((m) => (
            <Pressable
              key={m}
              onPress={() => {
                setAlarmFired(false);
                setSecondsLeft(m * 60);
              }}
              style={styles.miniChip}
            >
              <Text style={styles.miniChipTxt}>{m >= 60 ? `${m / 60}h` : `${m}m`}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.note}>
          {alarmFired
            ? `Wake up! Approaching ${targetStation.name} (${targetStation.code}).`
            : secondsLeft !== null
              ? `Timer active · ${fmtTimer(secondsLeft)} left`
              : gpsMsg ?? `Target: ${targetStation.name} (${targetStation.code}) · Foreground check & timer.`}
        </Text>
      </View>

      {/* Visual Coach Position Rake Strip */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Coach Rake (UR Highlighted)</Text>
          <Pressable
            onPress={() => setFlipEngine((v) => !v)}
            style={[styles.miniChip, { backgroundColor: C.amberSoft, borderColor: `${C.amber}66`, borderWidth: 1 }]}
          >
            <Text style={[styles.miniChipTxt, { color: C.amber }]}>⇄ Flip Engine</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {(Object.keys(RAKE_PRESETS) as Array<keyof typeof RAKE_PRESETS>).map((k) => (
            <Pressable
              key={k}
              onPress={() => setRakeKey(k)}
              style={[styles.chip, rakeKey === k && { backgroundColor: C.cyan, borderColor: C.cyan }]}
            >
              <Text style={[styles.chipTxt, rakeKey === k && { color: C.onAccent }]}>{RAKE_PRESETS[k].label}</Text>
            </Pressable>
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
          {displayCoaches.map((c, idx) => {
            const st = coachColors(c.kind);
            return (
              <View key={`${c.code}-${idx}`} style={[styles.coachBox, { backgroundColor: st.bg, borderColor: st.bd }]}>
                <Text style={[styles.coachCode, { color: st.fg }]}>{c.code}</Text>
                <Text style={[styles.coachNum, { color: st.fg }]}>{`#${idx + 1}`}</Text>
              </View>
            );
          })}
        </ScrollView>
        <Text style={styles.note}>{rake.note}</Text>
      </View>

      {/* Seat & Berth Finder */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Offline Seat &amp; Berth Finder</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {COACH_CLASSES.map((c) => (
            <Pressable
              key={c.id}
              onPress={() => {
                setCoachClass(c.id);
                if (Number(seatInput) > c.maxSeats) setSeatInput(String(c.maxSeats));
              }}
              style={[styles.chip, coachClass === c.id && { backgroundColor: C.cyan, borderColor: C.cyan }]}
            >
              <Text style={[styles.chipTxt, coachClass === c.id && { color: C.onAccent }]}>{c.id}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.inputRow}>
          <TextInput
            value={seatInput}
            onChangeText={(t) => setSeatInput(t.replace(/\D/g, "").slice(0, 3))}
            placeholder={`1–${berth.maxSeats}`}
            placeholderTextColor={C.textMuted}
            keyboardType="number-pad"
            style={[styles.input, { maxWidth: 96, textAlign: "center", fontWeight: "700" }]}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.berthTitle, { color: C.emerald }]}>{`${berth.label} (${berth.code})`}</Text>
            <Text style={styles.note}>{`Bay ${berth.bay} · ${berth.side}`}</Text>
          </View>
        </View>
        <Text style={styles.note}>{berth.tip}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {berth.baySeats.map((bs) => (
            <Pressable
              key={bs.seat}
              onPress={() => setSeatInput(String(bs.seat))}
              style={[
                styles.seatBox,
                bs.isTarget
                  ? { backgroundColor: "#FBBF24", borderColor: "#D97706" }
                  : { backgroundColor: bs.isSide ? C.cyanSoft : C.surface2, borderColor: C.border },
              ]}
            >
              <Text style={[styles.seatNum, { color: bs.isTarget ? "#061829" : C.text }]}>{bs.seat}</Text>
              <Text style={[styles.seatCode, { color: bs.isTarget ? "#061829" : C.textSub }]}>{bs.code}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Station Code Directory */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{`Station Code Directory (${MAJOR_STATIONS.length} Hubs)`}</Text>
        <TextInput
          value={stQuery}
          onChangeText={setStQuery}
          placeholder="Search code or city (e.g. ADI, JP, NDLS)"
          placeholderTextColor={C.textMuted}
          style={styles.input}
        />
        <View style={{ gap: 6 }}>
          {stations.map((s) => (
            <View key={s.code} style={styles.stRow}>
              <View style={styles.stBadge}>
                <Text style={styles.stBadgeTxt}>{s.code}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stName} numberOfLines={1}>{s.name}</Text>
                <Text style={styles.note}>{`${s.city}, ${s.state}`}</Text>
              </View>
              <Pressable onPress={() => void copyCode(s.code)} style={styles.miniChip}>
                <Text style={styles.miniChipTxt}>{copiedCode === s.code ? "Copied" : "Copy"}</Text>
              </Pressable>
              {onUseStationDest ? (
                <Pressable onPress={() => onUseStationDest(s.city)} style={[styles.miniChip, { backgroundColor: C.cyan }]}>
                  <Text style={[styles.miniChipTxt, { color: C.onAccent }]}>Use</Text>
                </Pressable>
              ) : null}
              {onOpenRoutes && s.city !== "Ahmedabad" ? (
                <Pressable onPress={() => onOpenRoutes("Ahmedabad", s.city)} style={[styles.miniChip, { backgroundColor: C.emeraldSoft }]}>
                  <Text style={[styles.miniChipTxt, { color: C.emerald }]}>Route</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const makeStyles = (C: ThemePalette, isDark: boolean) =>
  StyleSheet.create({
    card: {
      borderRadius: RADIUS.r16,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      padding: 13,
      gap: 9,
    },
    kicker: { ...MONO, fontSize: 10, fontWeight: "700", letterSpacing: 0.8 },
    cardTitle: { fontSize: 13.5, fontWeight: "700", color: C.text },
    note: { fontSize: 11.5, color: C.textSub, lineHeight: 16 },
    rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    inputRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    input: {
      flex: 1,
      height: 38,
      borderRadius: RADIUS.r12,
      backgroundColor: C.surface2,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: 11,
      color: C.text,
      fontSize: 12.5,
    },
    actBtn: { height: 38, paddingHorizontal: 14, borderRadius: RADIUS.r12, alignItems: "center", justifyContent: "center" },
    actBtnTxt: { fontSize: 12, fontWeight: "700" },
    pillBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 6.5,
      borderRadius: RADIUS.full,
    },
    pillBtnTxt: { fontSize: 11.5, fontWeight: "700" },
    chip: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
      backgroundColor: C.surface2,
      borderWidth: 1,
      borderColor: C.border,
    },
    chipTxt: { ...MONO, fontSize: 10.5, fontWeight: "700", color: C.textSub },
    miniChip: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: RADIUS.r8,
      backgroundColor: C.surface2,
    },
    miniChipTxt: { ...MONO, fontSize: 10, fontWeight: "700", color: C.textSub },
    coachBox: {
      width: 44,
      height: 44,
      borderRadius: 10,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    coachCode: { ...MONO, fontSize: 10.5, fontWeight: "700" },
    coachNum: { ...MONO, fontSize: 8.5, opacity: 0.78 },
    berthTitle: { fontSize: 14, fontWeight: "700" },
    seatBox: {
      width: 48,
      paddingVertical: 6,
      borderRadius: 9,
      borderWidth: 1,
      alignItems: "center",
    },
    seatNum: { ...MONO, fontSize: 12, fontWeight: "700" },
    seatCode: { ...MONO, fontSize: 9, fontWeight: "700" },
    stRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: C.border,
    },
    stBadge: {
      paddingHorizontal: 7,
      paddingVertical: 4,
      borderRadius: 7,
      backgroundColor: isDark ? "#38BDF8" : "#0F1D2B",
    },
    stBadgeTxt: { ...MONO, fontSize: 10, fontWeight: "700", color: isDark ? "#061829" : "#FFFFFF" },
    stName: { fontSize: 12.5, fontWeight: "700", color: C.text },
  });
