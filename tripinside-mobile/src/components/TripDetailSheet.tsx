import React, { useMemo, useState } from "react";
import {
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
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { FX, money } from "../lib/format";
import { AnimatedMeter } from "./MotionPrimitives";
import { AmbientGlow } from "./AtlasGraphics";
import { C, MONO, RADIUS } from "../theme/obsidian";
import type { ActivityItem, CurrencyCode, Trip } from "../types";

export interface SplitExpense {
  id: string;
  label: string;
  paidBy: string;
  amountLocal: number;
}

export interface PackItem {
  id: string;
  label: string;
  done: boolean;
}

interface TripDetailSheetProps {
  visible: boolean;
  trip: Trip;
  currency: CurrencyCode;
  expenses: SplitExpense[];
  packItems: PackItem[];
  onClose: () => void;
  onAddStop: (item: ActivityItem) => void;
  onDeleteStop: (id: string) => void;
  onAddExpense: (exp: SplitExpense) => void;
  onDeleteExpense: (id: string) => void;
  onTogglePack: (id: string) => void;
  onAddPack: (label: string) => void;
  onDeletePack: (id: string) => void;
}

const MEMBERS = ["You", "Friend 1", "Friend 2"];

function computeSettlements(expenses: SplitExpense[], members: string[]) {
  if (expenses.length === 0) return [];
  const total = expenses.reduce((s, e) => s + e.amountLocal, 0);
  const share = total / members.length;
  const bal = members.map((m) => ({
    name: m,
    net: expenses.filter((e) => e.paidBy === m).reduce((s, e) => s + e.amountLocal, 0) - share,
  }));
  const debtors = bal.filter((b) => b.net < -0.5).sort((a, b) => a.net - b.net);
  const creditors = bal.filter((b) => b.net > 0.5).sort((a, b) => b.net - a.net);
  const out: Array<{ from: string; to: string; amt: number }> = [];
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(-debtors[i].net, creditors[j].net);
    out.push({ from: debtors[i].name, to: creditors[j].name, amt: Math.round(pay) });
    debtors[i].net += pay;
    creditors[j].net -= pay;
    if (Math.abs(debtors[i].net) < 0.5) i++;
    if (Math.abs(creditors[j].net) < 0.5) j++;
  }
  return out;
}

