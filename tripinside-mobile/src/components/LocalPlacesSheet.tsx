import React, { useMemo, useState } from "react";
import {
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import {
  COUNTRY_LOCAL_PACKS,
  LOCAL_CATEGORIES,
  type LocalCategory,
  type LocalPlace,
} from "../data/localPlaces";
import { isSafeExternalUrl } from "../lib/security";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";

interface LocalPlacesSheetProps {
  visible: boolean;
  onClose: () => void;
  onRoutePlace: (place: LocalPlace) => void;
  onAskAiPlace: (place: LocalPlace) => void;
}

const CAT_ICON: Record<LocalPlace["category"], keyof typeof Ionicons.glyphMap> = {
  "Student Escape": "school-outline",
  "Hill & Mist": "cloud-outline",
  Heritage: "business-outline",
  "Beach & Coast": "sunny-outline",
  Spiritual: "flame-outline",
  "Nature & Wild": "leaf-outline",
};

function catAccent(cat: LocalPlace["category"], C: ThemePalette, isDark: boolean) {
  switch (cat) {
    case "Student Escape":
      return { fg: isDark ? "#FBBF24" : "#B45309", bg: isDark ? "#281F0E" : "#FEF3C7", bd: isDark ? "#F59E0B55" : "#FCD34D" };
    case "Hill & Mist":
      return { fg: isDark ? "#7DD3FC" : "#0369A1", bg: isDark ? "#102433" : "#E0F2FE", bd: isDark ? "#38BDF855" : "#BAE6FD" };
    case "Heritage":
      return { fg: isDark ? "#FDA4AF" : "#9F1239", bg: isDark ? "#2A151B" : "#FFE4E6", bd: isDark ? "#FB718555" : "#FECDD3" };
    case "Beach & Coast":
      return { fg: isDark ? "#67E8F9" : "#0E7490", bg: isDark ? "#0D262E" : "#CFFAFE", bd: isDark ? "#22D3EE55" : "#A5F3FC" };
    case "Spiritual":
      return { fg: isDark ? "#C4B5FD" : "#6D28D9", bg: isDark ? "#1E1633" : "#EDE9FE", bd: isDark ? "#A78BFA55" : "#DDD6FE" };
    case "Nature & Wild":
    default:
      return { fg: isDark ? "#6EE7B7" : "#047857", bg: isDark ? "#0E261D" : "#D1FAE5", bd: isDark ? "#34D39955" : "#A7F3D0" };
  }
}

export function LocalPlacesSheet({
  visible,
  onClose,
  onRoutePlace,
  onAskAiPlace,
}: LocalPlacesSheetProps) {
  const insets = useSafeAreaInsets();
  const { colors: C, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(C, isDark), [C, isDark]);

  const [countryCode, setCountryCode] = useState("IN");
  const [category, setCategory] = useState<LocalCategory>("All");
  const [query, setQuery] = useState("");

  const pack =
    COUNTRY_LOCAL_PACKS.find((c) => c.countryCode === countryCode) ??
    COUNTRY_LOCAL_PACKS[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pack.places.filter((p) => {
      if (category !== "All" && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.stateOrRegion.toLowerCase().includes(q) ||
        p.nearestHub.toLowerCase().includes(q) ||
        p.tagline.toLowerCase().includes(q)
      );
    });
  }, [pack, category, query]);

  const openMaps = (lat: number, lng: number) => {
    const url = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    if (isSafeExternalUrl(url)) void Linking.openURL(url);
  };

  const resetFilters = () => {
    setCategory("All");
    setQuery("");
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Dismiss Local Places sheet" />
        <View style={[styles.sheet, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.head}>
            <View style={styles.headTitleWrap}>
              <View style={styles.headIconBadge}>
                <Ionicons name="compass" size={18} color={C.cyan} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.kicker}>COUNTRY LOCAL EXPLORER</Text>
                <Text style={styles.title} numberOfLines={1}>
                  {`${pack.countryName} Local Gems`}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Close Local Places"
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.72 }]}
            >
              <Ionicons name="close" size={20} color={C.text} />
            </Pressable>
          </View>

          {/* Country Selector (explicit non-shrinking height fixes clipping bug) */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.stripScroll}
            contentContainerStyle={styles.hRow}
          >
            {COUNTRY_LOCAL_PACKS.map((c) => {
              const on = c.countryCode === countryCode;
              const live = c.status === "live";
              return (
                <Pressable
                  key={c.countryCode}
                  onPress={() => {
                    if (Platform.OS !== "web") void Haptics.selectionAsync();
                    setCountryCode(c.countryCode);
                    resetFilters();
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${c.countryName}, ${live ? `${c.places.length} places live` : "coming soon"}`}
                  style={({ pressed }) => [
                    styles.cPill,
                    on && { backgroundColor: C.cyan, borderColor: C.cyan },
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <View
                    style={[
                      styles.codeChip,
                      on
                        ? { backgroundColor: "rgba(255,255,255,0.22)" }
                        : { backgroundColor: C.surface2 },
                    ]}
                  >
                    <Text style={[styles.codeChipTxt, { color: on ? C.onAccent : C.text }]}>
                      {c.countryCode}
                    </Text>
                  </View>
                  <Text style={[styles.cPillTxt, on && { color: C.onAccent }]}>
                    {c.countryName}
                  </Text>
                  <View
                    style={[
                      styles.countPill,
                      on
                        ? { backgroundColor: "rgba(0,0,0,0.18)" }
                        : live
                          ? { backgroundColor: C.emeraldSoft }
                          : { backgroundColor: C.surface2 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.countPillTxt,
                        { color: on ? C.onAccent : live ? C.emerald : C.textMuted },
                      ]}
                    >
                      {live ? String(c.places.length) : "Soon"}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          {pack.status === "coming_soon" ? (
            <View style={styles.soonBox}>
              <View style={styles.soonIconWrap}>
                <Ionicons name="globe-outline" size={32} color={C.cyan} />
              </View>
              <Text style={styles.soonTitle}>{`${pack.countryName} Pack — Coming Next`}</Text>
              <Text style={styles.soonSub}>{pack.summary}</Text>
              <Pressable
                onPress={() => setCountryCode("IN")}
                style={({ pressed }) => [styles.soonCta, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.soonCtaTxt}>Browse India Local Gems (24)</Text>
                <Ionicons name="arrow-forward" size={16} color={C.onAccent} />
              </Pressable>
            </View>
          ) : (
            <>
              {/* Search Bar */}
              <View style={styles.searchWrap}>
                <Ionicons name="search-outline" size={16} color={C.textMuted} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={`Search ${pack.countryName} spots, state or hub code…`}
                  placeholderTextColor={C.textMuted}
                  returnKeyType="search"
                  accessibilityLabel="Search local places"
                  style={styles.searchInput}
                />
                {query ? (
                  <Pressable onPress={() => setQuery("")} hitSlop={10} accessibilityLabel="Clear search">
                    <Ionicons name="close-circle" size={18} color={C.textMuted} />
                  </Pressable>
                ) : null}
              </View>

              {/* Category Filter Strip (non-shrinking height fixes clipped pill text) */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.stripScroll}
                contentContainerStyle={styles.hRow}
              >
                {LOCAL_CATEGORIES.map((cat) => {
                  const on = cat === category;
                  const iconName = cat === "All" ? "apps-outline" : CAT_ICON[cat];
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => {
                        if (Platform.OS !== "web") void Haptics.selectionAsync();
                        setCategory(cat);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      style={({ pressed }) => [
                        styles.catPill,
                        on && { backgroundColor: isDark ? "#FBBF24" : "#0F1D2B", borderColor: isDark ? "#FBBF24" : "#0F1D2B" },
                        pressed && { opacity: 0.8 },
                      ]}
                    >
                      <Ionicons
                        name={iconName}
                        size={13}
                        color={on ? (isDark ? "#061829" : "#FFFFFF") : C.textSub}
                      />
                      <Text
                        style={[
                          styles.catTxt,
                          on && { color: isDark ? "#061829" : "#FFFFFF" },
                        ]}
                      >
                        {cat}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {/* Count & Reset Bar */}
              <View style={styles.metaBar}>
                <Text style={styles.metaCount} accessibilityLiveRegion="polite">
                  {`SHOWING ${filtered.length} OF ${pack.places.length} ${pack.countryName.toUpperCase()} GEMS`}
                </Text>
                {category !== "All" || query.trim().length > 0 ? (
                  <Pressable onPress={resetFilters} hitSlop={8}>
                    <Text style={styles.resetLink}>Clear filters</Text>
                  </Pressable>
                ) : null}
              </View>

              {/* Cards Feed */}
              <ScrollView
                style={styles.listScroll}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.list}
              >
                {filtered.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Ionicons name="search-outline" size={28} color={C.textMuted} />
                    <Text style={styles.emptyTitle}>No matching places</Text>
                    <Text style={styles.emptySub}>Try a state name, rail hub code like ADI/CDG, or clear filters.</Text>
                    <Pressable onPress={resetFilters} style={[styles.catPill, { backgroundColor: C.cyan, borderColor: C.cyan, paddingHorizontal: 14 }]}>
                      <Text style={[styles.catTxt, { color: C.onAccent }]}>Reset filters</Text>
                    </Pressable>
                  </View>
                ) : (
                  filtered.map((p) => {
                    const accent = catAccent(p.category, C, isDark);
                    const totalEstInr = p.budgetPerDayInr * p.idealDays;
                    return (
                      <View key={p.id} style={styles.card}>
                        <View pointerEvents="none" style={[styles.accentRail, { backgroundColor: accent.fg }]} />
                        <View style={styles.cardBody}>
                          <View style={styles.cardTop}>
                            <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                              <View style={[styles.catBadge, { backgroundColor: accent.bg, borderColor: accent.bd }]}>
                                <Ionicons name={CAT_ICON[p.category]} size={11} color={accent.fg} />
                                <Text style={[styles.catTag, { color: accent.fg }]}>
                                  {p.category.toUpperCase()}
                                </Text>
                              </View>
                              <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
                              <View style={styles.chipRow}>
                                <View style={styles.infoChip}>
                                  <Text style={styles.infoChipTxt}>{p.stateOrRegion}</Text>
                                </View>
                                <View style={styles.infoChip}>
                                  <Ionicons name="calendar-outline" size={10} color={C.textSub} />
                                  <Text style={styles.infoChipTxt}>{p.bestMonths}</Text>
                                </View>
                                <View style={[styles.infoChip, { backgroundColor: C.cyanSoft, borderColor: `${C.cyan}44` }]}>
                                  <Ionicons name="train-outline" size={10} color={C.cyan} />
                                  <Text style={[styles.infoChipTxt, { color: C.cyan, fontWeight: "700" }]}>
                                    {`Hub ${p.nearestHub}`}
                                  </Text>
                                </View>
                              </View>
                            </View>

                            <View style={styles.priceBox}>
                              <Text style={styles.priceVal}>{`₹${p.budgetPerDayInr.toLocaleString("en-IN")}`}</Text>
                              <Text style={styles.priceSub}>per day</Text>
                              <Text style={styles.priceTotal}>{`~₹${(totalEstInr / 1000).toFixed(totalEstInr % 1000 === 0 ? 0 : 1)}k · ${p.idealDays}d`}</Text>
                            </View>
                          </View>

                          <Text style={styles.tagline}>{p.tagline}</Text>

                          <View style={styles.actions}>
                            <Pressable
                              onPress={() => {
                                if (Platform.OS !== "web") void Haptics.selectionAsync();
                                onClose();
                                onRoutePlace(p);
                              }}
                              accessibilityRole="button"
                              accessibilityLabel={`Compare routes from ${p.nearestCity} to ${p.name}`}
                              style={({ pressed }) => [styles.actBtn, styles.actRoute, pressed && { opacity: 0.82 }]}
                            >
                              <Ionicons name="train-outline" size={15} color={C.onAccent} />
                              <Text style={[styles.actTxt, { color: C.onAccent }]}>Route</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => openMaps(p.lat, p.lng)}
                              accessibilityRole="button"
                              accessibilityLabel={`Open ${p.name} on Google Maps`}
                              style={({ pressed }) => [styles.actBtn, styles.actMaps, pressed && { opacity: 0.78 }]}
                            >
                              <Ionicons name="map-outline" size={15} color={C.text} />
                              <Text style={[styles.actTxt, { color: C.text }]}>Maps</Text>
                            </Pressable>
                            <Pressable
                              onPress={() => {
                                if (Platform.OS !== "web") void Haptics.selectionAsync();
                                onClose();
                                onAskAiPlace(p);
                              }}
                              accessibilityRole="button"
                              accessibilityLabel={`Ask AI to plan ${p.name}`}
                              style={({ pressed }) => [styles.actBtn, styles.actAi, pressed && { opacity: 0.8 }]}
                            >
                              <Ionicons name="sparkles-outline" size={15} color={C.emerald} />
                              <Text style={[styles.actTxt, { color: C.emerald }]}>Ask AI</Text>
                            </Pressable>
                          </View>
                        </View>
                      </View>
                    );
                  })
                )}
              </ScrollView>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (C: ThemePalette, isDark: boolean) =>
  StyleSheet.create({
    backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(3,7,18,0.58)" },
    sheet: {
      maxHeight: "90%",
      minHeight: "62%",
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      backgroundColor: C.bg,
      borderTopWidth: 1,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: C.border,
      paddingTop: 10,
      gap: 10,
    },
    handle: { width: 42, height: 4, borderRadius: 2, backgroundColor: C.borderStrong, alignSelf: "center", marginBottom: 2 },
    head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, gap: 10 },
    headTitleWrap: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 },
    headIconBadge: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: C.cyanSoft,
      borderWidth: 1,
      borderColor: `${C.cyan}44`,
      alignItems: "center",
      justifyContent: "center",
    },
    kicker: { ...MONO, fontSize: 10, fontWeight: "700", color: C.cyan, letterSpacing: 1, includeFontPadding: false },
    title: { fontSize: 20, fontWeight: "700", color: C.text, letterSpacing: -0.3, includeFontPadding: false },
    closeBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
    },

    // Fixed non-collapsing ScrollView rows (eliminates vertical pill clipping on Android)
    stripScroll: { flexGrow: 0, flexShrink: 0 },
    hRow: { paddingHorizontal: 16, paddingVertical: 2, gap: 8, alignItems: "center" },
    cPill: {
      minHeight: 38,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingLeft: 6,
      paddingRight: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
    },
    codeChip: {
      paddingHorizontal: 6,
      paddingVertical: 2.5,
      borderRadius: RADIUS.full,
    },
    codeChipTxt: { ...MONO, fontSize: 9.5, fontWeight: "700", includeFontPadding: false },
    cPillTxt: { fontSize: 12.5, fontWeight: "700", color: C.text, includeFontPadding: false },
    countPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.full },
    countPillTxt: { ...MONO, fontSize: 10, fontWeight: "700", includeFontPadding: false },

    searchWrap: {
      marginHorizontal: 16,
      height: 44,
      borderRadius: RADIUS.r16,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
      paddingHorizontal: 13,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    searchInput: { flex: 1, color: C.text, fontSize: 13.5, paddingVertical: 0 },

    catPill: {
      minHeight: 34,
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
    },
    catTxt: { fontSize: 12, fontWeight: "700", color: C.textSub, includeFontPadding: false },

    metaBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 18,
    },
    metaCount: { ...MONO, fontSize: 10, fontWeight: "700", color: C.textMuted, letterSpacing: 0.8 },
    resetLink: { fontSize: 12, fontWeight: "700", color: C.cyan },

    listScroll: { flex: 1 },
    list: { paddingHorizontal: 16, paddingBottom: 12, gap: 12 },

    card: {
      flexDirection: "row",
      overflow: "hidden",
      borderRadius: RADIUS.r16,
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.border,
    },
    accentRail: { width: 4 },
    cardBody: { flex: 1, padding: 14, gap: 10 },
    cardTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
    catBadge: {
      alignSelf: "flex-start",
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: RADIUS.full,
      borderWidth: 1,
    },
    catTag: { ...MONO, fontSize: 9.5, fontWeight: "700", letterSpacing: 0.6, includeFontPadding: false },
    name: { fontSize: 17, fontWeight: "700", color: C.text, letterSpacing: -0.2 },
    chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 5 },
    infoChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: RADIUS.r6,
      backgroundColor: C.surface2,
      borderWidth: 1,
      borderColor: C.border,
    },
    infoChipTxt: { fontSize: 10.5, fontWeight: "600", color: C.textSub, includeFontPadding: false },
    priceBox: {
      minWidth: 78,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: RADIUS.r12,
      backgroundColor: isDark ? "#132234" : "#F8FAFC",
      borderWidth: 1,
      borderColor: C.border,
      alignItems: "flex-end",
      gap: 1,
    },
    priceVal: { ...MONO, fontSize: 13.5, fontWeight: "700", color: C.text, includeFontPadding: false },
    priceSub: { fontSize: 9.5, color: C.textMuted, fontWeight: "600" },
    priceTotal: { ...MONO, fontSize: 9.5, fontWeight: "700", color: C.emerald, marginTop: 2 },
    tagline: { fontSize: 12.5, color: C.textSub, lineHeight: 18 },

    actions: { flexDirection: "row", gap: 8 },
    actBtn: {
      height: 40,
      borderRadius: RADIUS.full,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      paddingHorizontal: 12,
    },
    actRoute: { flex: 1.15, backgroundColor: C.cyan },
    actMaps: { flex: 0.85, backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border },
    actAi: { flex: 1, backgroundColor: C.emeraldSoft, borderWidth: 1, borderColor: `${C.emerald}55` },
    actTxt: { fontSize: 12.5, fontWeight: "700", includeFontPadding: false },

    emptyBox: { paddingVertical: 36, paddingHorizontal: 20, alignItems: "center", gap: 8 },
    emptyTitle: { fontSize: 15.5, fontWeight: "700", color: C.text },
    emptySub: { fontSize: 12.5, color: C.textSub, textAlign: "center", lineHeight: 18 },

    soonBox: { paddingVertical: 36, paddingHorizontal: 24, alignItems: "center", gap: 10 },
    soonIconWrap: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: C.cyanSoft,
      borderWidth: 1,
      borderColor: `${C.cyan}44`,
      alignItems: "center",
      justifyContent: "center",
    },
    soonTitle: { fontSize: 18, fontWeight: "700", color: C.text, textAlign: "center" },
    soonSub: { fontSize: 13, color: C.textSub, textAlign: "center", lineHeight: 19 },
    soonCta: {
      marginTop: 6,
      height: 44,
      paddingHorizontal: 20,
      borderRadius: RADIUS.full,
      backgroundColor: C.cyan,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    soonCtaTxt: { fontSize: 13, fontWeight: "700", color: C.onAccent },
  });
