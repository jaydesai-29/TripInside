import React, { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  ImageBackground,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import DESTINATIONS_RAW from "../data/destinations.json";
import GUIDES_RAW from "../data/countryGuides.json";
import { fallbackGradientFor, getPhotoForDest } from "../data/photoMap";
import { fetchLiveWeather, type LiveWeather } from "../lib/liveWeather";
import { AmbientGlow } from "../components/AtlasGraphics";
import { SpinActionIcon, SpinningCompassOrb } from "../components/MotionGraphics2D";
import { SheenBadge } from "../components/MotionPrimitives";
import { LocalPlacesSheet } from "../components/LocalPlacesSheet";
import { money } from "../lib/format";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";
import type { CountryGuide, CurrencyCode, Destination } from "../types";

const DESTINATIONS = DESTINATIONS_RAW as Destination[];
const GUIDES = GUIDES_RAW as Record<string, CountryGuide>;
const REGIONS = ["All", "India", "Asia", "Europe", "Middle East", "Africa", "Americas", "Oceania"];
const VIBES = ["all", "cultural", "food", "nature", "adventure", "relaxed"] as const;

interface ExploreScreenProps {
  currency: CurrencyCode;
  wishlist: string[];
  activeTripTitle: string;
  selectedDest: Destination | null;
  onSelectDest: (d: Destination | null) => void;
  onToggleWishlist: (id: string) => void;
  onAddDestToTrip: (dest: Destination) => void;
  onAskAiAbout: (dest: Destination) => void;
  onRouteTo?: (dest: Destination) => void;
  onRouteCorridor?: (from: string, to: string) => void;
  onAskAiPrompt?: (prompt: string) => void;
  onOpenPlanB?: () => void;
  onOpenSafetyFor?: (dest: Destination) => void;
}

export function ExploreScreen({
  currency,
  wishlist,
  activeTripTitle,
  selectedDest,
  onSelectDest,
  onToggleWishlist,
  onAddDestToTrip,
  onAskAiAbout,
  onRouteTo,
  onRouteCorridor,
  onAskAiPrompt,
  onOpenPlanB,
  onOpenSafetyFor,
}: ExploreScreenProps) {
  const { colors: C } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState("All");
  const [vibe, setVibe] = useState<string>("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [addedFlash, setAddedFlash] = useState(false);
  const [diceTick, setDiceTick] = useState(0);
  const [liveWeather, setLiveWeather] = useState<LiveWeather | null>(null);
  const [localOpen, setLocalOpen] = useState(false);

  useEffect(() => {
    setLiveWeather(null);
    setAddedFlash(false);
    if (!selectedDest) return;
    let alive = true;
    void fetchLiveWeather(selectedDest.lat, selectedDest.lng).then((w) => {
      if (alive) setLiveWeather(w);
    });
    return () => { alive = false; };
  }, [selectedDest?.id]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DESTINATIONS.filter((d) => {
      if (savedOnly && !wishlist.includes(d.id)) return false;
      if (region !== "All" && d.region !== region) return false;
      if (vibe !== "all" && !d.tags.includes(vibe)) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        d.country.toLowerCase().includes(q) ||
        d.tagline.toLowerCase().includes(q)
      );
    });
  }, [query, region, vibe, savedOnly, wishlist]);

  const surpriseMe = () => {
    setDiceTick((t) => t + 1);
    const pick = DESTINATIONS[Math.floor(Math.random() * DESTINATIONS.length)];
    if (pick) onSelectDest(pick);
  };

  const guide = selectedDest ? GUIDES[selectedDest.country] : undefined;

  return (
    <View style={styles.root}>
      <AmbientGlow color="#38BDF8" opacity={0.2} size={320} style={{ top: -100, right: -90 }} />
      <AmbientGlow color="#F59E0B" opacity={0.12} size={260} style={{ top: 200, left: -120 }} />
      <View style={styles.header}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1 }}>
            <SpinningCompassOrb size={40} />
            <View>
              <Text style={styles.kicker}>GLOBAL ATLAS · {filtered.length} PLACES</Text>
              <Text style={styles.title}>Explore the world</Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                setSavedOnly((v) => !v);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityState={{ selected: savedOnly }}
              style={[
                styles.miniAct,
                savedOnly && { backgroundColor: C.coralSoft, borderColor: C.coral },
              ]}
              accessibilityLabel="Toggle saved wishlist filter"
            >
              <Ionicons name={savedOnly ? "heart" : "heart-outline"} size={18} color={savedOnly ? C.coral : C.textSub} />
            </Pressable>
            <Pressable
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                surpriseMe();
              }}
              style={[styles.miniAct, { backgroundColor: C.amberSoft, borderColor: `${C.amber}66` }]}
              accessibilityLabel="Surprise destination roulette"
            >
              <SpinActionIcon name="dice" trigger={diceTick} size={18} color={C.amber} degrees={360} />
            </Pressable>
          </View>
        </View>

        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color={C.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search 110 cities, countries, vibes…"
            placeholderTextColor={C.textMuted}
            style={styles.searchInput}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery("")}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Clear search query"
            >
              <Ionicons name="close-circle" size={18} color={C.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.regionRow}>
          {REGIONS.map((r) => {
            const on = region === r;
            return (
              <Pressable
                key={r}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setRegion(r);
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`Filter by region ${r}`}
                style={[styles.regPill, on && styles.regPillOn]}
              >
                <Text style={[styles.regText, on && { color: C.onAccent }]}>{r}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 2 }}>
          {VIBES.map((v) => {
            const on = vibe === v;
            return (
              <Pressable
                key={v}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setVibe(v);
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`Filter by mood ${v === "all" ? "Any mood" : v}`}
                style={[styles.vibePill, on && { borderColor: C.amber, backgroundColor: C.amberSoft }]}
              >
                <Text style={[styles.vibeText, on && { color: C.amber }]}>
                  {v === "all" ? "Any mood" : v.charAt(0).toUpperCase() + v.slice(1)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        numColumns={2}
        columnWrapperStyle={styles.colRow}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={7}
        removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            <Pressable
              onPress={() => setLocalOpen(true)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 10,
                paddingHorizontal: 13,
                paddingVertical: 11,
                borderRadius: RADIUS.r16,
                backgroundColor: C.amberSoft,
                borderWidth: 1,
                borderColor: `${C.amber}55`,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ ...MONO, fontSize: 9.5, fontWeight: "700", color: C.amber, letterSpacing: 0.8 }}>
                  COUNTRY LOCAL GEMS · INDIA PILOT
                </Text>
                <Text style={{ fontSize: 13.5, fontWeight: "700", color: C.text, marginTop: 1 }}>
                  Explore 24 India local towns &amp; escapes →
                </Text>
              </View>
              <Ionicons name="compass" size={20} color={C.amber} />
            </Pressable>
            {filtered.length > 0 ? (() => {
              const spot = filtered[0];
              const spotPhoto = getPhotoForDest(spot.id, spot.image);
              return (
                <Pressable
                  onPress={() => onSelectDest(spot)}
                  accessibilityRole="button"
                  accessibilityLabel={`Open spotlight destination ${spot.name}, ${spot.country}`}
                  style={({ pressed }) => [styles.spotCard, pressed && { transform: [{ scale: 0.985 }] }]}
                >
                  <ImageBackground source={spotPhoto ?? undefined} style={{ flex: 1 }} imageStyle={{ borderRadius: RADIUS.xl }}>
                    <LinearGradient
                      colors={["rgba(9,12,16,0.12)", "rgba(9,12,16,0.45)", "rgba(9,12,16,0.95)"]}
                      style={styles.spotScrim}
                    >
                      <SheenBadge
                        label={region === "All" ? "SPOTLIGHT PICK" : `TOP IN ${region.toUpperCase()}`}
                        color="#FBBF24"
                        bg="rgba(9,12,16,0.72)"
                      />
                      <View>
                        <Text style={styles.spotCountry}>{spot.country.toUpperCase()} · {spot.bestSeason}</Text>
                        <Text style={styles.spotTitle}>{spot.name}</Text>
                        <View style={styles.spotMeta}>
                          <Text style={styles.spotSub} numberOfLines={1}>{spot.tagline}</Text>
                          <Text style={styles.spotPrice}>{money(spot.avgDailyUsd, currency)}/d</Text>
                        </View>
                      </View>
                    </LinearGradient>
                  </ImageBackground>
                </Pressable>
              );
            })() : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Ionicons name="search-outline" size={32} color={C.textMuted} />
            <Text style={styles.emptyTitle}>No matching destinations</Text>
            <Pressable
              onPress={() => {
                setQuery("");
                setRegion("All");
                setVibe("all");
                setSavedOnly(false);
              }}
              style={styles.resetBtn}
            >
              <Text style={styles.resetBtnTxt}>Reset Filters</Text>
            </Pressable>
          </View>
        }
        renderItem={({ item }) => {
          const photo = getPhotoForDest(item.id, item.image);
          const liked = wishlist.includes(item.id);
          const fallback = fallbackGradientFor(item.id);

          const inner = (
            <LinearGradient
              colors={photo ? ["rgba(9,12,16,0.08)", "rgba(9,12,16,0.92)"] : [fallback[0], fallback[1]]}
              style={styles.cardScrim}
            >
              <View style={styles.cardTop}>
                <View style={styles.ratingBadge}>
                  <Ionicons name="star" size={11} color={C.amber} />
                  <Text style={styles.ratingText}>{item.rating}</Text>
                </View>
                <Pressable
                  onPress={() => onToggleWishlist(item.id)}
                  hitSlop={10}
                  style={styles.heartBtn}
                >
                  <Ionicons name={liked ? "heart" : "heart-outline"} size={16} color={liked ? C.coral : C.white} />
                </Pressable>
              </View>
              <View>
                <Text style={styles.cardCountry} numberOfLines={1}>
                  {item.country.toUpperCase()}
                </Text>
                <Text style={styles.cardName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.cardPrice}>
                  {money(item.avgDailyUsd, currency)}/day · {item.suggestedDays}d
                </Text>
              </View>
            </LinearGradient>
          );

          return (
            <Pressable
              onPress={() => onSelectDest(item)}
              style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.97 }] }]}
            >
              {photo ? (
                <ImageBackground source={photo} style={{ flex: 1 }} imageStyle={{ borderRadius: RADIUS.lg }}>
                  {inner}
                </ImageBackground>
              ) : (
                inner
              )}
            </Pressable>
          );
        }}
      />

      {/* Obsidian Destination Detail Sheet Modal */}
      <Modal
        visible={Boolean(selectedDest)}
        transparent
        animationType="slide"
        onRequestClose={() => onSelectDest(null)}
      >
        {selectedDest ? (
          <View style={styles.modalBackdrop}>
            <View style={styles.sheet}>
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 28 }}>
                {(() => {
                  const photo = getPhotoForDest(selectedDest.id, selectedDest.image);
                  const fallback = fallbackGradientFor(selectedDest.id);
                  return photo ? (
                    <ImageBackground source={photo} style={styles.sheetImg}>
                      <LinearGradient colors={["rgba(9,12,16,0.2)", C.surface]} style={styles.sheetImgScrim}>
                        <Pressable onPress={() => onSelectDest(null)} style={styles.closeBtn}>
                          <Ionicons name="close" size={20} color={C.white} />
                        </Pressable>
                      </LinearGradient>
                    </ImageBackground>
                  ) : (
                    <LinearGradient colors={[fallback[0], C.surface]} style={[styles.sheetImg, { height: 150 }]}>
                      <View style={styles.sheetImgScrim}>
                        <Pressable onPress={() => onSelectDest(null)} style={styles.closeBtn}>
                          <Ionicons name="close" size={20} color={C.white} />
                        </Pressable>
                      </View>
                    </LinearGradient>
                  );
                })()}

                <View style={styles.sheetBody}>
                  <Text style={styles.kicker}>
                    {selectedDest.region.toUpperCase()} · {selectedDest.country.toUpperCase()}
                  </Text>
                  <Text style={styles.sheetTitle}>{selectedDest.name}</Text>
                  <Text style={styles.sheetTagline}>{selectedDest.tagline}</Text>

                  <View style={styles.metaGrid}>
                    <View style={styles.metaBox}>
                      <Text style={styles.metaVal}>{money(selectedDest.avgDailyUsd, currency)}</Text>
                      <Text style={styles.metaLbl}>Per Day</Text>
                    </View>
                    <View style={styles.metaBox}>
                      <Text style={[styles.metaVal, liveWeather && { color: C.cyan }]}>
                        {liveWeather ? `${liveWeather.tempC}°C` : `${selectedDest.suggestedDays}d`}
                      </Text>
                      <Text style={styles.metaLbl}>{liveWeather ? liveWeather.label : "Ideal Stay"}</Text>
                    </View>
                    <View style={styles.metaBox}>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                        <Text style={[styles.metaVal, { color: C.amber }]}>{selectedDest.rating}</Text>
                        <Ionicons name="star" size={14} color={C.amber} />
                      </View>
                      <Text style={styles.metaLbl}>Rating</Text>
                    </View>
                  </View>

                  <Text style={styles.sheetSection}>Top Highlights</Text>
                  {selectedDest.highlights.slice(0, 4).map((h, i) => (
                    <View key={i} style={styles.hlRow}>
                      <Text style={styles.hlTime}>{h.startTime}</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.hlTitle}>{h.title}</Text>
                        <Text style={styles.hlNote}>{h.notes}</Text>
                      </View>
                      <Text style={styles.hlCost}>{money(h.costUsd, currency)}</Text>
                    </View>
                  ))}

                  {guide ? (
                    <View style={styles.intelBox}>
                      <Text style={styles.intelHead}>Country Intel ({guide.country})</Text>
                      <Text style={styles.intelLine}>
                        Visa (IN): <Text style={{ color: C.emerald, fontWeight: "700" }}>{guide.visa.IN?.status ?? "Check"}</Text> ({guide.visa.IN?.days ?? "varies"})
                      </Text>
                      <Text style={styles.intelLine}>Water: {guide.tapWater} · Plug: {guide.plugType}</Text>
                      <Text style={styles.intelLine}>
                        SOS: Police {guide.emergency.police} · Medical {guide.emergency.ambulance}
                      </Text>
                    </View>
                  ) : null}

                  <Pressable
                    onPress={() => {
                      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      onAddDestToTrip(selectedDest);
                      setAddedFlash(true);
                    }}
                    style={[
                      styles.addTripBtn,
                      addedFlash && { backgroundColor: C.emerald },
                    ]}
                  >
                    <Ionicons name={addedFlash ? "checkmark-circle" : "add-circle"} size={18} color="#061829" />
                    <Text style={styles.addTripText}>
                      {addedFlash ? `Added to ${activeTripTitle}` : `Add ${selectedDest.name} to ${activeTripTitle}`}
                    </Text>
                  </Pressable>

                  <View style={styles.sheetActions}>
                    <Pressable
                      onPress={() => {
                        const d = selectedDest;
                        onSelectDest(null);
                        onAskAiAbout(d);
                      }}
                      style={[styles.actionBtn, { backgroundColor: C.emeraldSoft, borderWidth: 1, borderColor: "rgba(16,185,129,0.4)" }]}
                    >
                      <Ionicons name="sparkles" size={16} color={C.emerald} />
                      <Text style={[styles.actionText, { color: C.emerald }]}>Ask AI</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${selectedDest.lat},${selectedDest.lng}`)
                      }
                      style={[styles.actionBtn, { backgroundColor: C.cyan }]}
                    >
                      <Ionicons name="map" size={16} color="#061829" />
                      <Text style={[styles.actionText, { color: "#061829" }]}>Maps</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        void Linking.openURL(
                          `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${selectedDest.lat},${selectedDest.lng}`
                        )
                      }
                      style={[styles.actionBtn, { backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border }]}
                    >
                      <Ionicons name="eye" size={16} color={C.text} />
                      <Text style={[styles.actionText, { color: C.text }]}>360°</Text>
                    </Pressable>
                  </View>

                  {onRouteTo || onOpenPlanB || onOpenSafetyFor ? (
                    <View style={[styles.sheetActions, { marginTop: 8 }]}>
                      {onRouteTo ? (
                        <Pressable
                          onPress={() => {
                            const d = selectedDest;
                            onSelectDest(null);
                            onRouteTo(d);
                          }}
                          style={[styles.actionBtn, { backgroundColor: C.cyanSoft, borderWidth: 1, borderColor: `${C.cyan}44` }]}
                        >
                          <Ionicons name="train-outline" size={15} color={C.cyan} />
                          <Text style={[styles.actionText, { color: C.cyan }]}>Route here</Text>
                        </Pressable>
                      ) : null}
                      {onOpenPlanB ? (
                        <Pressable
                          onPress={() => {
                            onSelectDest(null);
                            onOpenPlanB();
                          }}
                          style={[styles.actionBtn, { backgroundColor: C.amberSoft, borderWidth: 1, borderColor: `${C.amber}44` }]}
                        >
                          <Ionicons name="shuffle" size={15} color={C.amber} />
                          <Text style={[styles.actionText, { color: C.amber }]}>Plan B</Text>
                        </Pressable>
                      ) : null}
                      {onOpenSafetyFor ? (
                        <Pressable
                          onPress={() => {
                            const d = selectedDest;
                            onSelectDest(null);
                            onOpenSafetyFor(d);
                          }}
                          style={[styles.actionBtn, { backgroundColor: C.coralSoft, borderWidth: 1, borderColor: `${C.coral}44` }]}
                        >
                          <Ionicons name="shield-checkmark" size={15} color={C.coral} />
                          <Text style={[styles.actionText, { color: C.coral }]}>SOS Guide</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                </View>
              </ScrollView>
            </View>
          </View>
        ) : null}
      </Modal>

      <LocalPlacesSheet
        visible={localOpen}
        onClose={() => setLocalOpen(false)}
        onRoutePlace={(place) => {
          if (onRouteCorridor) onRouteCorridor(place.nearestCity, place.name);
        }}
        onAskAiPlace={(place) => {
          const prompt = `Plan a ${place.idealDays}-day budget trip to ${place.name}, ${place.stateOrRegion} starting from ${place.nearestCity} (${place.nearestHub} hub) under ₹${(place.budgetPerDayInr * place.idealDays).toLocaleString("en-IN")}/person.`;
          if (onAskAiPrompt) onAskAiPrompt(prompt);
        }}
      />
    </View>
  );
}

const makeStyles = (C: ThemePalette) =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  header: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 10 },
  miniAct: {
    width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center",
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
  },
  kicker: { ...MONO, fontSize: 10, color: C.cyan, fontWeight: "700", letterSpacing: 1.5 },
  title: { fontSize: 26, fontWeight: "700", color: C.text, letterSpacing: -0.6 },
  searchWrap: {
    flexDirection: "row", alignItems: "center", gap: 10,
    backgroundColor: C.surface, borderRadius: RADIUS.pill, paddingHorizontal: 16, height: 48,
    borderWidth: 1, borderColor: C.borderStrong,
  },
  spotCard: {
    height: 196, borderRadius: RADIUS.xl, overflow: "hidden",
    borderWidth: 1, borderColor: `${C.amber}55`, marginBottom: 4,
  },
  spotScrim: { flex: 1, padding: 16, justifyContent: "space-between" },
  spotCountry: { ...MONO, fontSize: 10, color: "#7DD3FC", fontWeight: "700", letterSpacing: 1.2 },
  spotTitle: { fontSize: 28, fontWeight: "700", color: C.white, letterSpacing: -0.6, marginTop: 2 },
  spotMeta: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 3 },
  spotSub: { flex: 1, fontSize: 12, color: "#CBD5E1" },
  spotPrice: { ...MONO, fontSize: 12, fontWeight: "700", color: "#FBBF24" },
  searchInput: { flex: 1, color: C.text, fontSize: 14, fontWeight: "500" },
  regionRow: { gap: 8, paddingVertical: 4 },
  regPill: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: RADIUS.pill,
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
  },
  regPillOn: { backgroundColor: C.cyan, borderColor: C.cyan },
  regText: { fontSize: 12, fontWeight: "700", color: C.textSub },
  vibePill: {
    paddingHorizontal: 11, paddingVertical: 5, borderRadius: RADIUS.pill,
    borderWidth: 1, borderColor: C.border, backgroundColor: "transparent",
  },
  vibeText: { fontSize: 11, fontWeight: "700", color: C.textMuted },
  addTripBtn: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    paddingVertical: 13, borderRadius: RADIUS.md, backgroundColor: C.amber, marginTop: 12,
  },
  addTripText: { fontSize: 14, fontWeight: "700", color: C.onAccent },
  colRow: { gap: 12 },
  listContent: { paddingHorizontal: 16, paddingBottom: 118, gap: 12 },
  emptyWrap: { alignItems: "center", paddingVertical: 64, gap: 12 },
  emptyTitle: { fontSize: 15, fontWeight: "700", color: C.textSub },
  resetBtn: {
    paddingHorizontal: 18, paddingVertical: 10, borderRadius: RADIUS.pill,
    backgroundColor: C.cyan,
  },
  resetBtnTxt: { fontSize: 13, fontWeight: "700", color: C.onAccent },
  card: {
    flex: 1, height: 196, borderRadius: RADIUS.lg, overflow: "hidden",
    borderWidth: 1, borderColor: C.border,
  },
  cardScrim: { flex: 1, justifyContent: "space-between", padding: 12 },
  cardTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  ratingBadge: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.pill,
    backgroundColor: "rgba(9,12,16,0.72)",
  },
  ratingText: { ...MONO, fontSize: 11, fontWeight: "700", color: C.white },
  heartBtn: {
    width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(9,12,16,0.68)",
  },
  cardCountry: { ...MONO, fontSize: 9, color: "#7DD3FC", fontWeight: "700", letterSpacing: 1 },
  cardName: { fontSize: 17, fontWeight: "700", color: C.white, marginTop: 1 },
  cardPrice: { ...MONO, fontSize: 10, color: "#CBD5E1", marginTop: 3 },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.65)", justifyContent: "flex-end" },
  sheet: {
    maxHeight: "88%", backgroundColor: C.surface,
    borderTopLeftRadius: 30, borderTopRightRadius: 30,
    borderWidth: 1, borderColor: C.border, overflow: "hidden",
  },
  sheetImg: { width: "100%", height: 220 },
  sheetImgScrim: { flex: 1, padding: 16, alignItems: "flex-end" },
  closeBtn: {
    width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(9,12,16,0.72)", borderWidth: 1, borderColor: "rgba(255,255,255,0.2)",
  },
  sheetBody: { paddingHorizontal: 20, gap: 10 },
  sheetTitle: { fontSize: 32, fontWeight: "700", color: C.text, letterSpacing: -0.8 },
  sheetTagline: { fontSize: 14, color: C.textSub, lineHeight: 20 },
  metaGrid: { flexDirection: "row", gap: 10, marginVertical: 6 },
  metaBox: {
    flex: 1, backgroundColor: C.surface2, borderRadius: RADIUS.sm, padding: 12,
    borderWidth: 1, borderColor: C.border,
  },
  metaVal: { ...MONO, fontSize: 16, fontWeight: "700", color: C.text },
  metaLbl: { fontSize: 11, color: C.textSub, marginTop: 2 },
  sheetSection: { fontSize: 15, fontWeight: "700", color: C.text, marginTop: 8 },
  hlRow: {
    flexDirection: "row", alignItems: "flex-start", gap: 10,
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border,
  },
  hlTime: { ...MONO, fontSize: 11, color: C.cyan, fontWeight: "700", width: 44 },
  hlTitle: { fontSize: 13, fontWeight: "700", color: C.text },
  hlNote: { fontSize: 12, color: C.textSub, marginTop: 2 },
  hlCost: { ...MONO, fontSize: 12, fontWeight: "700", color: C.amber },
  intelBox: {
    backgroundColor: C.surface2, borderRadius: RADIUS.md, padding: 14, gap: 4,
    borderWidth: 1, borderColor: `${C.emerald}48`, marginTop: 8,
  },
  intelHead: { fontSize: 13, fontWeight: "700", color: C.emerald, marginBottom: 2 },
  intelLine: { fontSize: 12, color: C.textSub },
  sheetActions: { flexDirection: "row", gap: 10, marginTop: 14 },
  actionBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    paddingVertical: 13, borderRadius: RADIUS.md,
  },
  actionText: { fontSize: 14, fontWeight: "700" },
});