export function TripDetailSheet({
  visible,
  trip,
  currency,
  expenses,
  packItems,
  onClose,
  onAddStop,
  onDeleteStop,
  onAddExpense,
  onDeleteExpense,
  onTogglePack,
  onAddPack,
  onDeletePack,
}: TripDetailSheetProps) {
  const [subTab, setSubTab] = useState<"days" | "split" | "pack">("days");
  const [dayFilter, setDayFilter] = useState<number | "all">("all");
  const [stopTitle, setStopTitle] = useState("");
  const [stopTime, setStopTime] = useState("11:00");
  const [stopCostLocal, setStopCostLocal] = useState("500");
  const [packText, setPackText] = useState("");

  const [expLabel, setExpLabel] = useState("");
  const [expAmt, setExpAmt] = useState("");
  const [paidBy, setPaidBy] = useState("You");

  const cityById = useMemo(
    () => new Map(trip.cities.map((c) => [c.id, c.name])),
    [trip.cities]
  );

  const grouped = useMemo(() => {
    const map = new Map<number, ActivityItem[]>();
    for (const act of trip.activities) {
      const list = map.get(act.dayIndex) ?? [];
      list.push(act);
      map.set(act.dayIndex, list);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [trip.activities]);

  const settlements = useMemo(() => computeSettlements(expenses, MEMBERS), [expenses]);
  const expTotal = expenses.reduce((s, e) => s + e.amountLocal, 0);
  const packedCount = packItems.filter((p) => p.done).length;
  const packPct = packItems.length ? Math.round((packedCount / packItems.length) * 100) : 0;

  const handleShare = async () => {
    const settleLines = settlements.map(
      (s) => `  • ${s.from} pays ${s.to} ${FX[currency].symbol}${Math.round(s.amt)}`
    );
    const lines = [
      `TripInside · ${trip.title}`,
      `${trip.cities.map((c) => c.name).join(" → ")} · ${trip.travelers} travelers · Packing ${packPct}%`,
      "",
      ...grouped.flatMap(([day, acts]) => [
        `Day ${day + 1}:`,
        ...acts.map((a) => `  • ${a.startTime} — ${a.title} (${money(a.costUsd, currency)})`),
        "",
      ]),
      ...(settleLines.length > 0 ? ["Split settlement:", ...settleLines, ""] : []),
      "Planned inside TripInside",
    ];
    try {
      await Share.share({ message: lines.join("\n") });
    } catch {
      // ignore cancel
    }
  };

  const handleAddStop = () => {
    const title = stopTitle.trim();
    if (!title) return;
    const localNum = Math.max(0, Number(stopCostLocal) || 0);
    const costUsd = Math.round((localNum / FX[currency].rate) * 100) / 100;
    onAddStop({
      id: `act_${Date.now()}`,
      cityId: trip.cities[0]?.id ?? "city_1",
      dayIndex: grouped[0]?.[0] ?? 0,
      title,
      category: "other",
      startTime: stopTime.trim() || "11:00",
      endTime: "12:30",
      costUsd,
      notes: "Added on Android",
    });
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setStopTitle("");
    setStopCostLocal("500");
  };

  const handleAddExp = () => {
    const label = expLabel.trim();
    const amt = Math.round(Number(expAmt) || 0);
    if (!label || amt <= 0) return;
    onAddExpense({ id: `exp_${Date.now()}`, label, paidBy, amountLocal: amt });
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setExpLabel("");
    setExpAmt("");
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <AmbientGlow color="#38BDF8" opacity={0.16} size={280} style={{ top: -90, left: -80 }} />
          {/* Sheet Header */}
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>Active trip</Text>
              <Text style={styles.title} numberOfLines={1}>{trip.title}</Text>
            </View>
            <Pressable onPress={() => void handleShare()} hitSlop={8} accessibilityRole="button" style={styles.iconBtn} accessibilityLabel="Share itinerary">
              <Ionicons name="share-social-outline" size={18} color={C.cyan} />
            </Pressable>
            <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" style={styles.iconBtn} accessibilityLabel="Close itinerary">
              <Ionicons name="close" size={20} color={C.text} />
            </Pressable>
          </View>

          {/* Segmented Tabs */}
          <View style={styles.segRow}>
            <Pressable onPress={() => setSubTab("days")} accessibilityRole="tab" accessibilityState={{ selected: subTab === "days" }} style={[styles.segBtn, subTab === "days" && styles.segOn]}>
              <Text style={[styles.segText, subTab === "days" && { color: "#061829" }]}>
                Plan ({trip.activities.length})
              </Text>
            </Pressable>
            <Pressable onPress={() => setSubTab("split")} accessibilityRole="tab" accessibilityState={{ selected: subTab === "split" }} style={[styles.segBtn, subTab === "split" && styles.segOn]}>
              <Text style={[styles.segText, subTab === "split" && { color: "#061829" }]}>
                Split ({expenses.length})
              </Text>
            </Pressable>
            <Pressable onPress={() => setSubTab("pack")} accessibilityRole="tab" accessibilityState={{ selected: subTab === "pack" }} style={[styles.segBtn, subTab === "pack" && styles.segOn]}>
              <Text style={[styles.segText, subTab === "pack" && { color: "#061829" }]}>
                Pack ({packedCount}/{packItems.length})
              </Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            {subTab === "days" ? (
              <>
                <View style={styles.addCard}>
                  <Text style={styles.addHead}>Add stop</Text>
                  <TextInput
                    value={stopTitle}
                    onChangeText={setStopTitle}
                    placeholder="e.g. Rooftop chai at Hawa Mahal"
                    placeholderTextColor={C.textMuted}
                    style={styles.input}
                  />
                  <View style={styles.addRow}>
                    <TextInput
                      value={stopTime}
                      onChangeText={setStopTime}
                      placeholder="11:00"
                      placeholderTextColor={C.textMuted}
                      style={[styles.input, { flex: 0.7 }]}
                    />
                    <TextInput
                      value={stopCostLocal}
                      onChangeText={setStopCostLocal}
                      keyboardType="numeric"
                      placeholder={`Cost (${FX[currency].symbol})`}
                      placeholderTextColor={C.textMuted}
                      style={[styles.input, { flex: 1 }]}
                    />
                    <Pressable onPress={handleAddStop} style={styles.addBtn}>
                      <Ionicons name="add" size={20} color="#061829" />
                    </Pressable>
                  </View>
                </View>

                {grouped.length > 1 ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                    <Pressable
                      onPress={() => setDayFilter("all")}
                      style={[styles.payerPill, dayFilter === "all" && { backgroundColor: C.cyanSoft, borderColor: C.cyan }]}
                    >
                      <Text style={[styles.payerText, dayFilter === "all" && { color: C.cyan }]}>All Days</Text>
                    </Pressable>
                    {grouped.map(([day]) => (
                      <Pressable
                        key={`df-${day}`}
                        onPress={() => setDayFilter(day)}
                        style={[styles.payerPill, dayFilter === day && { backgroundColor: C.amberSoft, borderColor: C.amber }]}
                      >
                        <Text style={[styles.payerText, dayFilter === day && { color: C.amber }]}>Day {day + 1}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                ) : null}

                {grouped
                  .filter(([day]) => dayFilter === "all" || day === dayFilter)
                  .map(([day, acts]) => (
                  <View key={day} style={{ gap: 8 }}>
                    <Text style={styles.dayLabel}>DAY {day + 1}</Text>
                    {acts.map((act) => {
                      const dotCol =
                        act.category === "food"
                          ? C.amber
                          : act.category === "lodging"
                            ? "#A78BFA"
                            : act.category === "sightseeing"
                              ? C.cyan
                              : C.emerald;
                      return (
                        <View key={act.id} style={styles.actRow}>
                          <View style={{ width: 4, height: 32, borderRadius: 2, backgroundColor: dotCol }} />
                          <Text style={styles.actTime}>{act.startTime}</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.actTitle}>{act.title}</Text>
                            <Text style={styles.actMeta}>
                              {cityById.get(act.cityId) ?? "Stop"} · {money(act.costUsd, currency)}
                            </Text>
                          </View>
                          <Pressable onPress={() => onDeleteStop(act.id)} hitSlop={8}>
                            <Ionicons name="trash-outline" size={16} color={C.textMuted} />
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                ))}
              </>
            ) : subTab === "split" ? (
              <>
                <View style={styles.addCard}>
                  <Text style={styles.addHead}>Log Shared Expense</Text>
                  <TextInput
                    value={expLabel}
                    onChangeText={setExpLabel}
                    placeholder="e.g. Ambrai Dinner, Cab, Tickets"
                    placeholderTextColor={C.textMuted}
                    style={styles.input}
                  />
                  <View style={styles.addRow}>
                    <TextInput
                      value={expAmt}
                      onChangeText={setExpAmt}
                      keyboardType="numeric"
                      placeholder={`Amount (${FX[currency].symbol})`}
                      placeholderTextColor={C.textMuted}
                      style={[styles.input, { flex: 1 }]}
                    />
                    <Pressable onPress={handleAddExp} style={styles.addBtn}>
                      <Ionicons name="add" size={20} color="#061829" />
                    </Pressable>
                  </View>
                  <View style={styles.payerRow}>
                    {MEMBERS.map((m) => (
                      <Pressable
                        key={m}
                        onPress={() => setPaidBy(m)}
                        style={[styles.payerPill, paidBy === m && { backgroundColor: C.cyanSoft, borderColor: C.cyan }]}
                      >
                        <Text style={[styles.payerText, paidBy === m && { color: C.cyan }]}>{m}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                <View style={styles.settleBox}>
                  <Text style={styles.settleHead}>
                    Total: {FX[currency].symbol}{expTotal.toLocaleString("en-IN")} · Minimal Settlements
                  </Text>
                  {settlements.length === 0 ? (
                    <Text style={styles.settleEmpty}>All squared up — add a shared expense above.</Text>
                  ) : (
                    settlements.map((s, idx) => (
                      <View key={idx} style={styles.settleRow}>
                        <Text style={styles.settleTxt}>
                          <Text style={{ color: C.text, fontWeight: "700" }}>{s.from}</Text> pays{" "}
                          <Text style={{ color: C.cyan, fontWeight: "700" }}>{s.to}</Text>
                        </Text>
                        <Text style={styles.settleAmt}>
                          {FX[currency].symbol}{s.amt.toLocaleString("en-IN")}
                        </Text>
                      </View>
                    ))
                  )}
                </View>

                {expenses.map((e) => (
                  <View key={e.id} style={styles.actRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.actTitle}>{e.label}</Text>
                      <Text style={styles.actMeta}>Paid by {e.paidBy}</Text>
                    </View>
                    <Text style={styles.expVal}>
                      {FX[currency].symbol}{e.amountLocal.toLocaleString("en-IN")}
                    </Text>
                    <Pressable onPress={() => onDeleteExpense(e.id)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={16} color={C.textMuted} />
                    </Pressable>
                  </View>
                ))}
              </>
            ) : (
              <>
                <View style={styles.addCard}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={styles.addHead}>Packing Readiness</Text>
                    <Text style={[styles.expVal, { color: C.emerald }]}>{packPct}%</Text>
                  </View>
                  <AnimatedMeter value={packPct} color={C.emerald} delay={40} />
                  <View style={styles.addRow}>
                    <TextInput
                      value={packText}
                      onChangeText={setPackText}
                      placeholder="Add item (e.g. Power bank, Sunscreen)"
                      placeholderTextColor={C.textMuted}
                      style={[styles.input, { flex: 1 }]}
                    />
                    <Pressable
                      onPress={() => {
                        const v = packText.trim();
                        if (!v) return;
                        if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        onAddPack(v);
                        setPackText("");
                      }}
                      style={styles.addBtn}
                    >
                      <Ionicons name="add" size={20} color="#061829" />
                    </Pressable>
                  </View>
                </View>

                {packItems.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => {
                      if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      onTogglePack(p.id);
                    }}
                    style={[styles.actRow, p.done && { opacity: 0.65, borderColor: "rgba(16,185,129,0.34)" }]}
                  >
                    <Ionicons
                      name={p.done ? "checkbox" : "square-outline"}
                      size={20}
                      color={p.done ? C.emerald : C.textSub}
                    />
                    <Text
                      style={[
                        styles.actTitle,
                        { flex: 1 },
                        p.done && { textDecorationLine: "line-through", color: C.textSub },
                      ]}
                    >
                      {p.label}
                    </Text>
                    <Pressable onPress={() => onDeletePack(p.id)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={16} color={C.textMuted} />
                    </Pressable>
                  </Pressable>
                ))}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", justifyContent: "flex-end" },
  sheet: {
    maxHeight: "90%", backgroundColor: C.bg,
    borderTopLeftRadius: 30, borderTopRightRadius: 30,
    borderWidth: 1, borderColor: C.border, paddingBottom: 24, overflow: "hidden",
  },
  handle: {
    alignSelf: "center", width: 42, height: 4, borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.22)", marginTop: 10,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 10 },
  kicker: { ...MONO, fontSize: 10, color: C.cyan, fontWeight: "700", letterSpacing: 1.4 },
  title: { fontSize: 22, fontWeight: "700", color: C.text, marginTop: 2 },
  iconBtn: {
    width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center",
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
  },
  segRow: {
    flexDirection: "row", gap: 8, marginHorizontal: 18, marginBottom: 12,
    padding: 4, borderRadius: RADIUS.pill, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
  },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: RADIUS.pill, alignItems: "center" },
  segOn: { backgroundColor: C.cyan },
  segText: { fontSize: 13, fontWeight: "700", color: C.textSub },
  body: { paddingHorizontal: 18, gap: 12, paddingBottom: 24 },
  addCard: {
    backgroundColor: C.surface, borderRadius: RADIUS.lg, padding: 14,
    borderWidth: 1, borderColor: C.border, gap: 8,
  },
  addHead: { fontSize: 13, fontWeight: "700", color: C.text },
  addRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: {
    height: 42, borderRadius: RADIUS.sm, paddingHorizontal: 12,
    backgroundColor: C.surface2, color: C.text, fontSize: 13,
    borderWidth: 1, borderColor: "rgba(255,255,255,0.06)",
  },
  addBtn: {
    width: 42, height: 42, borderRadius: RADIUS.sm, alignItems: "center", justifyContent: "center",
    backgroundColor: C.amber,
  },
  payerRow: { flexDirection: "row", gap: 8, marginTop: 2 },
  payerPill: {
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: RADIUS.pill,
    backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
  },
  payerText: { fontSize: 11, fontWeight: "700", color: C.textSub },
  dayLabel: { ...MONO, fontSize: 11, color: C.amber, fontWeight: "700", letterSpacing: 1.4, marginTop: 4 },
  actRow: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: C.surface, borderRadius: RADIUS.md, padding: 12,
    borderWidth: 1, borderColor: C.border,
  },
  actTime: { ...MONO, fontSize: 11, color: C.cyan, fontWeight: "700", width: 42 },
  actTitle: { fontSize: 13, fontWeight: "700", color: C.text },
  actMeta: { fontSize: 11, color: C.textSub, marginTop: 2 },
  settleBox: {
    backgroundColor: "rgba(16,185,129,0.1)", borderRadius: RADIUS.lg, padding: 14, gap: 8,
    borderWidth: 1, borderColor: "rgba(16,185,129,0.34)",
  },
  settleHead: { ...MONO, fontSize: 11, color: C.emerald, fontWeight: "700" },
  settleEmpty: { fontSize: 12, color: C.textSub },
  settleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  settleTxt: { fontSize: 13, color: C.textSub },
  settleAmt: { ...MONO, fontSize: 14, fontWeight: "700", color: C.emerald },
  expVal: { ...MONO, fontSize: 13, fontWeight: "700", color: C.amber },
});
