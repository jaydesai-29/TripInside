import React, { useState } from "react";
import {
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
import * as Haptics from "expo-haptics";
import DESTINATIONS_RAW from "../data/destinations.json";
import { money } from "../lib/format";
import { C, MONO, RADIUS } from "../theme/obsidian";
import type { CurrencyCode, Destination, Trip } from "../types";

const DESTINATIONS = DESTINATIONS_RAW as Destination[];
const QUICK_DEST_IDS = ["goa", "leh", "tokyo", "paris", "bali", "dubai", "santorini", "fiji", "kyoto"];

interface TripSwitcherSheetProps {
  visible: boolean;
  trips: Trip[];
  activeTripId: string;
  currency: CurrencyCode;
  onClose: () => void;
  onSelectTrip: (id: string) => void;
  onCreateTrip: (trip: Trip) => void;
  onDeleteTrip: (id: string) => void;
}

export function TripSwitcherSheet({
  visible,
  trips,
  activeTripId,
  currency,
  onClose,
  onSelectTrip,
  onCreateTrip,
  onDeleteTrip,
}: TripSwitcherSheetProps) {
  const [title, setTitle] = useState("");
  const [destId, setDestId] = useState("goa");
  const [travelers, setTravelers] = useState("2");

  const handleCreate = () => {
    const dest = DESTINATIONS.find((d) => d.id === destId) ?? DESTINATIONS[0];
    const count = Math.max(1, Math.min(20, Number(travelers) || 2));
    const cityId = `city_${Date.now()}`;
    const start = new Date();
    start.setDate(start.getDate() + 14);
    const end = new Date(start);
    end.setDate(end.getDate() + dest.suggestedDays);

    const newTrip: Trip = {
      id: `trip_${Date.now()}`,
      title: title.trim() || `${dest.name} Escape`,
      description: dest.tagline,
      startDate: start.toISOString().slice(0, 10),
      endDate: end.toISOString().slice(0, 10),
      travelers: count,
      budgetUsd: dest.avgDailyUsd * dest.suggestedDays * count,
      cities: [{ id: cityId, name: dest.name, country: dest.country, days: dest.suggestedDays }],
      activities: dest.highlights.map((h, i) => ({
        id: `act_${Date.now()}_${i}`,
        cityId,
        dayIndex: Math.floor(i / 2),
        title: h.title,
        category: h.category,
        startTime: h.startTime,
        endTime: h.endTime,
        costUsd: h.costUsd,
        notes: h.notes,
      })),
    };

    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onCreateTrip(newTrip);
    setTitle("");
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View>
              <Text style={styles.kicker}>MY TRIPS ({trips.length})</Text>
              <Text style={styles.title}>Switch or create a trip</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close trips switcher" style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={C.text} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            {trips.map((t) => {
              const active = t.id === activeTripId;
              const est = t.activities.reduce((s, a) => s + a.costUsd, 0) * Math.max(1, t.travelers);
              return (
                <Pressable
                  key={t.id}
                  onPress={() => {
                    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    onSelectTrip(t.id);
                    onClose();
                  }}
                  style={[styles.tripRow, active && styles.tripRowActive]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.tripTitle} numberOfLines={1}>{t.title}</Text>
                    <Text style={styles.tripMeta}>
                      {t.cities.map((c) => c.name).join(" → ")} · {t.travelers}p · {money(est, currency)}
                    </Text>
                  </View>
                  {active ? (
                    <Ionicons name="checkmark-circle" size={20} color={C.emerald} />
                  ) : trips.length > 1 ? (
                    <Pressable onPress={() => onDeleteTrip(t.id)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Delete trip ${t.title}`}>
                      <Ionicons name="trash-outline" size={18} color={C.textMuted} />
                    </Pressable>
                  ) : null}
                </Pressable>
              );
            })}

            {/* Instant 1-Tap Trip Creator */}
            <View style={styles.createCard}>
              <Text style={styles.createTitle}>+ Build New Trip Instantly</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Trip name (optional, e.g. Monsoon Goa)"
                placeholderTextColor={C.textMuted}
                style={styles.input}
              />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.destRow}>
                {QUICK_DEST_IDS.map((id) => {
                  const d = DESTINATIONS.find((x) => x.id === id);
                  if (!d) return null;
                  const on = destId === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => setDestId(id)}
                      style={[styles.dPill, on && { backgroundColor: C.cyan, borderColor: C.cyan }]}
                    >
                      <Text style={[styles.dText, on && { color: "#061829" }]}>{d.name}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={styles.createFoot}>
                <View style={styles.travBox}>
                  <Text style={styles.travLbl}>Travelers</Text>
                  <TextInput
                    value={travelers}
                    onChangeText={setTravelers}
                    keyboardType="numeric"
                    style={styles.travInput}
                  />
                </View>
                <Pressable onPress={handleCreate} style={styles.createBtn}>
                  <Ionicons name="sparkles" size={16} color="#061829" />
                  <Text style={styles.createBtnText}>Generate Trip</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.76)", justifyContent: "flex-end" },
  sheet: {
    maxHeight: "86%", backgroundColor: C.bg,
    borderTopLeftRadius: 30, borderTopRightRadius: 30,
    borderWidth: 1, borderColor: C.border, paddingBottom: 24,
  },
  handle: {
    alignSelf: "center", width: 42, height: 4, borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.22)", marginTop: 10,
  },
  head: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 18, paddingTop: 14, paddingBottom: 12,
  },
  kicker: { ...MONO, fontSize: 10, color: C.cyan, fontWeight: "700", letterSpacing: 1.4 },
  title: { fontSize: 22, fontWeight: "700", color: C.text, marginTop: 2 },
  closeBtn: {
    width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center",
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
  },
  body: { paddingHorizontal: 18, gap: 10, paddingBottom: 20 },
  tripRow: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: C.surface, borderRadius: RADIUS.md, padding: 14,
    borderWidth: 1, borderColor: C.border,
  },
  tripRowActive: { borderColor: "rgba(16,185,129,0.5)", backgroundColor: "rgba(16,185,129,0.08)" },
  tripTitle: { fontSize: 15, fontWeight: "700", color: C.text },
  tripMeta: { ...MONO, fontSize: 11, color: C.textSub, marginTop: 3 },
  createCard: {
    marginTop: 8, backgroundColor: C.surface, borderRadius: RADIUS.lg, padding: 16,
    borderWidth: 1, borderColor: C.borderStrong, gap: 10,
  },
  createTitle: { fontSize: 15, fontWeight: "700", color: C.cyan },
  input: {
    height: 42, borderRadius: RADIUS.sm, paddingHorizontal: 12,
    backgroundColor: C.surface2, color: C.text, fontSize: 13,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.06)",
  },
  destRow: { gap: 8 },
  dPill: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.pill,
    backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
  },
  dText: { fontSize: 12, fontWeight: "700", color: C.textSub },
  createFoot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 4 },
  travBox: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: C.surface2, borderRadius: RADIUS.sm, paddingHorizontal: 12, height: 42,
    borderWidth: 1, borderColor: C.border,
  },
  travLbl: { fontSize: 12, color: C.textSub, fontWeight: "600" },
  travInput: { ...MONO, color: C.text, fontSize: 14, fontWeight: "700", width: 28, textAlign: "center" },
  createBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    height: 42, borderRadius: RADIUS.pill, backgroundColor: C.amber,
  },
  createBtnText: { fontSize: 13, fontWeight: "700", color: "#061829" },
});
