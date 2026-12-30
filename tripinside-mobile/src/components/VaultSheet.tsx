import React, { useEffect, useMemo, useState } from "react";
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
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { sanitizeUserInput } from "../lib/security";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";

export interface VaultEntry {
  id: string;
  kind: "Flight" | "Train" | "Hotel" | "Passport" | "Insurance";
  title: string;
  refCode: string;
  expiryOrDate?: string;
}

const KINDS: VaultEntry["kind"][] = ["Flight", "Train", "Hotel", "Passport", "Insurance"];

const KIND_ICON: Record<VaultEntry["kind"], keyof typeof Ionicons.glyphMap> = {
  Flight: "airplane",
  Train: "train",
  Hotel: "bed",
  Passport: "document-text",
  Insurance: "shield-checkmark",
};

interface VaultSheetProps {
  visible: boolean;
  items: VaultEntry[];
  onClose: () => void;
  onAdd: (item: VaultEntry) => void;
  onDelete: (id: string) => void;
}

function maskRef(code: string, revealed: boolean): string {
  if (revealed || code.length <= 4) return code;
  return "•".repeat(Math.max(3, code.length - 4)) + code.slice(-4);
}

export function VaultSheet({ visible, items, onClose, onAdd, onDelete }: VaultSheetProps) {
  const { colors: C } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);

  const [kind, setKind] = useState<VaultEntry["kind"]>("Flight");
  const [title, setTitle] = useState("");
  const [refCode, setRefCode] = useState("");
  const [dateStr, setDateStr] = useState("");
  const [revealedIds, setRevealedIds] = useState<string[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [clipNotice, setClipNotice] = useState(false);

  // Auto-mask every secret whenever the Vault sheet closes
  useEffect(() => {
    if (!visible) {
      setRevealedIds([]);
      setCopiedId(null);
      setClipNotice(false);
    }
  }, [visible]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const clearClipboard = async () => {
    await Clipboard.setStringAsync("");
    setClipNotice(false);
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const copyCode = async (id: string, code: string) => {
    await Clipboard.setStringAsync(code);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCopiedId(id);
    setClipNotice(true);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleSave = () => {
    const t = sanitizeUserInput(title, 80);
    const r = sanitizeUserInput(refCode, 40).toUpperCase();
    const d = sanitizeUserInput(dateStr, 24);
    if (!t || !r) return;
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onAdd({
      id: `v_${Date.now()}`,
      kind,
      title: t,
      refCode: r,
      expiryOrDate: d || undefined,
    });
    setTitle("");
    setRefCode("");
    setDateStr("");
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View>
              <Text style={styles.kicker}>HARDWARE KEYSTORE ENCRYPTED</Text>
              <Text style={styles.title}>PNRs &amp; Documents</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              {revealedIds.length > 0 ? (
                <Pressable onPress={() => setRevealedIds([])} style={styles.lockBtn} accessibilityLabel="Mask all entries">
                  <Ionicons name="eye-off" size={16} color={C.amber} />
                </Pressable>
              ) : null}
              <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close vault">
                <Ionicons name="close" size={20} color={C.text} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            <View style={styles.noteBanner}>
              <Ionicons name="lock-closed" size={14} color={C.emerald} />
              <Text style={styles.noteText}>
                Encrypted via Android Keystore / iOS Keychain — auto-masks when closed, backups blocked.
              </Text>
            </View>

            {clipNotice ? (
              <Pressable onPress={() => void clearClipboard()} style={styles.clipBanner}>
                <Ionicons name="warning-outline" size={15} color={C.amber} />
                <Text style={styles.clipText}>
                  Sensitive code copied to clipboard — tap here to wipe clipboard now.
                </Text>
              </Pressable>
            ) : null}

            <View style={styles.addCard}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {KINDS.map((k) => (
                  <Pressable
                    key={k}
                    onPress={() => setKind(k)}
                    style={[styles.kindPill, kind === k && { backgroundColor: C.cyan, borderColor: C.cyan }]}
                  >
                    <Text style={[styles.kindText, kind === k && { color: C.onAccent }]}>{k}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Label (e.g. IndiGo AMD → LKO)"
                placeholderTextColor={C.textMuted}
                style={styles.input}
              />
              <View style={{ flexDirection: "row", gap: 8 }}>
                <TextInput
                  value={refCode}
                  onChangeText={setRefCode}
                  autoCapitalize="characters"
                  placeholder="PNR / Ref / Doc #"
                  placeholderTextColor={C.textMuted}
                  style={[styles.input, { flex: 1.2 }]}
                />
                <TextInput
                  value={dateStr}
                  onChangeText={setDateStr}
                  placeholder="Date / Exp"
                  placeholderTextColor={C.textMuted}
                  style={[styles.input, { flex: 0.8 }]}
                />
              </View>
              <Pressable onPress={handleSave} style={styles.saveBtn}>
                <Ionicons name="shield-checkmark" size={16} color={C.onAccent} />
                <Text style={styles.saveText}>Encrypt &amp; Save</Text>
              </Pressable>
            </View>

            {items.length === 0 ? (
              <Text style={styles.emptyTxt}>No saved PNRs or documents yet.</Text>
            ) : (
              items.map((item) => {
                const shown = revealedIds.includes(item.id);
                return (
                  <View key={item.id} style={styles.rowCard}>
                    <View style={styles.iconBox}>
                      <Ionicons name={KIND_ICON[item.kind]} size={18} color={C.cyan} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowKind}>
                        {item.kind.toUpperCase()}{item.expiryOrDate ? ` · ${item.expiryOrDate}` : ""}
                      </Text>
                      <Text style={styles.rowTitle}>{item.title}</Text>
                      <Text style={styles.rowRef}>{maskRef(item.refCode, shown)}</Text>
                    </View>
                    <Pressable onPress={() => toggleReveal(item.id)} hitSlop={8} accessibilityLabel={shown ? "Mask reference" : "Reveal reference"}>
                      <Ionicons name={shown ? "eye-off-outline" : "eye-outline"} size={18} color={C.textSub} />
                    </Pressable>
                    <Pressable onPress={() => void copyCode(item.id, item.refCode)} hitSlop={8} accessibilityLabel="Copy reference code">
                      <Ionicons
                        name={copiedId === item.id ? "checkmark-circle" : "copy-outline"}
                        size={18}
                        color={copiedId === item.id ? C.emerald : C.cyan}
                      />
                    </Pressable>
                    <Pressable onPress={() => onDelete(item.id)} hitSlop={8} accessibilityLabel="Delete vault entry">
                      <Ionicons name="trash-outline" size={17} color={C.textMuted} />
                    </Pressable>
                  </View>
                );
              })
            )}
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
      maxHeight: "88%", backgroundColor: C.bg,
      borderTopLeftRadius: 30, borderTopRightRadius: 30,
      borderWidth: 1, borderColor: C.border, paddingBottom: 24,
    },
    handle: {
      alignSelf: "center", width: 42, height: 4, borderRadius: 2,
      backgroundColor: C.textMuted, opacity: 0.4, marginTop: 10,
    },
    head: {
      flexDirection: "row", alignItems: "center", justifyContent: "space-between",
      paddingHorizontal: 18, paddingTop: 14, paddingBottom: 12,
    },
    kicker: { ...MONO, fontSize: 10, color: C.emerald, fontWeight: "700", letterSpacing: 1.2 },
    title: { fontSize: 22, fontWeight: "700", color: C.text, marginTop: 2 },
    lockBtn: {
      width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center",
      backgroundColor: C.amberSoft, borderWidth: 1, borderColor: `${C.amber}55`,
    },
    closeBtn: {
      width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center",
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    body: { paddingHorizontal: 18, gap: 12, paddingBottom: 24 },
    noteBanner: {
      flexDirection: "row", alignItems: "center", gap: 8,
      backgroundColor: C.emeraldSoft, borderRadius: RADIUS.sm, padding: 11,
      borderWidth: 1, borderColor: `${C.emerald}55`,
    },
    noteText: { flex: 1, fontSize: 11, color: C.emerald, fontWeight: "600" },
    clipBanner: {
      flexDirection: "row", alignItems: "center", gap: 8,
      backgroundColor: C.amberSoft, borderRadius: RADIUS.sm, padding: 11,
      borderWidth: 1, borderColor: `${C.amber}55`,
    },
    clipText: { flex: 1, fontSize: 11, color: C.amber, fontWeight: "700" },
    addCard: {
      backgroundColor: C.surface, borderRadius: RADIUS.lg, padding: 14,
      borderWidth: 1, borderColor: C.border, gap: 9,
    },
    kindPill: {
      paddingHorizontal: 11, paddingVertical: 5, borderRadius: RADIUS.pill,
      backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
    },
    kindText: { fontSize: 11, fontWeight: "700", color: C.textSub },
    input: {
      height: 42, borderRadius: RADIUS.sm, paddingHorizontal: 12,
      backgroundColor: C.surface2, color: C.text, fontSize: 13,
      borderWidth: 1, borderColor: C.border,
    },
    saveBtn: {
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
      height: 42, borderRadius: RADIUS.pill, backgroundColor: C.emerald, marginTop: 2,
    },
    saveText: { fontSize: 13, fontWeight: "700", color: C.onAccent },
    emptyTxt: { fontSize: 13, color: C.textSub, textAlign: "center", paddingVertical: 16 },
    rowCard: {
      flexDirection: "row", alignItems: "center", gap: 10,
      backgroundColor: C.surface, borderRadius: RADIUS.md, padding: 13,
      borderWidth: 1, borderColor: C.border,
    },
    iconBox: {
      width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center",
      backgroundColor: C.cyanSoft,
    },
    rowKind: { ...MONO, fontSize: 9, color: C.textMuted, fontWeight: "700", letterSpacing: 1 },
    rowTitle: { fontSize: 14, fontWeight: "700", color: C.text, marginTop: 1 },
    rowRef: { ...MONO, fontSize: 13, color: C.amber, fontWeight: "700", marginTop: 2 },
  });
