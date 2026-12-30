import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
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
import {
  compareTransitCoords,
  fetchLiveRoadRoute,
  findExactLocalCity,
  POPULAR_CORRIDORS,
  resolveUniversalCity,
  searchUniversalCities,
  type LiveRoadRoute,
  type RouteCity,
  type RoutePriority,
  type TransitModeId,
} from "../lib/routeEngine";
import { fmtHours, money } from "../lib/format";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";
import { AnimatedMeter, CountUpText, GlassCard, GlowFrame, RevealView } from "../components/MotionPrimitives";
import { AmbientGlow, TopoBackdrop } from "../components/AtlasGraphics";
import { AnimatedRouteArc, SpinActionIcon } from "../components/MotionGraphics2D";
import type { CurrencyCode } from "../types";

const PRIORITIES: Array<{ id: RoutePriority; label: string }> = [
  { id: "balanced", label: "Balanced" },
  { id: "cost", label: "Cheapest" },
  { id: "peace", label: "Peaceful" },
  { id: "speed", label: "Fastest" },
];

const MODE_ICON: Record<TransitModeId, keyof typeof Ionicons.glyphMap> = {
  flight: "airplane",
  train: "train",
  train_ur: "ticket",
  bus: "bus",
  car: "car",
};

interface RoutesScreenProps {
  currency: CurrencyCode;
  initialCorridor?: { from: string; to: string; nonce: number } | null;
  onOpenStudentHub?: () => void;
  onAskAi?: (prompt: string) => void;
}

const FX_QUICK: Record<string, number> = {
  INR: 84.5, USD: 1, EUR: 0.92, GBP: 0.79, JPY: 155, AED: 3.67, THB: 34.5, SGD: 1.35,
};
const FX_CODES = Object.keys(FX_QUICK);

const DEFAULT_FROM: RouteCity = findExactLocalCity("Ahmedabad") ?? {
  name: "Ahmedabad",
  country: "India",
  region: "Gujarat",
  lat: 23.0225,
  lng: 72.5714,
  source: "atlas",
};
const DEFAULT_TO: RouteCity = findExactLocalCity("Lucknow") ?? {
  name: "Lucknow",
  country: "India",
  region: "Uttar Pradesh",
  lat: 26.8467,
  lng: 80.9462,
  source: "atlas",
};

