import React from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { TopoBackdrop } from "./AtlasGraphics";
import { BrandMark } from "./BrandMark";
import { C, MONO, RADIUS } from "../theme/obsidian";
import type { CurrencyCode } from "../types";

const CURRENCIES: CurrencyCode[] = ["INR", "USD", "EUR", "GBP"];

interface WelcomeSheetProps {
  visible: boolean;
  currency: CurrencyCode;
  onSelectCurrency: (c: CurrencyCode) => void;
  onComplete: () => void;
}

export function WelcomeSheet({
  visible,
  currency,
  onSelectCurrency,
  onComplete,
}: WelcomeSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onComplete}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <TopoBackdrop opacity={0.32} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <BrandMark size={46} />
            <View style={{ gap: 4 }}>
              <View style={styles.badge}>
                <Text style={styles.badgeTxt}>OBSIDIAN COMPASS · ANDROID</Text>
              </View>
              <Text style={styles.title}>
                Trip<Text style={{ color: C.cyan }}>Inside</Text>
              </Text>
            </View>
          </View>
          <Text style={styles.sub}>
            Your calm, offline-ready travel companion — zero popups, zero hidden markup.
          </Text>

          <View style={styles.list}>
            {[
              { icon: "globe" as const, col: C.cyan, t: "110 real places & photos offline", d: "Instant search, moods, live weather & maps" },
              { icon: "git-compare" as const, col: C.emerald, t: "Peace Score & Plan B rescues", d: "Air / Rail / Bus ranked + 1-tap Undo swaps" },
              { icon: "shield-checkmark" as const, col: C.amber, t: "Pocket SOS, Vault & Passport", d: "Direct 112 dial, masked PNRs & bill splitting" },
            ].map((item) => (
              <View key={item.t} style={styles.row}>
                <View style={[styles.iconBox, { backgroundColor: `${item.col}22` }]}>
                  <Ionicons name={item.icon} size={18} color={item.col} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowT}>{item.t}</Text>
                  <Text style={styles.rowD}>{item.d}</Text>
                </View>
              </View>
            ))}
          </View>

          <View style={{ gap: 8 }}>
            <Text style={styles.curLbl}>PREFERRED CURRENCY</Text>
            <View style={styles.curRow}>
              {CURRENCIES.map((c) => {
                const on = currency === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => onSelectCurrency(c)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`Set preferred currency to ${c}`}
                    style={[styles.curPill, on && { backgroundColor: C.cyan, borderColor: C.cyan }]}
                  >
                    <Text style={[styles.curTxt, on && { color: "#061829" }]}>{c}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Pressable
            onPress={() => {
              if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              onComplete();
            }}
            accessibilityRole="button"
            accessibilityLabel="Start exploring TripInside"
            style={styles.cta}
          >
            <Text style={styles.ctaTxt}>Start Exploring</Text>
            <Ionicons name="arrow-forward" size={18} color="#061829" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1, backgroundColor: "rgba(5,8,12,0.88)",
    alignItems: "center", justifyContent: "center", padding: 20,
  },
  card: {
    width: "100%", maxWidth: 400, backgroundColor: C.surface,
    borderRadius: 30, padding: 24, overflow: "hidden",
    borderWidth: 1, borderColor: C.borderStrong, gap: 16,
  },
  badge: {
    alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 11, paddingVertical: 5, borderRadius: RADIUS.pill,
    backgroundColor: C.cyanSoft, borderWidth: 1, borderColor: C.borderStrong,
  },
  badgeTxt: { ...MONO, fontSize: 10, fontWeight: "700", color: C.cyan, letterSpacing: 1 },
  title: { fontSize: 40, fontWeight: "700", color: C.text, letterSpacing: -1.2, marginTop: -4 },
  sub: { fontSize: 14, color: C.textSub, lineHeight: 20, marginTop: -8 },
  list: { gap: 12, marginVertical: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconBox: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  rowT: { fontSize: 14, fontWeight: "700", color: C.text },
  rowD: { fontSize: 12, color: C.textSub, marginTop: 1 },
  curLbl: { ...MONO, fontSize: 10, color: C.textMuted, fontWeight: "700", letterSpacing: 1.4 },
  curRow: { flexDirection: "row", gap: 8 },
  curPill: {
    flex: 1, paddingVertical: 9, borderRadius: RADIUS.pill, alignItems: "center",
    backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
  },
  curTxt: { ...MONO, fontSize: 12, fontWeight: "700", color: C.textSub },
  cta: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    paddingVertical: 15, borderRadius: RADIUS.pill, backgroundColor: C.amber, marginTop: 4,
  },
  ctaTxt: { fontSize: 15, fontWeight: "700", color: "#061829" },
});
