import React, { useEffect, useMemo, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import DESTINATIONS_RAW from "../data/destinations.json";
import {
  applyPlanBSwaps,
  buildIndoorMapsUrl,
  buildPlanB,
  buildPreviewTripForDestination,
  getIndoorBackupsForCity,
  SCENARIO_META,
  type PlanBScenario,
} from "../lib/planBEngine";
import { fetchLiveWeather, type LiveWeather } from "../lib/liveWeather";
import { searchUniversalCities, type RouteCity } from "../lib/routeEngine";
import { FX, money } from "../lib/format";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";
import {
  AnimatedMeter,
  CountUpText,
  GlassCard,
  RevealView,
  SheenBadge,
} from "../components/MotionPrimitives";
import { TopoBackdrop } from "../components/AtlasGraphics";
import { ScenarioMotionCanvas } from "../components/MotionGraphics2D";
import type { CurrencyCode, Destination, Trip } from "../types";

const DESTINATIONS = DESTINATIONS_RAW as Destination[];
const SCENARIO_ROWS: PlanBScenario[][] = [
  ["weather", "delay"],
  ["budget", "fatigue"],
];
const DELAY_STEPS = [2, 4, 6, 8] as const;

const SCENARIO_ICON: Record<PlanBScenario, keyof typeof Ionicons.glyphMap> = {
  weather: "rainy",
  delay: "time",
  budget: "wallet",
  fatigue: "leaf",
};

// 100% opaque surface tints prevent Android elevation ghost boxes inside cards
const TILE_BG_LIGHT: Record<PlanBScenario, string> = {
  weather: "#EDF7FD",
  delay: "#FEF6E7",
  budget: "#EAF9F2",
  fatigue: "#F3EEFD",
};
const TILE_BG_DARK: Record<PlanBScenario, string> = {
  weather: "#102330",
  delay: "#241D11",
  budget: "#0E241C",
  fatigue: "#1D1730",
};
const TILE_BORDER_LIGHT: Record<PlanBScenario, string> = {
  weather: "#0284C7",
  delay: "#D97706",
  budget: "#059669",
  fatigue: "#7C3AED",
};

interface PlanBScreenProps {
  trip: Trip;
  backupTrip: Trip | null;
  currency: CurrencyCode;
  onApplyPlanB: (next: Trip) => void;
  onUndoPlanB: () => void;
  onOpenSafety?: (city?: string, country?: string) => void;
  onAskAi?: (prompt: string) => void;
}

export function PlanBScreen({
  trip,
  backupTrip,
  currency,
  onApplyPlanB,
  onUndoPlanB,
  onOpenSafety,
  onAskAi,
}: PlanBScreenProps) {
  const { colors: C, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(C, isDark), [C, isDark]);

  const [scenario, setScenario] = useState<PlanBScenario>("weather");
  const [scope, setScope] = useState<"trip" | "places">("trip");
  const [placeQuery, setPlaceQuery] = useState("");
  const [selectedPlace, setSelectedPlace] = useState<Destination>(DESTINATIONS[0]);
  const [globalPlace, setGlobalPlace] = useState<RouteCity | null>(null);
  const [globalHits, setGlobalHits] = useState<RouteCity[]>([]);
  const [delayHours, setDelayHours] = useState<number>(4);
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [weatherByCity, setWeatherByCity] = useState<Record<string, LiveWeather>>({});

  // Filter all 110 curated destinations instantaneously
  const filteredPlaces = useMemo(() => {
    const q = placeQuery.trim().toLowerCase();
    if (!q) return DESTINATIONS;
    return DESTINATIONS.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.country.toLowerCase().includes(q) ||
        d.region.toLowerCase().includes(q)
    );
  }, [placeQuery]);

  // Also search worldwide cities when query isn't found in 110 Atlas
  useEffect(() => {
    if (scope !== "places") return;
    const q = placeQuery.trim();
    if (q.length < 3 || filteredPlaces.length > 0) {
      setGlobalHits([]);
      return;
    }
    const timer = setTimeout(() => {
      void searchUniversalCities(q).then((hits) => {
        setGlobalHits(hits.filter((h) => h.source === "global").slice(0, 5));
      });
    }, 260);
    return () => clearTimeout(timer);
  }, [scope, placeQuery, filteredPlaces.length]);

  const previewTrip = useMemo(() => {
    if (scope === "trip") return backupTrip ?? trip;
    if (globalPlace) {
      return {
        id: `global_${globalPlace.name}`,
        title: `${globalPlace.name} Backup`,
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date(Date.now() + 86_400_000 * 2).toISOString().slice(0, 10),
        travelers: 2,
        budgetUsd: 240,
        cities: [{ id: "g_city", name: globalPlace.name, country: globalPlace.country, days: 2 }],
        activities: [
          { id: "ga1", cityId: "g_city", dayIndex: 1, title: `${globalPlace.name} Old Town Walk`, category: "sightseeing", startTime: "09:30", endTime: "12:00", costUsd: 10, notes: "Morning outdoor explore" },
          { id: "ga2", cityId: "g_city", dayIndex: 1, title: `${globalPlace.name} Sunset Park & Market`, category: "sightseeing", startTime: "16:30", endTime: "19:00", costUsd: 18, notes: "Evening outdoor stroll" },
          { id: "ga3", cityId: "g_city", dayIndex: 2, title: `${globalPlace.name} Local Heritage Square`, category: "culture", startTime: "10:00", endTime: "12:30", costUsd: 15, notes: "Classic city center route" },
        ],
      } as Trip;
    }
    return buildPreviewTripForDestination(selectedPlace);
  }, [scope, backupTrip, trip, globalPlace, selectedPlace]);

  const sourceTrip = previewTrip;
  const activeCityName = scope === "trip" ? sourceTrip.cities[0]?.name || "Jaipur" : globalPlace?.name || selectedPlace.name;
  const activeCountryName = scope === "trip" ? sourceTrip.cities[0]?.country || "" : globalPlace?.country || selectedPlace.country;
  const indoorSpots = useMemo(
    () => getIndoorBackupsForCity(activeCityName, activeCountryName),
    [activeCityName, activeCountryName]
  );

  useEffect(() => {
    let alive = true;
    void Promise.all(
      sourceTrip.cities.map(async (city) => {
        if (globalPlace && scope === "places" && city.name === globalPlace.name) {
          const w = await fetchLiveWeather(globalPlace.lat, globalPlace.lng);
          return w ? ([city.name, w] as const) : null;
        }
        const match = DESTINATIONS.find((d) => d.name.toLowerCase() === city.name.toLowerCase());
        if (!match) return null;
        const w = await fetchLiveWeather(match.lat, match.lng);
        return w ? ([city.name, w] as const) : null;
      })
    ).then((pairs) => {
      if (!alive) return;
      const map: Record<string, LiveWeather> = {};
      for (const p of pairs) if (p) map[p[0]] = p[1];
      setWeatherByCity(map);
    });
    return () => {
      alive = false;
    };
  }, [sourceTrip.id, scope, globalPlace?.name]);

  const countsByScenario = useMemo(
    () => ({
      weather: buildPlanB(sourceTrip, "weather", delayHours).length,
      delay: buildPlanB(sourceTrip, "delay", delayHours).length,
      budget: buildPlanB(sourceTrip, "budget", delayHours).length,
      fatigue: buildPlanB(sourceTrip, "fatigue", delayHours).length,
    }),
    [sourceTrip, delayHours]
  );

  useEffect(() => {
    setExcludedIds([]);
  }, [scenario, trip.id, delayHours]);

  const allSwaps = useMemo(
    () => buildPlanB(sourceTrip, scenario, delayHours),
    [sourceTrip, scenario, delayHours]
  );
  const selectedSwaps = useMemo(
    () => allSwaps.filter((s) => !excludedIds.includes(s.id)),
    [allSwaps, excludedIds]
  );

  const origTotalUsd = useMemo(
    () => sourceTrip.activities.reduce((s, a) => s + a.costUsd, 0),
    [sourceTrip]
  );
  const totalSavingsUsd = selectedSwaps.reduce((s, x) => s + x.savingsUsd, 0);
  const totalSavingsLocal = Math.round(totalSavingsUsd * FX[currency].rate);
  const afterTotalUsd = Math.max(0, origTotalUsd - totalSavingsUsd);
  const savingsPct =
    origTotalUsd > 0 ? Math.min(100, Math.round((totalSavingsUsd / origTotalUsd) * 100)) : 0;

  const weatherAlert = useMemo(() => {
    for (const [city, w] of Object.entries(weatherByCity)) {
      if (/rain|storm|shower|drizzle/i.test(w.label)) {
        return `${w.label} in ${city} (${w.tempC}°C) — indoor swaps ready`;
      }
      if (w.tempC >= 37) {
        return `High heat in ${city} (${w.tempC}°C) — shaded swaps ready`;
      }
    }
    return null;
  }, [weatherByCity]);

  const activeMeta = SCENARIO_META[scenario];
  const toggleSwap = (id: string) => {
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    setExcludedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAll = () => {
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    if (excludedIds.length === 0) setExcludedIds(allSwaps.map((s) => s.id));
    else setExcludedIds([]);
  };

  const handleApply = () => {
    if (selectedSwaps.length === 0) return;
    if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onApplyPlanB(applyPlanBSwaps(sourceTrip, selectedSwaps, delayHours));
  };

  const handleUndo = () => {
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onUndoPlanB();
  };

  const backupText = useMemo(() => {
    const header = `Plan B Rescue — ${trip.title} (${activeMeta.label}${scenario === "delay" ? ` +${delayHours}h` : ""})`;
    const lines = selectedSwaps.map((sw) =>
      sw.action === "remove"
        ? `• Day ${sw.dayIndex} (${sw.cityName}): Skip ${sw.originalTitle} → Rest break`
        : `• Day ${sw.dayIndex} (${sw.cityName}): ${sw.originalTitle} → ${sw.replacementTitle}`
    );
    return [header, ...lines, totalSavingsUsd > 0 ? `Est. savings: ${money(totalSavingsUsd, currency)}` : ""]
      .filter(Boolean)
      .join("\n");
  }, [trip.title, activeMeta.label, scenario, delayHours, selectedSwaps, totalSavingsUsd, currency]);

  const handleShare = async () => {
    if (selectedSwaps.length === 0) return;
    try {
      await Share.share({ message: backupText });
    } catch {
      // ignore dismiss
    }
  };

  const handleCopy = async () => {
    if (selectedSwaps.length === 0) return;
    await Clipboard.setStringAsync(backupText);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setCopiedBackup(true);
    setTimeout(() => setCopiedBackup(false), 1600);
  };

  const weatherEntries = Object.entries(weatherByCity);
  const heroColors: [string, string, string] = isDark
    ? ["#0B1626", "#102338", "#0B1E2E"]
    : ["#0F2740", "#0C4A6E", "#0B6E99"];

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Editorial Hero Card */}
      <RevealView delay={0} offsetY={10}>
        <View style={styles.heroCard}>
          <LinearGradient
            colors={heroColors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <TopoBackdrop opacity={0.26} />
          <View style={styles.heroInner}>
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.heroBadgeRow}>
                <View style={styles.tripPill}>
                  <Ionicons name="briefcase-outline" size={11} color="#FDE68A" />
                  <Text style={styles.tripPillTxt} numberOfLines={1}>
                    {trip.title}
                  </Text>
                </View>
                {backupTrip ? (
                  <View style={styles.liveActiveBadge}>
                    <View style={styles.liveDot} />
                    <Text style={styles.liveActiveTxt}>ACTIVE</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.heroTitle}>Rescue your trip</Text>
              <Text style={styles.heroSub}>
                {`${sourceTrip.activities.length} stops analyzed across ${sourceTrip.cities.length} cit${sourceTrip.cities.length === 1 ? "y" : "ies"}. Restore Plan A anytime.`}
              </Text>
            </View>
            <View style={styles.sceneGlass}>
              <ScenarioMotionCanvas scenario={scenario} onDark />
            </View>
          </View>

          {weatherEntries.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.heroWeatherRow}
            >
              {weatherEntries.map(([city, w]) => (
                <View key={city} style={styles.heroWeatherPill}>
                  <Ionicons name="partly-sunny" size={12} color="#7DD3FC" />
                  <Text style={styles.heroWeatherCity}>{city}</Text>
                  <Text style={styles.heroWeatherVal}>{`${w.tempC}°C`}</Text>
                </View>
              ))}
            </ScrollView>
          ) : null}
        </View>
      </RevealView>

      {/* Active Trip vs All 110+ Places Scope Toggle */}
      <RevealView delay={30}>
        <View style={styles.scopeWrap}>
          <Pressable
            onPress={() => {
              if (Platform.OS !== "web") void Haptics.selectionAsync();
              setScope("trip");
              setGlobalPlace(null);
            }}
            style={[styles.scopeBtn, scope === "trip" && styles.scopeBtnOn]}
          >
            <Ionicons name="briefcase-outline" size={14} color={scope === "trip" ? C.onAccent : C.textSub} />
            <Text style={[styles.scopeTxt, scope === "trip" && { color: C.onAccent }]}>Active Trip</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              if (Platform.OS !== "web") void Haptics.selectionAsync();
              setScope("places");
            }}
            style={[styles.scopeBtn, scope === "places" && styles.scopeBtnOn]}
          >
            <Ionicons name="globe-outline" size={14} color={scope === "places" ? C.onAccent : C.textSub} />
            <Text style={[styles.scopeTxt, scope === "places" && { color: C.onAccent }]}>All 110+ Places</Text>
          </Pressable>
        </View>
      </RevealView>

      {/* All 110+ Places Picker & Worldwide Search */}
      {scope === "places" ? (
        <RevealView delay={45}>
          <GlassCard style={styles.placePickerCard}>
            <View style={styles.placeSearchRow}>
              <Ionicons name="search" size={16} color={C.cyan} />
              <TextInput
                value={placeQuery}
                onChangeText={setPlaceQuery}
                placeholder="Search any of 110 cities or worldwide…"
                placeholderTextColor={C.textMuted}
                style={styles.placeSearchInput}
              />
              {placeQuery ? (
                <Pressable onPress={() => setPlaceQuery("")} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={C.textMuted} />
                </Pressable>
              ) : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {filteredPlaces.slice(0, 24).map((d) => {
                const on = !globalPlace && selectedPlace.id === d.id;
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => {
                      if (Platform.OS !== "web") void Haptics.selectionAsync();
                      setGlobalPlace(null);
                      setSelectedPlace(d);
                    }}
                    style={[styles.placeChip, on && { backgroundColor: C.cyan, borderColor: C.cyan }]}
                  >
                    <Text style={[styles.placeChipTxt, on && { color: C.onAccent }]}>{d.name}</Text>
                  </Pressable>
                );
              })}
              {globalHits.map((g, i) => (
                <Pressable
                  key={`g-${g.name}-${i}`}
                  onPress={() => {
                    if (Platform.OS !== "web") void Haptics.selectionAsync();
                    setGlobalPlace(g);
                  }}
                  style={[styles.placeChip, globalPlace?.name === g.name && { backgroundColor: C.emerald, borderColor: C.emerald }]}
                >
                  <Text style={[styles.placeChipTxt, globalPlace?.name === g.name && { color: C.onAccent }]}>
                    {`🌍 ${g.name}`}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <Text style={styles.placeHint}>
              {`Showing tailored indoor & rescue swaps for ${activeCityName}${activeCountryName ? `, ${activeCountryName}` : ""} · ${filteredPlaces.length}/110 atlas matches`}
            </Text>
          </GlassCard>
        </RevealView>
      ) : null}

      {/* Live Weather Disruption Alert Banner */}
      {weatherAlert ? (
        <RevealView delay={40}>
          <Pressable
            onPress={() => setScenario("weather")}
            style={({ pressed }) => [styles.alertBanner, pressed && { opacity: 0.85 }]}
          >
            <View style={styles.alertIconBox}>
              <Ionicons name="thunderstorm" size={15} color={C.amber} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.alertTitle}>Live weather trigger</Text>
              <Text style={styles.alertTxt}>{weatherAlert}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={C.amber} />
          </Pressable>
        </RevealView>
      ) : null}

      {backupTrip ? (
        <RevealView delay={50}>
          <View style={styles.activeStrip}>
            <SheenBadge label="PLAN B APPLIED" color={C.emerald} bg={C.emeraldSoft} />
            <Pressable onPress={handleUndo} style={styles.undoInlineBtn}>
              <Ionicons name="arrow-undo" size={14} color={C.coral} />
              <Text style={styles.undoInlineTxt}>Restore Plan A</Text>
            </Pressable>
          </View>
        </RevealView>
      ) : null}

      {onOpenSafety || onAskAi ? (
        <RevealView delay={60}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {onAskAi ? (
              <Pressable
                onPress={() =>
                  onAskAi(
                    `Give me 3 smart Plan B indoor backup spots and budget tips for ${activeCityName}${activeCountryName ? `, ${activeCountryName}` : ""} during ${activeMeta.label.toLowerCase()}.`
                  )
                }
                style={[styles.undoInlineBtn, { flex: 1, justifyContent: "center", backgroundColor: C.emeraldSoft, borderColor: `${C.emerald}55`, paddingVertical: 9 }]}
              >
                <Ionicons name="sparkles" size={14} color={C.emerald} />
                <Text style={[styles.undoInlineTxt, { color: C.emerald }]}>Ask AI Backups</Text>
              </Pressable>
            ) : null}
            {onOpenSafety ? (
              <Pressable
                onPress={() => onOpenSafety(activeCityName, activeCountryName)}
                style={[styles.undoInlineBtn, { flex: 1, justifyContent: "center", backgroundColor: C.coralSoft, borderColor: `${C.coral}55`, paddingVertical: 9 }]}
              >
                <Ionicons name="shield-checkmark" size={14} color={C.coral} />
                <Text style={[styles.undoInlineTxt, { color: C.coral }]}>SOS Radar</Text>
              </Pressable>
            ) : null}
          </View>
        </RevealView>
      ) : null}

      {/* True 50/50 2-Row × 2-Column Scenario Grid (zero Pressable shrink bug!) */}
      <RevealView delay={75}>
        <Text style={styles.sectionLabel}>CHOOSE DISRUPTION SCENARIO</Text>
        <View style={styles.gridWrap}>
          {SCENARIO_ROWS.map((pair, rIdx) => (
            <View key={rIdx} style={styles.gridRow}>
              {pair.map((sc) => {
                const meta = SCENARIO_META[sc];
                const on = scenario === sc;
                const cnt = countsByScenario[sc];
                const accent = isDark ? meta.color : TILE_BORDER_LIGHT[sc];
                const bg = on ? (isDark ? TILE_BG_DARK[sc] : TILE_BG_LIGHT[sc]) : C.surface;
                return (
                  <View key={sc} style={{ flex: 1 }}>
                    <GlassCard
                      onPress={() => {
                        if (Platform.OS !== "web") void Haptics.selectionAsync();
                        setScenario(sc);
                      }}
                      accessibilityLabel={`Preview ${meta.label} with ${cnt} swaps`}
                      highlight="transparent"
                      containerStyle={{ flex: 1 }}
                      style={[
                        styles.scTile,
                        {
                          backgroundColor: bg,
                          borderColor: on ? accent : C.border,
                          borderWidth: on ? 1.5 : 1,
                        },
                      ]}
                    >
                      <View style={styles.scTop}>
                        <View
                          style={[
                            styles.scIconWrap,
                            { backgroundColor: isDark ? `${accent}26` : `${accent}16` },
                          ]}
                        >
                          <Ionicons name={SCENARIO_ICON[sc]} size={18} color={accent} />
                        </View>
                        <View
                          style={[
                            styles.scCountPill,
                            on
                              ? { backgroundColor: accent }
                              : { backgroundColor: C.surface2, borderColor: C.border, borderWidth: 1 },
                          ]}
                        >
                          <Text
                            style={[
                              styles.scCountTxt,
                              { color: on ? (isDark ? "#061829" : "#FFFFFF") : C.textSub },
                            ]}
                          >
                            {cnt}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.scLabel} numberOfLines={1}>
                        {meta.label}
                      </Text>
                      <Text style={styles.scSub} numberOfLines={2}>
                        {meta.sub}
                      </Text>
                    </GlassCard>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      </RevealView>

      {/* Delay Hours Stepper */}
      {scenario === "delay" ? (
        <RevealView delay={95}>
          <GlassCard style={styles.delayCard}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Ionicons name="airplane-outline" size={14} color={C.amber} />
              <Text style={styles.delayLbl}>SHIFT DAY 1 BY</Text>
            </View>
            <View style={styles.delaySeg}>
              {DELAY_STEPS.map((h) => {
                const on = delayHours === h;
                return (
                  <Pressable
                    key={h}
                    onPress={() => {
                      if (Platform.OS !== "web") void Haptics.selectionAsync();
                      setDelayHours(h);
                    }}
                    style={[styles.delayPill, on && { backgroundColor: C.amber }]}
                  >
                    <Text style={[styles.delayPillTxt, on && { color: C.onAccent }]}>+{h}h</Text>
                  </Pressable>
                );
              })}
            </View>
          </GlassCard>
        </RevealView>
      ) : null}

      {/* Unified Before → After Impact Bento + Primary Apply / Undo Action */}
      <RevealView delay={120}>
        <GlassCard style={styles.impactCard} highlight={`${C.emerald}12`}>
          <View style={styles.impactTopRow}>
            <View style={styles.metricCol}>
              <Text style={styles.metricLbl}>PLAN A</Text>
              <Text style={styles.metricOld}>{money(origTotalUsd, currency)}</Text>
            </View>
            <View style={styles.metricArrow}>
              <Ionicons name="arrow-forward" size={15} color={C.emerald} />
            </View>
            <View style={styles.metricCol}>
              <Text style={[styles.metricLbl, { color: C.emerald }]}>PLAN B</Text>
              <Text style={styles.metricNew}>{money(afterTotalUsd, currency)}</Text>
            </View>
            <View style={styles.saveBadge}>
              {totalSavingsUsd > 0 ? (
                <>
                  <CountUpText
                    target={totalSavingsLocal}
                    prefix={`-${FX[currency].symbol}`}
                    style={styles.saveBadgeVal}
                  />
                  <Text style={styles.saveBadgePct}>{`${savingsPct}% saved`}</Text>
                </>
              ) : (
                <Text style={styles.saveBadgeVal}>No extra</Text>
              )}
            </View>
          </View>

          {totalSavingsUsd > 0 ? (
            <AnimatedMeter value={100 - savingsPct} color={C.emerald} delay={120} />
          ) : null}

          <View style={styles.impactActionRow}>
            {scope === "places" ? (
              <Pressable
                onPress={() => void Linking.openURL(buildIndoorMapsUrl(activeCityName, activeCountryName))}
                style={[styles.applyMainBtn, { backgroundColor: C.cyan }]}
                accessibilityLabel={`Open indoor backups for ${activeCityName} on Google Maps`}
              >
                <Ionicons name="map-outline" size={16} color={C.onAccent} />
                <Text style={[styles.applyMainTxt, { color: C.onAccent }]}>
                  {`Indoor Map · ${activeCityName}`}
                </Text>
              </Pressable>
            ) : backupTrip ? (
              <Pressable
                onPress={handleUndo}
                style={[styles.applyMainBtn, { backgroundColor: C.coralDeep }]}
                accessibilityLabel="Undo Plan B and restore Plan A"
              >
                <Ionicons name="arrow-undo" size={16} color="#FFFFFF" />
                <Text style={[styles.applyMainTxt, { color: "#FFFFFF" }]}>Undo Plan B</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={handleApply}
                disabled={selectedSwaps.length === 0}
                style={[
                  styles.applyMainBtn,
                  { backgroundColor: C.amber },
                  selectedSwaps.length === 0 && { opacity: 0.45 },
                ]}
                accessibilityLabel={`Apply ${selectedSwaps.length} Plan B swaps`}
              >
                <Ionicons name="flash" size={16} color={C.onAccent} />
                <Text style={[styles.applyMainTxt, { color: C.onAccent }]}>
                  {`Apply ${selectedSwaps.length} Swap${selectedSwaps.length === 1 ? "" : "s"}`}
                </Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => void handleShare()}
              disabled={selectedSwaps.length === 0}
              style={[styles.iconUtilBtn, selectedSwaps.length === 0 && { opacity: 0.45 }]}
              accessibilityLabel="Share Plan B rescue"
            >
              <Ionicons name="share-social-outline" size={17} color={C.cyan} />
            </Pressable>
            <Pressable
              onPress={() => void handleCopy()}
              disabled={selectedSwaps.length === 0}
              style={[styles.iconUtilBtn, selectedSwaps.length === 0 && { opacity: 0.45 }]}
              accessibilityLabel="Copy Plan B text"
            >
              <Ionicons
                name={copiedBackup ? "checkmark-circle" : "copy-outline"}
                size={17}
                color={copiedBackup ? C.emerald : C.cyan}
              />
            </Pressable>
          </View>
        </GlassCard>
      </RevealView>

      {/* Suggested Swaps Header */}
      {allSwaps.length > 0 ? (
        <View style={styles.listHead}>
          <Text style={styles.listHeadLbl}>
            {`${selectedSwaps.length} OF ${allSwaps.length} RESCUE SWAPS SELECTED`}
          </Text>
          <Pressable onPress={toggleAll} hitSlop={8}>
            <Text style={styles.selectAllTxt}>
              {excludedIds.length === 0 ? "Clear all" : "Select all"}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* Editorial Timeline Swap Cards */}
      {allSwaps.length === 0 ? (
        <GlassCard style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Ionicons name="shield-checkmark" size={26} color={C.emerald} />
          </View>
          <Text style={styles.emptyTitle}>Already weather &amp; pace resilient</Text>
          <Text style={styles.emptySub}>
            No stops on {trip.title} need adjustment for {activeMeta.label}. Switch scenarios above to simulate another disruption.
          </Text>
        </GlassCard>
      ) : (
        <View style={{ gap: 12 }}>
          {allSwaps.map((sw, idx) => {
            const checked = !excludedIds.includes(sw.id);
            const accent =
              sw.action === "shift"
                ? C.amber
                : sw.action === "remove"
                  ? isDark
                    ? "#A78BFA"
                    : "#7C3AED"
                  : C.emerald;
            return (
              <RevealView key={sw.id} delay={135 + idx * 45}>
                <GlassCard
                  onPress={() => toggleSwap(sw.id)}
                  accessibilityLabel={`${checked ? "Exclude" : "Include"} swap for ${sw.originalTitle}`}
                  style={[
                    styles.swapCard,
                    checked && { borderColor: `${accent}66` },
                    !checked && { opacity: 0.52 },
                  ]}
                  highlight="transparent"
                >
                  <View
                    pointerEvents="none"
                    style={[styles.accentRail, { backgroundColor: checked ? accent : C.border }]}
                  />
                  <View style={styles.swapBody}>
                    <View style={styles.swapTop}>
                      <View style={styles.dayChipRow}>
                        <View style={[styles.dayBadge, { backgroundColor: `${accent}1F` }]}>
                          <Text style={[styles.dayBadgeTxt, { color: accent }]}>
                            {`DAY ${sw.dayIndex}`}
                          </Text>
                        </View>
                        <Text style={styles.swapCity} numberOfLines={1}>
                          {sw.cityName}
                        </Text>
                        <Text style={styles.swapTime}>{sw.originalTime}</Text>
                      </View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                        {sw.savingsUsd > 0 ? (
                          <View style={styles.saveMiniPill}>
                            <Text style={styles.saveMiniTxt}>-{money(sw.savingsUsd, currency)}</Text>
                          </View>
                        ) : null}
                        <Ionicons
                          name={checked ? "checkmark-circle" : "ellipse-outline"}
                          size={22}
                          color={checked ? accent : C.textMuted}
                        />
                      </View>
                    </View>

                    <View style={styles.diffBlock}>
                      <View style={styles.diffRow}>
                        <View style={styles.dotOld} />
                        <Text style={styles.origTitle} numberOfLines={1}>
                          {sw.originalTitle}
                        </Text>
                      </View>
                      <View style={styles.connectorRow}>
                        <View style={styles.connectorLine} />
                        <Text style={styles.reasonText}>{sw.reason}</Text>
                      </View>
                      <View
                        style={[
                          styles.repBox,
                          {
                            backgroundColor: isDark ? `${accent}18` : `${accent}11`,
                            borderColor: `${accent}44`,
                          },
                        ]}
                      >
                        <Ionicons
                          name={
                            sw.action === "shift"
                              ? "time"
                              : sw.action === "remove"
                                ? "cafe"
                                : "sparkles"
                          }
                          size={15}
                          color={accent}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.repTitle, { color: accent }]}>
                            {sw.replacementTitle}
                          </Text>
                          <Text style={styles.repNote}>{sw.replacementNotes}</Text>
                        </View>
                      </View>
                    </View>
                  </View>
                </GlassCard>
              </RevealView>
            );
          })}
        </View>
      )}
      {/* Tailored Indoor Backup Directory for the Active / Selected City */}
      <RevealView delay={220}>
        <GlassCard style={styles.indoorCard} highlight="transparent">
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <Text style={styles.sectionLabel}>{`TOP INDOOR BACKUPS · ${activeCityName.toUpperCase()}`}</Text>
            <Pressable
              onPress={() => void Linking.openURL(buildIndoorMapsUrl(activeCityName, activeCountryName))}
              hitSlop={8}
            >
              <Text style={styles.selectAllTxt}>Live Map ↗</Text>
            </Pressable>
          </View>
          {indoorSpots.map((sp, i) => (
            <View key={sp.title} style={[styles.indoorRow, i > 0 && { borderTopWidth: 1, borderTopColor: C.border }]}>
              <View style={styles.indoorIcon}>
                <Ionicons name="umbrella-outline" size={15} color={C.cyan} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.indoorTitle}>{sp.title}</Text>
                <Text style={styles.indoorNote}>{sp.notes}</Text>
              </View>
              <Text style={styles.indoorCost}>{sp.costUsd > 0 ? money(sp.costUsd, currency) : "Free"}</Text>
            </View>
          ))}
        </GlassCard>
      </RevealView>
    </ScrollView>
  );
}

const makeStyles = (C: ThemePalette, isDark: boolean) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },
    content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 124, gap: 14 },

    // Hero
    heroCard: {
      borderRadius: RADIUS.r24,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: isDark ? "rgba(56,189,248,0.22)" : "rgba(15,23,42,0.08)",
      padding: 18,
      gap: 12,
    },
    heroInner: { flexDirection: "row", alignItems: "center", gap: 12 },
    heroBadgeRow: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
    tripPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 9,
      paddingVertical: 3.5,
      borderRadius: RADIUS.full,
      backgroundColor: "rgba(255,255,255,0.14)",
      maxWidth: 195,
    },
    tripPillTxt: { ...MONO, fontSize: 10, fontWeight: "700", color: "#FDE68A" },
    liveActiveBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3.5,
      borderRadius: RADIUS.full,
      backgroundColor: "rgba(16,185,129,0.24)",
    },
    liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#34D399" },
    liveActiveTxt: { ...MONO, fontSize: 9, fontWeight: "700", color: "#6EE7B7" },
    heroTitle: { fontSize: 27, lineHeight: 32, fontWeight: "700", color: "#FFFFFF", letterSpacing: -0.6 },
    heroSub: { fontSize: 12.5, color: "#CBD5E1", lineHeight: 18 },
    sceneGlass: {
      width: 72,
      height: 72,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: "rgba(255,255,255,0.10)",
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.20)",
    },
    heroWeatherRow: { gap: 8, paddingTop: 2 },
    heroWeatherPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
      backgroundColor: "rgba(255,255,255,0.12)",
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.16)",
    },
    heroWeatherCity: { fontSize: 11, fontWeight: "700", color: "#FFFFFF" },
    heroWeatherVal: { ...MONO, fontSize: 11, fontWeight: "700", color: "#7DD3FC" },

    // Scope Toggle & All 110+ Places Picker
    scopeWrap: {
      flexDirection: "row",
      gap: 6,
      padding: 4,
      borderRadius: RADIUS.full,
      backgroundColor: C.surface2,
      borderWidth: 1,
      borderColor: C.border,
    },
    scopeBtn: {
      flex: 1,
      height: 38,
      borderRadius: RADIUS.full,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    scopeBtnOn: { backgroundColor: C.cyan },
    scopeTxt: { fontSize: 12.5, fontWeight: "700", color: C.textSub },
    placePickerCard: { padding: 14, gap: 10 },
    placeSearchRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      height: 42,
      paddingHorizontal: 12,
      borderRadius: RADIUS.full,
      backgroundColor: C.surface2,
      borderWidth: 1,
      borderColor: C.border,
    },
    placeSearchInput: { flex: 1, color: C.text, fontSize: 13.5 },
    placeChip: {
      paddingHorizontal: 12,
      paddingVertical: 6.5,
      borderRadius: RADIUS.full,
      backgroundColor: C.surface2,
      borderWidth: 1,
      borderColor: C.border,
    },
    placeChipTxt: { fontSize: 12, fontWeight: "700", color: C.textSub },
    placeHint: { fontSize: 11, color: C.textMuted },
    indoorCard: { padding: 16, gap: 8 },
    indoorRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
    indoorIcon: {
      width: 34,
      height: 34,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: C.cyanSoft,
    },
    indoorTitle: { fontSize: 13.5, fontWeight: "700", color: C.text },
    indoorNote: { fontSize: 11.5, color: C.textSub, marginTop: 1 },
    indoorCost: { ...MONO, fontSize: 12, fontWeight: "700", color: C.emerald },

    // Alert & Active Strip
    alertBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 13,
      paddingVertical: 11,
      borderRadius: RADIUS.r16,
      backgroundColor: C.amberSoft,
      borderWidth: 1,
      borderColor: `${C.amber}55`,
    },
    alertIconBox: {
      width: 32,
      height: 32,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: `${C.amber}24`,
    },
    alertTitle: { ...MONO, fontSize: 9.5, fontWeight: "700", color: C.amber, letterSpacing: 0.8 },
    alertTxt: { fontSize: 12.5, fontWeight: "700", color: C.text, marginTop: 1 },
    activeStrip: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    undoInlineBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
      backgroundColor: C.coralSoft,
      borderWidth: 1,
      borderColor: `${C.coral}55`,
    },
    undoInlineTxt: { fontSize: 12, fontWeight: "700", color: C.coral },

    // True 2-column Scenario Grid
    sectionLabel: {
      ...MONO,
      fontSize: 10.5,
      fontWeight: "700",
      color: C.textMuted,
      letterSpacing: 1,
      marginBottom: 8,
    },
    gridWrap: { gap: 10 },
    gridRow: { flexDirection: "row", alignItems: "stretch", gap: 10 },
    scTile: { width: "100%", flex: 1, minHeight: 118, padding: 14, gap: 5 },
    scTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
    scIconWrap: { width: 36, height: 36, borderRadius: 11, alignItems: "center", justifyContent: "center" },
    scCountPill: { minWidth: 26, height: 22, paddingHorizontal: 7, borderRadius: RADIUS.full, alignItems: "center", justifyContent: "center" },
    scCountTxt: { ...MONO, fontSize: 11, fontWeight: "700" },
    scLabel: { fontSize: 15, fontWeight: "700", color: C.text },
    scSub: { fontSize: 11.5, lineHeight: 15.5, color: C.textSub },

    // Delay Stepper
    delayCard: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 14,
      paddingVertical: 11,
    },
    delayLbl: { ...MONO, fontSize: 10, fontWeight: "700", color: C.textSub, letterSpacing: 0.9 },
    delaySeg: {
      flexDirection: "row",
      gap: 4,
      padding: 3,
      borderRadius: RADIUS.full,
      backgroundColor: C.surface2,
    },
    delayPill: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADIUS.full },
    delayPillTxt: { ...MONO, fontSize: 11.5, fontWeight: "700", color: C.textSub },

    // Unified Impact Bento + Primary Action
    impactCard: { padding: 16, gap: 12 },
    impactTopRow: { flexDirection: "row", alignItems: "center", gap: 9 },
    metricCol: { gap: 1 },
    metricLbl: { ...MONO, fontSize: 9.5, fontWeight: "700", color: C.textMuted, letterSpacing: 0.8 },
    metricOld: { ...MONO, fontSize: 14, fontWeight: "700", color: C.textSub, textDecorationLine: "line-through" },
    metricNew: { ...MONO, fontSize: 17, fontWeight: "700", color: C.text },
    metricArrow: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: C.emeraldSoft,
    },
    saveBadge: {
      marginLeft: "auto",
      alignItems: "flex-end",
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: RADIUS.r12,
      backgroundColor: C.emeraldSoft,
      borderWidth: 1,
      borderColor: `${C.emerald}44`,
    },
    saveBadgeVal: { ...MONO, fontSize: 13, fontWeight: "700", color: C.emerald },
    saveBadgePct: { ...MONO, fontSize: 9.5, fontWeight: "700", color: C.emerald, opacity: 0.85 },
    impactActionRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    applyMainBtn: {
      flex: 1,
      height: 44,
      borderRadius: RADIUS.full,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
    },
    applyMainTxt: { fontSize: 13.5, fontWeight: "700" },
    iconUtilBtn: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.full,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: C.surface2,
      borderWidth: 1,
      borderColor: C.border,
    },

    // Swaps Header & Empty
    listHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 2,
      marginTop: 2,
    },
    listHeadLbl: {
      ...MONO,
      fontSize: 10.5,
      fontWeight: "700",
      color: C.textMuted,
      letterSpacing: 1,
    },
    selectAllTxt: { fontSize: 12, fontWeight: "700", color: C.cyan },
    emptyCard: { padding: 26, alignItems: "center", gap: 8 },
    emptyIcon: {
      width: 52,
      height: 52,
      borderRadius: 26,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: C.emeraldSoft,
    },
    emptyTitle: { fontSize: 16, fontWeight: "700", color: C.text, textAlign: "center" },
    emptySub: { fontSize: 12.5, color: C.textSub, textAlign: "center", lineHeight: 18 },

    // Timeline Swap Cards
    swapCard: { flexDirection: "row", overflow: "hidden" },
    accentRail: { width: 4 },
    swapBody: { flex: 1, padding: 14, gap: 10 },
    swapTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    dayChipRow: { flexDirection: "row", alignItems: "center", gap: 7, flex: 1 },
    dayBadge: { paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: RADIUS.r6 },
    dayBadgeTxt: { ...MONO, fontSize: 9.5, fontWeight: "700" },
    swapCity: { fontSize: 12.5, fontWeight: "700", color: C.text, flexShrink: 1 },
    swapTime: { ...MONO, fontSize: 11, color: C.textMuted },
    saveMiniPill: {
      paddingHorizontal: 7,
      paddingVertical: 2.5,
      borderRadius: RADIUS.full,
      backgroundColor: C.emeraldSoft,
    },
    saveMiniTxt: { ...MONO, fontSize: 10, fontWeight: "700", color: C.emerald },
    diffBlock: { gap: 4 },
    diffRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    dotOld: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.coral },
    origTitle: {
      flex: 1,
      fontSize: 13.5,
      color: isDark ? "#FCA5A5" : C.coral,
      textDecorationLine: "line-through",
      fontWeight: "600",
    },
    connectorRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 2.5 },
    connectorLine: { width: 2, height: 14, backgroundColor: C.border },
    reasonText: { fontSize: 11, color: C.textMuted, fontWeight: "600" },
    repBox: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 9,
      borderRadius: RADIUS.r12,
      padding: 11,
      borderWidth: 1,
    },
    repTitle: { fontSize: 13.5, fontWeight: "700" },
    repNote: { fontSize: 12, color: C.textSub, marginTop: 2, lineHeight: 17 },
  });