export function RoutesScreen({ currency, initialCorridor, onOpenStudentHub, onAskAi }: RoutesScreenProps) {
  const { colors: C, isDark } = useTheme();
  const styles = useMemo(() => makeStyles(C), [C]);

  const [fromCity, setFromCity] = useState<RouteCity>(DEFAULT_FROM);
  const [toCity, setToCity] = useState<RouteCity>(DEFAULT_TO);
  const [fromInput, setFromInput] = useState(DEFAULT_FROM.name);
  const [toInput, setToInput] = useState(DEFAULT_TO.name);
  const [activeField, setActiveField] = useState<"from" | "to" | null>(null);
  const [suggestions, setSuggestions] = useState<RouteCity[]>([]);
  const [searchingSug, setSearchingSug] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [resolveNote, setResolveNote] = useState<string | null>(null);
  const [liveRoad, setLiveRoad] = useState<LiveRoadRoute | null>(null);
  const [priority, setPriority] = useState<RoutePriority>("balanced");
  const [fxOpen, setFxOpen] = useState(false);
  const [fxAmt, setFxAmt] = useState("10000");
  const [fxFrom, setFxFrom] = useState("INR");
  const [fxTo, setFxTo] = useState("JPY");
  const [swapTick, setSwapTick] = useState(0);
  const [fxSwapTick, setFxSwapTick] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fetch real OSRM highway route whenever selected cities change
  useEffect(() => {
    let alive = true;
    setLiveRoad(null);
    void fetchLiveRoadRoute(fromCity, toCity).then((r) => {
      if (alive && r) setLiveRoad(r);
    });
    return () => {
      alive = false;
    };
  }, [fromCity, toCity]);

  // Debounced universal autocomplete (Atlas + Open-Meteo + OSM Nominatim)
  useEffect(() => {
    if (!activeField) return;
    const q = activeField === "from" ? fromInput : toInput;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setSearchingSug(true);
    debounceRef.current = setTimeout(() => {
      void searchUniversalCities(q).then((hits) => {
        setSuggestions(hits);
        setSearchingSug(false);
      });
    }, 220);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [activeField, fromInput, toInput]);

  const fxResult = useMemo(() => {
    const n = Number(fxAmt) || 0;
    const usd = n / FX_QUICK[fxFrom];
    return usd * FX_QUICK[fxTo];
  }, [fxAmt, fxFrom, fxTo]);

  const result = useMemo(
    () => compareTransitCoords(fromCity, toCity, priority, liveRoad),
    [fromCity, toCity, priority, liveRoad]
  );

  const pickSuggestion = (city: RouteCity) => {
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    if (activeField === "from") {
      setFromCity(city);
      setFromInput(city.name);
    } else if (activeField === "to") {
      setToCity(city);
      setToInput(city.name);
    }
    setActiveField(null);
    setResolveNote(null);
  };

  const handleCompareAny = async () => {
    setActiveField(null);
    setResolveNote(null);
    setResolving(true);
    const [a, b] = await Promise.all([
      resolveUniversalCity(fromInput),
      resolveUniversalCity(toInput),
    ]);
    setResolving(false);
    if (!a || !b) {
      setResolveNote("Couldn't find one of those places. Check spelling or try adding country name.");
      return;
    }
    if (Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lng - b.lng) < 0.01) {
      setResolveNote("Origin and destination are the same place.");
      return;
    }
    setFromCity(a);
    setToCity(b);
    setFromInput(a.name);
    setToInput(b.name);
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const swap = () => {
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    setSwapTick((t) => t + 1);
    const prevFrom = fromCity;
    setFromCity(toCity);
    setToCity(prevFrom);
    setFromInput(toCity.name);
    setToInput(prevFrom.name);
    setActiveField(null);
  };

  const applyCorridor = async (aName: string, bName: string) => {
    setActiveField(null);
    setResolveNote(null);
    const exactA = findExactLocalCity(aName);
    const exactB = findExactLocalCity(bName);
    if (exactA && exactB) {
      setFromCity(exactA);
      setToCity(exactB);
      setFromInput(exactA.name);
      setToInput(exactB.name);
      return;
    }
    setFromInput(aName);
    setToInput(bName);
    setResolving(true);
    const [a, b] = await Promise.all([resolveUniversalCity(aName), resolveUniversalCity(bName)]);
    setResolving(false);
    if (a && b) {
      setFromCity(a);
      setToCity(b);
      setFromInput(a.name);
      setToInput(b.name);
    }
  };

  useEffect(() => {
    if (!initialCorridor) return;
    void applyCorridor(initialCorridor.from, initialCorridor.to);
  }, [initialCorridor?.nonce]);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <AmbientGlow color={C.emerald} opacity={0.14} size={320} style={{ top: -90, right: -100 }} />
      <AmbientGlow color={C.cyan} opacity={0.12} size={280} style={{ top: 180, left: -110 }} />
      <RevealView>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>UNIVERSAL ROUTE ENGINE · WORLDWIDE</Text>
            <Text style={styles.title}>Any two places</Text>
          </View>
          <Pressable
            onPress={() => {
              if (Platform.OS !== "web") void Haptics.selectionAsync();
              setFxOpen((v) => !v);
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityState={{ expanded: fxOpen }}
            accessibilityLabel="Toggle quick currency converter"
            style={[styles.fxToggle, fxOpen && { backgroundColor: C.amberSoft, borderColor: C.amber }]}
          >
            <Ionicons name="cash-outline" size={15} color={fxOpen ? C.amber : C.cyan} />
            <Text style={[styles.fxToggleTxt, fxOpen && { color: C.amber }]}>FX</Text>
          </Pressable>
        </View>
      </RevealView>

      {fxOpen ? (
        <RevealView>
          <GlassCard style={styles.fxCard} highlight="rgba(245,158,11,0.16)">
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TextInput
                value={fxAmt}
                onChangeText={setFxAmt}
                keyboardType="numeric"
                style={[styles.input, { flex: 1 }]}
                placeholder="Amount"
                placeholderTextColor={C.textMuted}
              />
              <Pressable
                onPress={() => {
                  setFxSwapTick((t) => t + 1);
                  setFxFrom(fxTo);
                  setFxTo(fxFrom);
                }}
                style={styles.swapBtn}
                accessibilityLabel="Swap currencies"
              >
                <SpinActionIcon name="swap-horizontal" trigger={fxSwapTick} size={18} color={C.cyan} degrees={180} />
              </Pressable>
              <View style={styles.fxOut}>
                <Text style={styles.fxOutLbl}>{fxTo}</Text>
                <Text style={styles.fxOutVal}>
                  {fxResult.toLocaleString("en-US", { maximumFractionDigits: fxResult >= 100 ? 0 : 2 })}
                </Text>
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {FX_CODES.map((c) => (
                <Pressable
                  key={`f-${c}`}
                  onPress={() => {
                    if (Platform.OS !== "web") void Haptics.selectionAsync();
                    setFxFrom(c);
                  }}
                  hitSlop={6}
                  style={[styles.corrPill, fxFrom === c && { backgroundColor: C.cyanSoft, borderColor: C.cyan }]}
                >
                  <Text style={[styles.corrText, fxFrom === c && { color: C.cyan }]}>{c} →</Text>
                </Pressable>
              ))}
            </ScrollView>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {FX_CODES.map((c) => (
                <Pressable
                  key={`t-${c}`}
                  onPress={() => {
                    if (Platform.OS !== "web") void Haptics.selectionAsync();
                    setFxTo(c);
                  }}
                  hitSlop={6}
                  style={[styles.corrPill, fxTo === c && { backgroundColor: C.amberSoft, borderColor: C.amber }]}
                >
                  <Text style={[styles.corrText, fxTo === c && { color: C.amber }]}>→ {c}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </GlassCard>
        </RevealView>
      ) : null}

      <RevealView delay={60}>
        <GlassCard style={styles.pickerCard}>
          <View style={styles.inputRow}>
            <View style={{ flex: 1, gap: 8 }}>
              <TextInput
                value={fromInput}
                onFocus={() => setActiveField("from")}
                onChangeText={(t) => {
                  setFromInput(t);
                  setActiveField("from");
                }}
                onSubmitEditing={() => void handleCompareAny()}
                returnKeyType="search"
                placeholder="Any origin city or town worldwide"
                placeholderTextColor={C.textMuted}
                style={styles.input}
              />
              <TextInput
                value={toInput}
                onFocus={() => setActiveField("to")}
                onChangeText={(t) => {
                  setToInput(t);
                  setActiveField("to");
                }}
                onSubmitEditing={() => void handleCompareAny()}
                returnKeyType="search"
                placeholder="Any destination city or town worldwide"
                placeholderTextColor={C.textMuted}
                style={styles.input}
              />
            </View>
            <Pressable
              onPress={swap}
              hitSlop={8}
              accessibilityRole="button"
              style={styles.swapBtn}
              accessibilityLabel="Swap origin and destination"
            >
              <SpinActionIcon name="swap-vertical" trigger={swapTick} size={20} color={C.cyan} degrees={180} />
            </Pressable>
          </View>

          {/* Live Universal Autocomplete Results */}
          {activeField ? (
            <View style={styles.sugBox}>
              <View style={styles.sugHead}>
                <Text style={styles.sugTitle}>
                  {activeField === "from" ? "ORIGIN MATCHES" : "DESTINATION MATCHES"}
                </Text>
                <Pressable onPress={() => setActiveField(null)} hitSlop={8}>
                  <Text style={styles.sugClose}>Close</Text>
                </Pressable>
              </View>
              {searchingSug ? (
                <View style={styles.sugLoading}>
                  <ActivityIndicator size="small" color={C.cyan} />
                  <Text style={styles.sugMeta}>Searching global places…</Text>
                </View>
              ) : suggestions.length === 0 ? (
                <Text style={styles.sugMeta}>Tap Compare to locate this place worldwide.</Text>
              ) : (
                suggestions.map((city, idx) => (
                  <Pressable
                    key={`${city.name}-${city.lat}-${idx}`}
                    onPress={() => pickSuggestion(city)}
                    style={[styles.sugRow, idx > 0 && { borderTopWidth: 1, borderTopColor: C.border }]}
                  >
                    <Ionicons
                      name={city.source === "global" ? "globe-outline" : "location-outline"}
                      size={15}
                      color={city.source === "global" ? C.emerald : C.cyan}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sugName} numberOfLines={1}>{city.name}</Text>
                      <Text style={styles.sugMeta} numberOfLines={1}>
                        {[city.region, city.country].filter(Boolean).join(", ")}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.sugTag,
                        { color: city.source === "global" ? C.emerald : C.cyan },
                      ]}
                    >
                      {city.source === "global" ? "WORLD" : "ATLAS"}
                    </Text>
                  </Pressable>
                ))
              )}
            </View>
          ) : null}

          <Pressable
            onPress={() => void handleCompareAny()}
            disabled={resolving}
            style={[styles.compareBtn, resolving && { opacity: 0.65 }]}
            accessibilityRole="button"
            accessibilityLabel="Compare route worldwide"
          >
            {resolving ? (
              <ActivityIndicator size="small" color={C.onAccent} />
            ) : (
              <Ionicons name="search" size={16} color={C.onAccent} />
            )}
            <Text style={styles.compareBtnText}>
              {resolving ? "Finding real route…" : "Compare Route Worldwide"}
            </Text>
          </Pressable>

          {resolveNote ? <Text style={styles.errNote}>{resolveNote}</Text> : null}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.corridorRow}>
            {POPULAR_CORRIDORS.map(([a, b]) => (
              <Pressable
                key={`${a}-${b}`}
                onPress={() => void applyCorridor(a, b)}
                style={[
                  styles.corrPill,
                  fromCity.name === a && toCity.name === b && { backgroundColor: C.cyanSoft, borderColor: C.cyan },
                ]}
              >
                <Text
                  style={[
                    styles.corrText,
                    fromCity.name === a && toCity.name === b && { color: C.cyan },
                  ]}
                >
                  {a} → {b}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </GlassCard>
      </RevealView>

      <RevealView delay={110}>
        <View style={styles.prioRow}>
          {PRIORITIES.map((p) => {
            const on = priority === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => {
                  if (Platform.OS !== "web") void Haptics.selectionAsync();
                  setPriority(p.id);
                }}
                style={[styles.prioPill, on && { backgroundColor: C.amber, borderColor: C.amber }]}
              >
                <Text style={[styles.prioText, on && { color: C.onAccent }]}>{p.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </RevealView>

      {result ? (
        <>
          <RevealView delay={150}>
            <GlowFrame colors={[C.emerald, C.cyan, C.amber]} radius={RADIUS.lg}>
              <View style={styles.winnerInner}>
                <TopoBackdrop opacity={0.22} />
                <View style={styles.winnerTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.winKicker}>
                      {result.from.name.toUpperCase()} → {result.to.name.toUpperCase()} · {result.isLiveRoad ? `${result.roadKm} KM ROAD` : `${result.airKm} KM AIR`}
                    </Text>
                    <Text style={styles.winTitle}>
                      Best pick: <Text style={{ color: C.emerald }}>{result.bestOverall.label}</Text>
                    </Text>
                    <View style={styles.badgeRow}>
                      <View style={[styles.srcBadge, result.isLiveRoad ? { backgroundColor: C.emeraldSoft, borderColor: `${C.emerald}55` } : { backgroundColor: C.cyanSoft, borderColor: C.borderStrong }]}>
                        <Text style={[styles.srcBadgeTxt, { color: result.isLiveRoad ? C.emerald : C.cyan }]}>
                          {result.isLiveRoad ? "OSRM Live Road" : "Global Great-Circle"}
                        </Text>
                      </View>
                      {result.isGlobalLookup ? (
                        <View style={[styles.srcBadge, { backgroundColor: C.amberSoft, borderColor: `${C.amber}55` }]}>
                          <Text style={[styles.srcBadgeTxt, { color: C.amber }]}>Live World Place</Text>
                        </View>
                      ) : null}
                      {onAskAi ? (
                        <Pressable
                          onPress={() =>
                            onAskAi(
                              `Compare fastest, cheapest, and most peaceful way to travel from ${fromCity.name} to ${toCity.name} (${result.roadKm} km) including train vs flight tips.`
                            )
                          }
                          style={[styles.srcBadge, { backgroundColor: C.emeraldSoft, borderColor: `${C.emerald}55` }]}
                        >
                          <Ionicons name="sparkles" size={11} color={C.emerald} />
                          <Text style={[styles.srcBadgeTxt, { color: C.emerald }]}>Ask AI</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                  <View style={styles.winBadge}>
                    <CountUpText target={result.bestOverall.matchScore} style={styles.winNum} />
                    <Text style={styles.winLbl}>MATCH</Text>
                  </View>
                </View>
                <AnimatedRouteArc priority={priority} height={54} />
              </View>
            </GlowFrame>
          </RevealView>

          <View style={{ gap: 12 }}>
            {result.options.map((opt, idx) => {
              const isUr = opt.id === "train_ur";
              const isBest = opt.available && opt.id === result.bestOverall.id;
              return (
                <RevealView key={opt.id} delay={190 + idx * 55}>
                  <GlassCard
                    highlight={isUr ? "transparent" : isBest ? `${C.emerald}28` : undefined}
                    style={[
                      styles.modeCard,
                      isUr && opt.available && {
                        borderColor: `${C.amber}77`,
                        backgroundColor: isDark ? "#20190E" : "#FFFBEB",
                      },
                      !isUr && isBest && { borderColor: `${C.emerald}77` },
                      !opt.available && { opacity: 0.62 },
                    ]}
                  >
                    <View style={styles.modeHead}>
                      <View style={styles.modeLeft}>
                        <View
                          style={[
                            styles.iconBox,
                            isUr && opt.available
                              ? { backgroundColor: isDark ? "#332510" : "#FDE68A" }
                              : isBest
                                ? { backgroundColor: C.emeraldSoft }
                                : null,
                          ]}
                        >
                          <Ionicons
                            name={MODE_ICON[opt.id]}
                            size={20}
                            color={
                              isUr && opt.available
                                ? C.amber
                                : isBest
                                  ? C.emerald
                                  : opt.available
                                    ? C.cyan
                                    : C.textMuted
                            }
                          />
                        </View>
                        <View style={styles.modeTitleWrap}>
                          <Text style={styles.modeTitle} numberOfLines={1}>
                            {isUr ? "Train · Unreserved" : opt.label}
                          </Text>
                          <View style={styles.modeSubRow}>
                            {isUr ? (
                              <View style={[styles.urChip, { backgroundColor: isDark ? "#3B2B11" : "#FDE68A" }]}>
                                <Text style={[styles.urChipTxt, { color: isDark ? "#FCD34D" : "#78350F" }]}>
                                  UR / GS · UTS
                                </Text>
                              </View>
                            ) : null}
                            <Text style={styles.modeClass} numberOfLines={1}>
                              {isUr ? "General coach" : opt.bestClass}
                            </Text>
                          </View>
                        </View>
                      </View>
                      {opt.available ? (
                        <View style={styles.modeRight}>
                          <Text style={styles.modePrice}>{money(opt.minUsd, currency)}–{money(opt.maxUsd, currency)}</Text>
                          <Text style={styles.modeTime}>{fmtHours(opt.doorToDoorHours)} door-to-door</Text>
                        </View>
                      ) : (
                        <View style={styles.naBadge}>
                          <Text style={styles.naText}>N/A</Text>
                        </View>
                      )}
                    </View>

                    {opt.available ? (
                      <>
                        {isUr ? (
                          <View
                            style={[
                              styles.urNoteBox,
                              {
                                backgroundColor: isDark ? "#2A2010" : "#FEF3C7",
                                borderColor: `${C.amber}55`,
                              },
                            ]}
                          >
                            <Ionicons name="alert-circle-outline" size={14} color={C.amber} style={{ marginTop: 1 }} />
                            <Text style={[styles.urNoteTxt, { color: isDark ? "#FDE68A" : "#78350F" }]}>
                              {`${opt.verdict}${result.roadKm > 250 ? " Tip: Compare 2S reserved seat for longer legs." : ""}`}
                            </Text>
                          </View>
                        ) : null}

                        <View style={styles.bars}>
                          <View style={styles.barItem}>
                            <View style={styles.barHead}>
                              <Text style={styles.barLbl}>Peace &amp; Comfort</Text>
                              <Text style={[styles.barVal, { color: C.emerald }]}>{opt.peaceScore}</Text>
                            </View>
                            <AnimatedMeter value={opt.peaceScore} color={C.emerald} delay={120 + idx * 55} />
                          </View>
                          <View style={styles.barItem}>
                            <View style={styles.barHead}>
                              <Text style={styles.barLbl}>Money Value</Text>
                              <Text style={[styles.barVal, { color: C.amber }]}>{opt.moneyScore}</Text>
                            </View>
                            <AnimatedMeter value={opt.moneyScore} color={C.amber} delay={180 + idx * 55} />
                          </View>
                        </View>

                        <View style={styles.modeFoot}>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
                            <Text style={styles.co2}>{opt.co2Kg} kg CO₂</Text>
                            {opt.id === result.bestPeace.id ? (
                              <View style={styles.ecoPill}>
                                <Text style={styles.ecoTxt}>PEACEFUL</Text>
                              </View>
                            ) : opt.id === result.bestMoney.id ? (
                              <View style={[styles.ecoPill, { backgroundColor: C.amberSoft, borderColor: `${C.amber}66` }]}>
                                <Text style={[styles.ecoTxt, { color: C.amber }]}>CHEAPEST</Text>
                              </View>
                            ) : opt.id === result.bestSpeed.id ? (
                              <View style={[styles.ecoPill, { backgroundColor: C.cyanSoft, borderColor: C.borderStrong }]}>
                                <Text style={[styles.ecoTxt, { color: C.cyan }]}>FASTEST</Text>
                              </View>
                            ) : null}
                          </View>
                          <Pressable
                            onPress={() => void Linking.openURL(opt.bookingUrl)}
                            style={[
                              styles.bookBtn,
                              isUr && { backgroundColor: C.amber, borderColor: C.amber },
                            ]}
                          >
                            <Text style={[styles.bookText, isUr && { color: "#061829" }]}>
                              {opt.bookingLabel} ↗
                            </Text>
                          </Pressable>
                        </View>

                        {isUr && onOpenStudentHub ? (
                          <Pressable
                            onPress={onOpenStudentHub}
                            style={[
                              styles.urNoteBox,
                              {
                                backgroundColor: isDark ? "#1C2430" : "#FFFFFF",
                                borderColor: `${C.amber}66`,
                                alignItems: "center",
                                justifyContent: "space-between",
                              },
                            ]}
                          >
                            <Text style={[styles.urNoteTxt, { color: isDark ? "#FDE68A" : "#92400E", fontWeight: "700" }]}>
                              Traveling with classmates? Open Student Hub &amp; Split →
                            </Text>
                          </Pressable>
                        ) : null}
                      </>
                    ) : (
                      <Text style={styles.unavailNote}>{opt.unavailableReason}</Text>
                    )}
                  </GlassCard>
                </RevealView>
              );
            })}
          </View>
        </>
      ) : (
        <View style={styles.emptyBox}>
          <Ionicons name="globe-outline" size={28} color={C.textMuted} />
          <Text style={styles.emptyText}>
            Enter any two distinct places on Earth (cities, towns, or airports) and tap Compare.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

const makeStyles = (C: ThemePalette) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: C.bg },
    content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 124, gap: 14 },
    kicker: { ...MONO, fontSize: 10, color: C.cyan, fontWeight: "700", letterSpacing: 1.4 },
    title: { fontSize: 28, fontWeight: "700", color: C.text, letterSpacing: -0.6 },
    fxToggle: {
      flexDirection: "row", alignItems: "center", gap: 5,
      paddingHorizontal: 13, paddingVertical: 8, borderRadius: RADIUS.pill,
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    fxToggleTxt: { ...MONO, fontSize: 12, fontWeight: "700", color: C.cyan },
    fxCard: { padding: 14, gap: 10 },
    fxOut: {
      flex: 1, height: 44, borderRadius: RADIUS.sm, paddingHorizontal: 12,
      backgroundColor: C.surface2, borderWidth: 1, borderColor: `${C.amber}55`,
      justifyContent: "center",
    },
    fxOutLbl: { ...MONO, fontSize: 9, color: C.amber, fontWeight: "700" },
    fxOutVal: { ...MONO, fontSize: 15, color: C.text, fontWeight: "700" },
    pickerCard: { padding: 14, gap: 10 },
    inputRow: { flexDirection: "row", alignItems: "center", gap: 10 },
    input: {
      backgroundColor: C.surface2, borderRadius: RADIUS.sm, paddingHorizontal: 14, height: 44,
      color: C.text, fontSize: 14, fontWeight: "600", borderWidth: 1, borderColor: C.border,
    },
    swapBtn: {
      width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center",
      backgroundColor: C.cyanSoft, borderWidth: 1, borderColor: C.borderStrong,
    },
    sugBox: {
      backgroundColor: C.surface2, borderRadius: RADIUS.r12, borderWidth: 1, borderColor: C.borderStrong,
      paddingHorizontal: 12, paddingVertical: 8, gap: 4,
    },
    sugHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
    sugTitle: { ...MONO, fontSize: 9, fontWeight: "700", color: C.textMuted, letterSpacing: 1 },
    sugClose: { fontSize: 11, fontWeight: "700", color: C.cyan },
    sugLoading: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8 },
    sugRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9 },
    sugName: { fontSize: 13, fontWeight: "700", color: C.text },
    sugMeta: { fontSize: 11, color: C.textMuted },
    sugTag: { ...MONO, fontSize: 9, fontWeight: "700" },
    compareBtn: {
      flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
      height: 44, borderRadius: RADIUS.r12, backgroundColor: C.cyan,
    },
    compareBtnText: { fontSize: 13, fontWeight: "700", color: C.onAccent },
    errNote: { fontSize: 12, color: C.coral, fontWeight: "600" },
    corridorRow: { gap: 8 },
    corrPill: {
      paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.pill,
      backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
    },
    corrText: { fontSize: 12, fontWeight: "700", color: C.textSub },
    prioRow: { flexDirection: "row", gap: 8 },
    prioPill: {
      flex: 1, paddingVertical: 9, borderRadius: RADIUS.pill, alignItems: "center",
      backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    },
    prioText: { fontSize: 12, fontWeight: "700", color: C.textSub },
    winnerInner: { padding: 16, gap: 8 },
    winnerTop: { flexDirection: "row", alignItems: "center", gap: 12 },
    winKicker: { ...MONO, fontSize: 10, color: C.textMuted, fontWeight: "700", letterSpacing: 1 },
    winTitle: { fontSize: 20, fontWeight: "700", color: C.text, marginTop: 3 },
    badgeRow: { flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 6 },
    srcBadge: {
      paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: RADIUS.pill, borderWidth: 1,
    },
    srcBadgeTxt: { ...MONO, fontSize: 9, fontWeight: "700" },
    winBadge: {
      width: 62, height: 62, borderRadius: 18, alignItems: "center", justifyContent: "center",
      backgroundColor: C.emeraldSoft, borderWidth: 1, borderColor: `${C.emerald}66`,
    },
    winNum: { ...MONO, fontSize: 22, fontWeight: "700", color: C.emerald },
    winLbl: { ...MONO, fontSize: 9, fontWeight: "700", color: C.emerald },
    modeCard: { padding: 16, gap: 12 },
    modeHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 },
    modeLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minWidth: 0 },
    modeTitleWrap: { flex: 1, minWidth: 0, gap: 2 },
    modeSubRow: { flexDirection: "row", alignItems: "center", gap: 5, flexWrap: "nowrap" },
    urChip: { paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 5, flexShrink: 0 },
    urChipTxt: { ...MONO, fontSize: 8.5, fontWeight: "700", letterSpacing: 0.4 },
    urNoteBox: {
      flexDirection: "row", alignItems: "flex-start", gap: 6,
      paddingHorizontal: 10, paddingVertical: 8, borderRadius: RADIUS.r12, borderWidth: 1,
    },
    urNoteTxt: { flex: 1, fontSize: 11.5, lineHeight: 16, fontWeight: "600" },
    iconBox: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: C.cyanSoft, flexShrink: 0 },
    modeTitle: { fontSize: 16, fontWeight: "700", color: C.text },
    modeClass: { fontSize: 11.5, color: C.textSub, flexShrink: 1 },
    modeRight: { alignItems: "flex-end", flexShrink: 0 },
    modePrice: { ...MONO, fontSize: 13, fontWeight: "700", color: C.amber },
    modeTime: { ...MONO, fontSize: 11, color: C.textSub, marginTop: 2 },
    naBadge: {
      paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.pill,
      backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
    },
    naText: { ...MONO, fontSize: 10, fontWeight: "700", color: C.textMuted },
    unavailNote: { fontSize: 12, color: C.textMuted, lineHeight: 17 },
    bars: { flexDirection: "row", gap: 14 },
    barItem: { flex: 1, gap: 5 },
    barHead: { flexDirection: "row", justifyContent: "space-between" },
    barLbl: { fontSize: 11, color: C.textSub },
    barVal: { ...MONO, fontSize: 11, fontWeight: "700" },
    modeFoot: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    co2: { ...MONO, fontSize: 11, color: C.textMuted },
    ecoPill: {
      paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: RADIUS.pill,
      backgroundColor: C.emeraldSoft, borderWidth: 1, borderColor: `${C.emerald}66`,
    },
    ecoTxt: { ...MONO, fontSize: 9, fontWeight: "700", color: C.emerald, letterSpacing: 0.6 },
    bookBtn: {
      paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.pill,
      backgroundColor: C.surface2, borderWidth: 1, borderColor: C.borderStrong,
    },
    bookText: { fontSize: 12, fontWeight: "700", color: C.cyan },
    emptyBox: {
      backgroundColor: C.surface, borderRadius: RADIUS.lg, padding: 28,
      alignItems: "center", gap: 10, borderWidth: 1, borderColor: C.border,
    },
    emptyText: { fontSize: 13, color: C.textSub, textAlign: "center", lineHeight: 19 },
  });
