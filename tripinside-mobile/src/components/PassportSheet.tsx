import React, { useMemo } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import DESTINATIONS_RAW from "../data/destinations.json";
import { AnimatedMeter, CountUpText } from "./MotionPrimitives";
import { AmbientGlow, TopoBackdrop } from "./AtlasGraphics";
import { C, MONO, RADIUS } from "../theme/obsidian";
import type { Destination, Trip } from "../types";

const DESTINATIONS = DESTINATIONS_RAW as Destination[];
const REGIONS = ["India", "Asia", "Europe", "Middle East", "Africa", "Americas", "Oceania"];

interface PassportSheetProps {
  visible: boolean;
  trips: Trip[];
  wishlist: string[];
  packPct: number;
  planBUsed: boolean;
  onClose: () => void;
}

export function PassportSheet({
  visible,
  trips,
  wishlist,
  packPct,
  planBUsed,
  onClose,
}: PassportSheetProps) {
  const stampedCities = useMemo(() => {
    const names = new Set<string>();
    const out: Array<{ name: string; country: string; region: string; kind: "trip" | "saved" }> = [];
    for (const t of trips) {
      for (const c of t.cities) {
        if (!names.has(c.name.toLowerCase())) {
          names.add(c.name.toLowerCase());
          const match = DESTINATIONS.find((d) => d.name.toLowerCase() === c.name.toLowerCase());
          out.push({ name: c.name, country: c.country, region: match?.region ?? "Global", kind: "trip" });
        }
      }
    }
    for (const wid of wishlist) {
      const d = DESTINATIONS.find((x) => x.id === wid);
      if (d && !names.has(d.name.toLowerCase())) {
        names.add(d.name.toLowerCase());
        out.push({ name: d.name, country: d.country, region: d.region, kind: "saved" });
      }
    }
    return out;
  }, [trips, wishlist]);

  const countriesCount = useMemo(
    () => new Set(stampedCities.map((s) => s.country.toLowerCase())).size,
    [stampedCities]
  );

  const score = trips.length * 120 + wishlist.length * 40 + (planBUsed ? 100 : 0) + (packPct >= 50 ? 80 : 0);
  const rank =
    score >= 600 ? "Atlas Legend" : score >= 380 ? "Globetrotter" : score >= 200 ? "Pathfinder" : "Explorer";

  const achievements = [
    { id: "a1", label: "First Itinerary", desc: "Have at least 1 active trip", done: trips.length >= 1, color: C.cyan },
    { id: "a2", label: "Multi-City Pro", desc: "Manage 2+ trips inside app", done: trips.length >= 2, color: C.amber },
    { id: "a3", label: "Bucket List Builder", desc: "Save 3+ dream destinations", done: wishlist.length >= 3, color: C.coral },
    { id: "a4", label: "Prepared Traveler", desc: "Pack 50%+ of your checklist", done: packPct >= 50, color: C.emerald },
    { id: "a5", label: "Plan B Ready", desc: "Test or activate a backup swap", done: planBUsed, color: "#A78BFA" },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <AmbientGlow color="#F59E0B" opacity={0.18} size={300} style={{ top: -90, right: -80 }} />
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 140 }} pointerEvents="none">
            <TopoBackdrop opacity={0.22} />
          </View>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View>
              <Text style={styles.kicker}>VIRTUAL PASSPORT · {rank.toUpperCase()}</Text>
              <Text style={styles.title}>Your Travel Atlas</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close passport">
              <Ionicons name="close" size={20} color={C.text} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {/* Summary KPI Row */}
            <View style={styles.kpiRow}>
              <View style={styles.kpiBox}>
                <CountUpText target={stampedCities.length} style={[styles.kpiVal, { color: C.cyan }]} />
                <Text style={styles.kpiLbl}>Stamps</Text>
              </View>
              <View style={styles.kpiBox}>
                <CountUpText target={countriesCount} style={[styles.kpiVal, { color: C.amber }]} />
                <Text style={styles.kpiLbl}>Countries</Text>
              </View>
              <View style={styles.kpiBox}>
                <CountUpText target={score} style={[styles.kpiVal, { color: C.emerald }]} />
                <Text style={styles.kpiLbl}>Atlas XP</Text>
              </View>
            </View>

            {/* Digital Passport Stamps */}
            <Text style={styles.secTitle}>Collected Stamps</Text>
            <View style={styles.stampGrid}>
              {stampedCities.map((s, idx) => {
                const tilt = idx % 2 === 0 ? "-3deg" : "3deg";
                const col = s.kind === "trip" ? C.emerald : C.cyan;
                return (
                  <View
                    key={`${s.name}-${idx}`}
                    style={[
                      styles.stamp,
                      { borderColor: col, transform: [{ rotate: tilt }] },
                    ]}
                  >
                    <Text style={[styles.stampTop, { color: col }]}>
                      {s.kind === "trip" ? "PLANNED" : "WISHLIST"}
                    </Text>
                    <Text style={styles.stampCity} numberOfLines={1}>{s.name.toUpperCase()}</Text>
                    <Text style={styles.stampCountry} numberOfLines={1}>{s.country}</Text>
                  </View>
                );
              })}
            </View>

            {/* Regional Coverage */}
            <Text style={styles.secTitle}>World Coverage</Text>
            <View style={styles.card}>
              {REGIONS.map((reg) => {
                const total = DESTINATIONS.filter((d) => d.region === reg).length;
                const hit = stampedCities.filter((s) => s.region === reg).length;
                const pct = total ? Math.min(100, Math.round((hit / total) * 100)) : 0;
                return (
                  <View key={reg} style={styles.regRow}>
                    <View style={styles.regHead}>
                      <Text style={styles.regName}>{reg}</Text>
                      <Text style={styles.regCount}>{hit} / {total}</Text>
                    </View>
                    <AnimatedMeter value={pct} color={hit > 0 ? C.cyan : C.textMuted} delay={80} />
                  </View>
                );
              })}
            </View>

            {/* Achievements */}
            <Text style={styles.secTitle}>Milestones</Text>
            <View style={{ gap: 8 }}>
              {achievements.map((a) => (
                <View key={a.id} style={[styles.achRow, a.done && { borderColor: `${a.color}66` }]}>
                  <View style={[styles.achIcon, { backgroundColor: a.done ? `${a.color}26` : C.surface2 }]}>
                    <Ionicons
                      name={a.done ? "trophy" : "lock-closed-outline"}
                      size={18}
                      color={a.done ? a.color : C.textMuted}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.achTitle, !a.done && { color: C.textSub }]}>{a.label}</Text>
                    <Text style={styles.achDesc}>{a.desc}</Text>
                  </View>
                  {a.done ? (
                    <Ionicons name="checkmark-circle" size={18} color={a.color} />
                  ) : null}
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.78)", justifyContent: "flex-end" },
  sheet: {
    maxHeight: "90%", backgroundColor: C.bg,
    borderTopLeftRadius: 30, borderTopRightRadius: 30,
    borderWidth: 1, borderColor: C.border, paddingBottom: 24, overflow: "hidden",
  },
  handle: {
    alignSelf: "center", width: 42, height: 4, borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.22)", marginTop: 10,
  },
  head: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 18, paddingTop: 14, paddingBottom: 12,
  },
  kicker: { ...MONO, fontSize: 10, color: C.amber, fontWeight: "700", letterSpacing: 1.4 },
  title: { fontSize: 22, fontWeight: "700", color: C.text, marginTop: 2 },
  closeBtn: {
    width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center",
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
  },
  body: { paddingHorizontal: 18, gap: 14, paddingBottom: 24 },
  kpiRow: { flexDirection: "row", gap: 10 },
  kpiBox: {
    flex: 1, backgroundColor: C.surface, borderRadius: RADIUS.md, paddingVertical: 14,
    alignItems: "center", borderWidth: 1, borderColor: C.border,
  },
  kpiVal: { ...MONO, fontSize: 22, fontWeight: "700" },
  kpiLbl: { fontSize: 11, color: C.textSub, marginTop: 2 },
  secTitle: { fontSize: 15, fontWeight: "700", color: C.text, marginTop: 4 },
  stampGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stamp: {
    width: "48%", borderWidth: 1.5, borderStyle: "dashed", borderRadius: 12,
    paddingVertical: 10, paddingHorizontal: 12, backgroundColor: C.surface,
  },
  stampTop: { ...MONO, fontSize: 9, fontWeight: "700", letterSpacing: 1.2 },
  stampCity: { ...MONO, fontSize: 15, fontWeight: "700", color: C.text, marginTop: 2 },
  stampCountry: { fontSize: 11, color: C.textSub, marginTop: 1 },
  card: {
    backgroundColor: C.surface, borderRadius: RADIUS.lg, padding: 14,
    borderWidth: 1, borderColor: C.border, gap: 10,
  },
  regRow: { gap: 4 },
  regHead: { flexDirection: "row", justifyContent: "space-between" },
  regName: { fontSize: 12, fontWeight: "700", color: C.text },
  regCount: { ...MONO, fontSize: 11, color: C.textSub },
  achRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: C.surface, borderRadius: RADIUS.md, padding: 12,
    borderWidth: 1, borderColor: C.border,
  },
  achIcon: { width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  achTitle: { fontSize: 14, fontWeight: "700", color: C.text },
  achDesc: { fontSize: 11, color: C.textSub, marginTop: 1 },
});
