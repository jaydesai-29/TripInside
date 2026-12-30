import React, { useEffect, useRef } from "react";
import {
  Animated,
  Dimensions,
  ImageBackground,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import DESTINATIONS_RAW from "../data/destinations.json";
import { getPhotoForDest } from "../data/photoMap";
import { fetchLiveWeather, type LiveWeather } from "../lib/liveWeather";
import { compareTransitCoords, findExactLocalCity } from "../lib/routeEngine";
import { fmtHours, FX, money } from "../lib/format";
import { MOTION, useReducedMotion } from "../theme/motion";
import { MONO, RADIUS } from "../theme/obsidian";
import { useTheme, type ThemePalette } from "../theme/ThemeContext";
import { BrandMark } from "../components/BrandMark";
import {
  AnimatedMeter,
  CountUpText,
  GlassCard,
  GlowFrame,
  RevealView,
  SheenBadge,
} from "../components/MotionPrimitives";
import { GeodesicArc, TopoBackdrop } from "../components/AtlasGraphics";
import { KineticGridBackdrop, ScrambleLabel, ShimmerButton } from "../components/MagicPrimitives";
import type { StoredUser } from "../lib/apiConfig";
import type { CurrencyCode, Destination, TabId, Trip } from "../types";

const DESTINATIONS = DESTINATIONS_RAW as Destination[];
const { width } = Dimensions.get("window");

interface HomeScreenProps {
  activeTrip: Trip;
  tripCount: number;
  currency: CurrencyCode;
  wishlistCount: number;
  planBActive: boolean;
  authUser?: StoredUser | null;
  pendingSync?: number;
  onToggleCurrency: () => void;
  onNavigate: (tab: TabId) => void;
  onOpenDestination: (dest: Destination) => void;
  onOpenTripSheet: () => void;
  onOpenTripSwitcher: () => void;
  onOpenPassport: () => void;
  onOpenCloud: () => void;
  onOpenStudentHub?: () => void;
  onOpenCorridor?: (from: string, to: string) => void;
  onQuickSearch: () => void;
  onRefreshLive: () => Promise<void>;
}

const FEATURED_IDS = ["santorini", "udaipur", "tokyo", "fiji", "interlaken", "taipei"];
const HERO_ROTATION = ["leh", "santorini", "udaipur", "tokyo", "fiji", "interlaken", "kyoto", "amsterdam"];

const CURIOSITY_CORRIDORS: Array<{ from: string; to: string; hook: string }> = [
  { from: "Tokyo", to: "Kyoto", hook: "Bullet train vs flight — wait, who wins?" },
  { from: "Mumbai", to: "Goa", hook: "Coastal rail vs night bus vs highway" },
  { from: "Jaipur", to: "Udaipur", hook: "Royal Rajasthan — train or scenic drive?" },
  { from: "Ahmedabad", to: "Lucknow", hook: "Overnight sleeper vs quick flight?" },
  { from: "Delhi", to: "Varanasi", hook: "Heritage rail showdown vs morning hop" },
  { from: "Paris", to: "Rome", hook: "Euro rail vs budget air — see the gap" },
  { from: "Bangkok", to: "Chiang Mai", hook: "Night sleeper train or 70m flight north?" },
  { from: "Rajkot", to: "Surat", hook: "Expressway or rail — fastest door-to-door?" },
  { from: "Mumbai", to: "Bengaluru", hook: "Sleeper train, bus, or air on a budget?" },
  { from: "Kolkata", to: "Jaipur", hook: "Cross-country classic — peace vs wallet" },
];

export function HomeScreen({
  activeTrip,
  tripCount,
  currency,
  wishlistCount,
  planBActive,
  authUser,
  pendingSync = 0,
  onToggleCurrency,
  onNavigate,
  onOpenDestination,
  onOpenTripSheet,
  onOpenTripSwitcher,
  onOpenPassport,
  onOpenCloud,
  onOpenStudentHub,
  onOpenCorridor,
  onQuickSearch,
  onRefreshLive,
}: HomeScreenProps) {
  const reduced = useReducedMotion();
  const { colors: C, isDark, toggleTheme } = useTheme();
  const styles = React.useMemo(() => makeStyles(C, isDark), [C, isDark]);
  const [refreshing, setRefreshing] = React.useState(false);
  const [openFaq, setOpenFaq] = React.useState<number | null>(null);
  const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86_400_000);
  const [heroIdx, setHeroIdx] = React.useState(dayOfYear % HERO_ROTATION.length);
  const [corridorIdx, setCorridorIdx] = React.useState(dayOfYear % CURIOSITY_CORRIDORS.length);
  const [corridorFlipped, setCorridorFlipped] = React.useState(false);
  const heroId = HERO_ROTATION[heroIdx];
  const heroDest = DESTINATIONS.find((d) => d.id === heroId) ?? DESTINATIONS[0];
  const heroPhoto = getPhotoForDest(heroDest.id, heroDest.image);

  const activeCorridor = CURIOSITY_CORRIDORS[corridorIdx];
  const corrFromName = corridorFlipped ? activeCorridor.to : activeCorridor.from;
  const corrToName = corridorFlipped ? activeCorridor.from : activeCorridor.to;
  const corridorResult = React.useMemo(() => {
    const a = findExactLocalCity(corrFromName);
    const b = findExactLocalCity(corrToName);
    if (!a || !b) return null;
    return compareTransitCoords(a, b, "balanced");
  }, [corrFromName, corrToName]);

  const shuffleCorridor = () => {
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    setCorridorFlipped(false);
    setCorridorIdx((prev) => {
      if (CURIOSITY_CORRIDORS.length <= 1) return prev;
      let next = prev;
      while (next === prev) {
        next = Math.floor(Math.random() * CURIOSITY_CORRIDORS.length);
      }
      return next;
    });
  };

  const flipCorridor = () => {
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    setCorridorFlipped((v) => !v);
  };

  const launchSelectedCorridor = () => {
    if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onOpenCorridor) {
      onOpenCorridor(corrFromName, corrToName);
    } else {
      onNavigate("routes");
    }
  };

  // Gently cycle hero spotlight every 8s (paused when OS Reduce Motion is enabled)
  useEffect(() => {
    if (reduced) return;
    const t = setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % HERO_ROTATION.length);
    }, 8000);
    return () => clearInterval(t);
  }, [reduced]);
  const featured = FEATURED_IDS.map((id) => DESTINATIONS.find((d) => d.id === id)).filter(Boolean) as Destination[];
  const estTotalUsd = activeTrip.activities.reduce((s, a) => s + a.costUsd, 0) * Math.max(1, activeTrip.travelers);
  const estTotalLocal = Math.round(estTotalUsd * FX[currency].rate);
  const budgetUsd = Math.max(1, activeTrip.budgetUsd || estTotalUsd || 100);
  const budgetPct = Math.min(100, Math.round((estTotalUsd / budgetUsd) * 100));
  const budgetColor = budgetPct >= 100 ? C.coral : budgetPct >= 80 ? C.amber : C.emerald;

  const daysUntil = (() => {
    const start = Date.parse(activeTrip.startDate);
    if (!Number.isFinite(start)) return null;
    const diff = Math.ceil((start - Date.now()) / 86_400_000);
    if (diff > 1) return `In ${diff}d`;
    if (diff === 1) return "Tomorrow";
    if (diff === 0) return "Starts today";
    return "In progress";
  })();
  const [heroWeather, setHeroWeather] = React.useState<LiveWeather | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchLiveWeather(heroDest.lat, heroDest.lng).then((w) => {
      if (alive && w) setHeroWeather(w);
    });
    return () => { alive = false; };
  }, [heroDest.lat, heroDest.lng]);

  // Subtle breathing Ken Burns motion on the OLED hero photograph (respects Reduce Motion)
  const heroScale = useRef(new Animated.Value(1)).current;
  const scrollY = useRef(new Animated.Value(0)).current;
  const [maxScroll, setMaxScroll] = React.useState(1);
  const viewHRef = useRef(0);
  const contentHRef = useRef(0);
  const updateMaxScroll = () => {
    const next = Math.max(1, Math.round(contentHRef.current - viewHRef.current));
    if (next !== maxScroll) setMaxScroll(next);
  };
  const progressScaleX = scrollY.interpolate({
    inputRange: [0, maxScroll],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });
  const heroParallaxY = scrollY.interpolate({
    inputRange: [0, 320],
    outputRange: [0, reduced ? 0 : 32],
    extrapolate: "clamp",
  });
  const heroTextY = scrollY.interpolate({
    inputRange: [0, 320],
    outputRange: [0, reduced ? 0 : -12],
    extrapolate: "clamp",
  });
  useEffect(() => {
    if (reduced) {
      heroScale.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(heroScale, { toValue: 1.07, duration: 7000, easing: MOTION.inOutSine, useNativeDriver: true }),
        Animated.timing(heroScale, { toValue: 1.0, duration: 7000, easing: MOTION.inOutSine, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [heroScale, reduced]);

  const handleRefresh = async () => {
    setRefreshing(true);
    const w = await fetchLiveWeather(heroDest.lat, heroDest.lng);
    if (w) setHeroWeather(w);
    await onRefreshLive();
    setRefreshing(false);
  };

  return (
    <View style={styles.root}>
      {/* Native-driver hairline scroll progress (Lenis-inspired, zero JS setState per frame) */}
      <View pointerEvents="none" style={styles.scrollProgressTrack}>
        <Animated.View
          style={[
            styles.scrollProgressBar,
            { transform: [{ scaleX: progressScaleX }] },
          ]}
        />
      </View>
      <Animated.ScrollView
        style={styles.root}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate={0.992}
        onLayout={(e) => {
          viewHRef.current = e.nativeEvent.layout.height;
          updateMaxScroll();
        }}
        onContentSizeChange={(_w, h) => {
          contentHRef.current = h;
          updateMaxScroll();
        }}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true }
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={C.cyan}
            colors={[C.cyan, C.amber]}
            progressBackgroundColor={C.surface}
          />
        }
      >
      {/* Subtle topo texture (no fuzzy hue blobs) */}
      <View style={styles.topBg} pointerEvents="none">
        <KineticGridBackdrop dotColor={C.gridDot} spacing={26} />
        <TopoBackdrop opacity={0.22} />
      </View>

      {/* Top Header — Spacious & mirrors Web Navbar Sign-In Indicator */}
      <RevealView delay={0} offsetY={12}>
        <View style={styles.topRow}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
            <BrandMark size={36} />
            <View>
              <ScrambleLabel text={isDark ? "Obsidian Compass" : "Daylight Porcelain"} style={styles.kicker} />
              <Text style={styles.brand}>
                Trip<Text style={{ color: C.cyan }}>Inside</Text>
              </Text>
            </View>
          </View>
          <View style={styles.topActions}>
            <Pressable
              onPress={onOpenCloud}
              style={({ pressed }) => [
                styles.authPill,
                authUser ? styles.authPillSignedIn : styles.authPillGuest,
                pressed && { opacity: 0.78 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={authUser ? `Signed in as ${authUser.name}` : "Sign in or create account"}
            >
              <Ionicons
                name={authUser ? "cloud-done" : "person-outline"}
                size={14}
                color={authUser ? C.emerald : C.cyan}
              />
              <Text
                style={[styles.authPillTxt, { color: authUser ? C.emerald : C.cyan }]}
                numberOfLines={1}
              >
                {authUser ? authUser.name.split(" ")[0] : "Sign In"}
              </Text>
              {authUser && pendingSync > 0 ? (
                <View style={styles.syncPendingDot} />
              ) : null}
            </Pressable>
            <Pressable
              onPress={toggleTheme}
              style={({ pressed }) => [styles.chipBtn, { borderColor: C.border }, pressed && { opacity: 0.72 }]}
              accessibilityLabel={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              <Ionicons name={isDark ? "sunny-outline" : "moon-outline"} size={15} color={isDark ? C.amber : C.cyan} />
            </Pressable>
            <Pressable
              onPress={() => onNavigate("ai")}
              style={({ pressed }) => [styles.aiBtn, pressed && { transform: [{ scale: 0.93 }] }]}
              accessibilityLabel="Open TripInside AI"
            >
              <Ionicons name="sparkles" size={14} color={C.onAccent} />
              <Text style={styles.aiBtnText}>AI</Text>
            </Pressable>
          </View>
        </View>
      </RevealView>

      {/* Quick Search Pill + Compact Utility Chips */}
      <RevealView delay={40} offsetY={8}>
        <View style={styles.searchRow}>
          <Pressable
            onPress={onQuickSearch}
            style={({ pressed }) => [styles.searchPill, { flex: 1 }, pressed && { opacity: 0.8 }]}
            accessibilityLabel="Search 110 destinations"
          >
            <Ionicons name="search" size={16} color={C.cyan} />
            <Text style={styles.searchPillTxt} numberOfLines={1}>Search 110 cities, vibes…</Text>
            <Text style={styles.searchBadge}>110</Text>
          </Pressable>
          <Pressable
            onPress={onOpenPassport}
            style={({ pressed }) => [styles.utilBtn, { borderColor: `${C.amber}66` }, pressed && { opacity: 0.72 }]}
            accessibilityLabel="Open virtual passport"
          >
            <Ionicons name="ribbon" size={15} color={C.amber} />
          </Pressable>
          <Pressable
            onPress={onToggleCurrency}
            style={({ pressed }) => [styles.utilBtn, pressed && { opacity: 0.72 }]}
            accessibilityLabel="Switch display currency"
          >
            <Text style={styles.chipText}>{currency}</Text>
          </Pressable>
        </View>
      </RevealView>

      {/* Edge-to-Edge Full-Bleed Animated Hero */}
      <RevealView delay={70}>
        <Pressable
          onPress={() => onOpenDestination(heroDest)}
          accessibilityRole="button"
          accessibilityLabel={`Explore ${heroDest.name}: ${heroDest.tagline}`}
          style={({ pressed }) => [styles.heroCard, pressed && { transform: [{ scale: 0.985 }] }]}
        >
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { transform: [{ translateY: heroParallaxY }, { scale: heroScale }] },
            ]}
          >
            <ImageBackground source={heroPhoto ?? undefined} style={{ flex: 1 }} />
          </Animated.View>
          <LinearGradient
            colors={["rgba(9,12,16,0.16)", "rgba(9,12,16,0.38)", "rgba(9,12,16,0.95)"]}
            style={styles.heroScrim}
          >
            <SheenBadge label="110 real places · Offline ready" color={C.text} bg="rgba(9,12,16,0.68)" />
            <Animated.View style={{ transform: [{ translateY: heroTextY }] }}>
              <Text style={styles.heroTitle}>{heroDest.name}</Text>
              <Text style={styles.heroSub} numberOfLines={2}>
                {heroDest.tagline}
              </Text>
              <View style={styles.heroMetaRow}>
                <View style={styles.heroTag}>
                  <Ionicons name="star" size={13} color={C.amber} />
                  <Text style={styles.heroTagText}>{heroDest.rating}</Text>
                </View>
                <View style={styles.heroTag}>
                  <Text style={styles.heroTagText}>
                    {heroWeather ? `${heroWeather.tempC}°C · ${heroWeather.label}` : heroDest.bestSeason}
                  </Text>
                </View>
                <View style={[styles.heroTag, { backgroundColor: C.amberSoft, borderColor: "rgba(245,158,11,0.4)" }]}>
                  <Text style={[styles.heroTagText, { color: C.amber }]}>
                    {money(heroDest.avgDailyUsd, currency)}/day
                  </Text>
                </View>
              </View>
              <View style={styles.heroDots}>
                {HERO_ROTATION.slice(0, 5).map((id, i) => {
                  const active = (heroIdx % 5) === i;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => setHeroIdx(i)}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={`Show spotlight destination ${i + 1}`}
                      style={[
                        styles.heroDot,
                        active && { width: 22, backgroundColor: C.cyan },
                      ]}
                    />
                  );
                })}
              </View>
            </Animated.View>
          </LinearGradient>
        </Pressable>
      </RevealView>

      {/* BorderGlow Active Trip Card with Animated Geodesic Arc */}
      <RevealView delay={140}>
        <GlowFrame
          colors={planBActive ? ["#10B981", "#0B6E99", "#38BDF8"] : ["#38BDF8", "#0B6E99", "#F59E0B"]}
          radius={RADIUS.lg}
        >
          <Pressable
            onPress={onOpenTripSheet}
            style={({ pressed }) => [styles.tripInner, pressed && { opacity: 0.88 }]}
            accessibilityLabel="Open itinerary editor and bill splitter"
          >
            <View style={styles.tripHead}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.cardKicker}>
                  Active itinerary{daysUntil ? ` · ${daysUntil}` : ""}
                </Text>
                <Text style={styles.tripTitle} numberOfLines={1}>{activeTrip.title}</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Pressable
                  onPress={onOpenTripSwitcher}
                  style={styles.switchBtn}
                  hitSlop={8}
                  accessibilityLabel="Switch or create trip"
                >
                  <Ionicons name="layers-outline" size={13} color={C.cyan} />
                  <Text style={styles.switchText}>{tripCount}</Text>
                </Pressable>
                <SheenBadge
                  label={planBActive ? "PLAN B" : "PLAN A"}
                  color={planBActive ? C.emerald : C.cyan}
                  bg={planBActive ? C.emeraldSoft : C.cyanSoft}
                />
              </View>
            </View>

            <View>
              <View style={styles.routeLabelRow}>
                <Text style={styles.routeCity}>{activeTrip.cities[0]?.name ?? "Jaipur"}</Text>
                <Text style={styles.routeCity}>{activeTrip.cities[activeTrip.cities.length - 1]?.name ?? "Udaipur"}</Text>
              </View>
              <GeodesicArc height={42} />
            </View>

            {/* Flighty-inspired perforated ticket divider */}
            <View style={styles.perfRow}>
              <View style={styles.perfNotchL} />
              <View style={styles.perfLine} />
              <View style={styles.perfNotchR} />
            </View>

            <View style={styles.tripStats}>
              <View style={styles.statBox}>
                <CountUpText target={estTotalLocal} prefix={FX[currency].symbol} style={styles.statVal} />
                <Text style={styles.statLbl}>Est. Total</Text>
              </View>
              <View style={styles.statBox}>
                <CountUpText target={activeTrip.activities.length} style={[styles.statVal, { color: C.emerald }]} />
                <Text style={styles.statLbl}>Stops · Split</Text>
              </View>
              <View style={styles.statBox}>
                <CountUpText target={wishlistCount} style={[styles.statVal, { color: C.cyan }]} />
                <Text style={styles.statLbl}>Saved Places</Text>
              </View>
            </View>

            <View style={{ gap: 5 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ fontSize: 11, color: C.textSub, fontWeight: "600" }}>
                  Budget Health · {money(activeTrip.budgetUsd, currency)} target
                </Text>
                <Text style={{ ...MONO, fontSize: 12, color: budgetColor, fontWeight: "700" }}>
                  {budgetPct}%
                </Text>
              </View>
              <AnimatedMeter value={budgetPct} color={budgetColor} delay={160} />
            </View>
          </Pressable>
        </GlowFrame>
      </RevealView>

      {/* 2x2 Tactile Glass Action Bento */}
      <RevealView delay={210}>
        <Text style={styles.sectionTitle}>Inside Tools</Text>
        <View style={styles.bentoGrid}>
          {[
            { tab: "routes" as TabId, title: "Route Intel", sub: "Air · Rail · Bus peace", icon: "git-compare" as const, tint: C.cyan },
            { tab: "planb" as TabId, title: "Plan B Swap", sub: "Rain / +4h rescue", icon: "shuffle" as const, tint: C.amber },
            { tab: "safety" as TabId, title: "Pocket SOS", sub: "112 · Scams · Visas", icon: "shield-checkmark" as const, tint: C.coral },
            { tab: "ai" as TabId, title: "Ask AI", sub: "110-place copilot", icon: "sparkles" as const, tint: C.emerald },
          ].map((item) => (
            <GlassCard
              key={item.tab}
              onPress={() => onNavigate(item.tab)}
              accessibilityLabel={`Open ${item.title}: ${item.sub}`}
              highlight={`${item.tint}2E`}
              style={styles.bentoTile}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                <View style={[styles.bentoIcon, { backgroundColor: `${item.tint}22` }]}>
                  <Ionicons name={item.icon} size={20} color={item.tint} />
                </View>
                <Ionicons name="arrow-up-outline" size={14} color={C.textMuted} style={{ transform: [{ rotate: "45deg" }] }} />
              </View>
              <Text style={styles.bentoTitle}>{item.title}</Text>
              <Text style={styles.bentoSub}>{item.sub}</Text>
            </GlassCard>
          ))}
        </View>
        {onOpenStudentHub ? (
          <GlassCard
            onPress={onOpenStudentHub}
            accessibilityLabel="Open Student and College Journey Hub with Unreserved Rail"
            highlight="rgba(245,158,11,0.22)"
            style={{ marginTop: 12, padding: 14, flexDirection: "row", alignItems: "center", gap: 12 }}
          >
            <View style={{ width: 42, height: 42, borderRadius: RADIUS.r8, alignItems: "center", justifyContent: "center", backgroundColor: C.amberSoft }}>
              <Ionicons name="school" size={20} color={C.amber} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.bentoTitle}>Student &amp; College Hub</Text>
              <Text style={styles.bentoSub}>Batch split · IVs · UR / UTS trains</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={C.amber} />
          </GlassCard>
        ) : null}
      </RevealView>

      {/* Hairline Proof & Trust Strip inspired by 21st.dev (Wise / Pinecone / Stripe) */}
      <RevealView delay={240}>
        <GlassCard style={styles.proofStrip} highlight="rgba(56,189,248,0.14)">
          <View style={styles.proofCell}>
            <CountUpText target={110} style={styles.proofNum} />
            <Text style={styles.proofLbl}>Places offline</Text>
          </View>
          <View style={styles.proofDiv} />
          <View style={styles.proofCell}>
            <Text style={[styles.proofNum, { color: C.emerald }]}>0%</Text>
            <Text style={styles.proofLbl}>Hidden markup</Text>
          </View>
          <View style={styles.proofDiv} />
          <View style={styles.proofCell}>
            <CountUpText target={19} style={[styles.proofNum, { color: C.amber }]} />
            <Text style={styles.proofLbl}>SOS guides</Text>
          </View>
        </GlassCard>
      </RevealView>

      {/* Horizontal Story Carousel */}
      <RevealView delay={280}>
        <View style={styles.secRow}>
          <Text style={styles.sectionTitle}>Curated Right Now</Text>
          <Pressable
            onPress={() => onNavigate("explore")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="See all 110 destinations"
          >
            <Text style={styles.seeAll}>See all 110 →</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carousel}>
          {featured.map((dest) => {
            const src = getPhotoForDest(dest.id, dest.image);
            return (
              <Pressable
                key={dest.id}
                onPress={() => onOpenDestination(dest)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${dest.name}, ${dest.country}, ${money(dest.avgDailyUsd, currency)} per day`}
                style={({ pressed }) => [styles.storyCard, pressed && { transform: [{ scale: 0.96 }] }]}
              >
                <ImageBackground source={src ?? undefined} style={{ flex: 1 }} imageStyle={{ borderRadius: RADIUS.lg }}>
                  <LinearGradient colors={["transparent", "rgba(9,12,16,0.94)"]} style={styles.storyScrim}>
                    <Text style={styles.storyCountry}>{dest.country}</Text>
                    <Text style={styles.storyName}>{dest.name}</Text>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
                      <Text style={styles.storyPrice}>{money(dest.avgDailyUsd, currency)}/d · {dest.rating}</Text>
                      <Ionicons name="star" size={11} color={C.amber} />
                    </View>
                  </LinearGradient>
                </ImageBackground>
              </Pressable>
            );
          })}
        </ScrollView>
      </RevealView>

      {/* Interactive Corridor Curiosity Explorer (User Picks, Swaps & Shuffles) */}
      <RevealView delay={340}>
        <GlassCard highlight="rgba(16,185,129,0.28)" style={styles.corridorCard}>
          <TopoBackdrop opacity={0.32} />
          <View style={styles.corridorHeadRow}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flex: 1 }}>
              <Ionicons name="sparkles" size={12} color={C.emerald} />
              <Text style={styles.cardKicker}>Pick a corridor · Who wins?</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Pressable
                onPress={flipCorridor}
                accessibilityRole="button"
                accessibilityLabel="Swap corridor origin and destination"
                hitSlop={6}
                style={styles.corrIconBtn}
              >
                <Ionicons name="swap-horizontal" size={14} color={C.cyan} />
              </Pressable>
              <Pressable
                onPress={shuffleCorridor}
                accessibilityRole="button"
                accessibilityLabel="Surprise me with a random corridor"
                hitSlop={6}
                style={styles.shufflePill}
              >
                <Ionicons name="shuffle" size={13} color={C.emerald} />
                <Text style={styles.shuffleTxt}>Surprise me</Text>
              </Pressable>
            </View>
          </View>

          <Pressable
            onPress={launchSelectedCorridor}
            accessibilityRole="button"
            accessibilityLabel={`Compare ${corrFromName} to ${corrToName} route`}
            style={({ pressed }) => [styles.corridorInner, pressed && { opacity: 0.85 }]}
          >
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.corridorTitle}>{`${corrFromName} → ${corrToName}`}</Text>
              <Text style={styles.corridorHook}>{activeCorridor.hook}</Text>
              {corridorResult ? (
                <Text style={styles.corridorSub}>
                  {`${corridorResult.bestPeace.label} wins Peace · ~${fmtHours(corridorResult.bestPeace.doorToDoorHours)} · ${corridorResult.roadKm.toLocaleString()} km`}
                </Text>
              ) : (
                <Text style={styles.corridorSub}>Tap to compare Flight, Train, Bus &amp; Drive</Text>
              )}
            </View>
            <View style={styles.corridorScore}>
              <CountUpText
                key={`${corrFromName}-${corrToName}`}
                target={corridorResult?.bestPeace.peaceScore ?? 85}
                style={styles.corridorNum}
              />
              <Text style={styles.corridorLbl}>Peace</Text>
            </View>
          </Pressable>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.corrChipRow}
          >
            {CURIOSITY_CORRIDORS.map((item, idx) => {
              const active = idx === corridorIdx;
              return (
                <Pressable
                  key={`${item.from}-${item.to}`}
                  onPress={() => {
                    if (Platform.OS !== "web") void Haptics.selectionAsync();
                    setCorridorFlipped(false);
                    setCorridorIdx(idx);
                  }}
                  style={[
                    styles.corrPickChip,
                    active && { backgroundColor: C.emeraldSoft, borderColor: `${C.emerald}77` },
                  ]}
                >
                  <Text style={[styles.corrPickTxt, active && { color: C.emerald }]}>
                    {`${item.from} → ${item.to}`}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.corridorFoot}>
            <Text style={styles.corridorHint}>No fixed routes — pick yours or search globally.</Text>
            <Pressable
              onPress={() => onNavigate("routes")}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Search any two cities worldwide"
            >
              <Text style={styles.corridorAnyCta}>Any 2 cities →</Text>
            </Pressable>
          </View>
        </GlassCard>
      </RevealView>

      {/* Compact Objection-Handling FAQ (landing-page-design A2) */}
      <RevealView delay={375}>
        <GlassCard style={styles.faqCard} highlight="rgba(56,189,248,0.12)">
          <Text style={styles.sectionTitle}>Common questions</Text>
          {[
            { q: "Does it work offline?", a: "All 110 places, photos, 19 SOS guides, your trips, and vault stay available without signal." },
            { q: "Is there any booking markup?", a: "Zero markup. Bookings open directly on official partner portals at verified rates." },
            { q: "Can I undo Plan B swaps?", a: "Yes. Every disruption swap stores a snapshot so Plan A restores in one tap." },
          ].map((item, idx) => {
            const expanded = openFaq === idx;
            return (
              <View key={item.q}>
                {idx > 0 ? <View style={styles.faqHairline} /> : null}
                <Pressable
                  onPress={() => setOpenFaq(expanded ? null : idx)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  style={styles.faqRow}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                    <Text style={styles.faqQ}>{item.q}</Text>
                    <Ionicons name={expanded ? "remove" : "add"} size={16} color={C.cyan} />
                  </View>
                  {expanded ? <Text style={styles.faqA}>{item.a}</Text> : null}
                </Pressable>
              </View>
            );
          })}
        </GlassCard>
      </RevealView>

      {/* Magic UI ShimmerButton Primary Quick-Action */}
      <RevealView delay={390}>
        <ShimmerButton
          label="Ask TripInside AI Copilot"
          icon={<Ionicons name="sparkles" size={16} color="#061829" />}
          onPress={() => onNavigate("ai")}
          accessibilityLabel="Launch TripInside AI Copilot"
        />
      </RevealView>
      </Animated.ScrollView>
    </View>
  );
}

const makeStyles = (C: ThemePalette, isDark: boolean) =>
  StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  scrollProgressTrack: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    zIndex: 40,
    backgroundColor: "transparent",
  },
  scrollProgressBar: {
    flex: 1,
    backgroundColor: C.cyan,
    transformOrigin: "left",
  },
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 124, gap: 16 },
  topBg: { position: "absolute", top: 0, left: 0, right: 0, height: 220 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 2, gap: 6 },
  kicker: { ...MONO, fontSize: 10, color: C.cyan, letterSpacing: 0.3, fontWeight: "600" },
  brand: { fontSize: 22, lineHeight: 28, fontWeight: "700", color: C.text, letterSpacing: -0.6, marginTop: 1 },
  topActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  authPill: {
    flexDirection: "row", alignItems: "center", gap: 5, minHeight: 38, maxWidth: 108,
    paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADIUS.full, borderWidth: 1,
  },
  authPillGuest: {
    backgroundColor: C.cyanSoft, borderColor: C.borderStrong,
  },
  authPillSignedIn: {
    backgroundColor: C.emeraldSoft, borderColor: `${C.emerald}66`,
  },
  authPillTxt: { fontSize: 12, fontWeight: "700" },
  syncPendingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.amber },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  utilBtn: {
    minWidth: 44, height: 48, alignItems: "center", justifyContent: "center",
    paddingHorizontal: 10, borderRadius: RADIUS.full,
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
  },
  chipBtn: {
    minWidth: 38, minHeight: 38, alignItems: "center", justifyContent: "center",
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.full,
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
  },
  chipText: { ...MONO, fontSize: 11, fontWeight: "700", color: C.text },
  aiBtn: {
    flexDirection: "row", alignItems: "center", gap: 4, minHeight: 38,
    paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADIUS.full,
    backgroundColor: C.cyan,
  },
  aiBtnText: { fontSize: 12, fontWeight: "700", color: C.onAccent },
  searchPill: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: C.surface, borderRadius: RADIUS.full,
    paddingHorizontal: 16, height: 48, borderWidth: 1, borderColor: C.border,
  },
  searchPillTxt: { flex: 1, fontSize: 14, color: C.textSub, fontWeight: "500" },
  searchBadge: {
    ...MONO, fontSize: 12, fontWeight: "700", color: C.cyan,
    backgroundColor: C.cyanSoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.full,
  },
  heroCard: { height: 326, borderRadius: RADIUS.r24, overflow: "hidden", borderWidth: 1, borderColor: C.border },
  heroScrim: { flex: 1, padding: 16, justifyContent: "space-between" },
  heroTitle: { fontSize: 36, lineHeight: 40, fontWeight: "700", color: C.white, letterSpacing: -0.9 },
  heroSub: { fontSize: 14, color: "#E2E8F0", lineHeight: 20, marginTop: 4 },
  heroMetaRow: { flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" },
  heroTag: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 12, paddingVertical: 4, borderRadius: RADIUS.full,
    backgroundColor: "rgba(255,255,255,0.14)", borderWidth: 1, borderColor: "rgba(255,255,255,0.22)",
  },
  heroTagText: { ...MONO, fontSize: 12, fontWeight: "700", color: C.white },
  heroDots: { flexDirection: "row", gap: 8, marginTop: 12, alignItems: "center" },
  heroDot: { width: 8, height: 4, borderRadius: RADIUS.full, backgroundColor: "rgba(255,255,255,0.34)" },
  perfRow: { flexDirection: "row", alignItems: "center", marginHorizontal: -16 },
  perfNotchL: { width: 10, height: 20, borderTopRightRadius: 10, borderBottomRightRadius: 10, backgroundColor: C.bg },
  perfLine: { flex: 1, height: 1, borderStyle: "dashed", borderWidth: 1, borderColor: C.border },
  perfNotchR: { width: 10, height: 20, borderTopLeftRadius: 10, borderBottomLeftRadius: 10, backgroundColor: C.bg },
  tripInner: { padding: 16, gap: 16 },
  tripHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  cardKicker: { ...MONO, fontSize: 11, color: C.textMuted, fontWeight: "600", letterSpacing: 0.2 },
  tripTitle: { fontSize: 20, lineHeight: 28, fontWeight: "700", color: C.text, marginTop: 2 },
  switchBtn: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: RADIUS.full,
    backgroundColor: C.surface2, borderWidth: 1, borderColor: C.borderStrong,
  },
  switchText: { ...MONO, fontSize: 12, fontWeight: "700", color: C.cyan },
  routeLabelRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: -4 },
  routeCity: { fontSize: 14, fontWeight: "700", color: C.text },
  tripStats: { flexDirection: "row", gap: 8 },
  statBox: {
    flex: 1, backgroundColor: C.surface2, borderRadius: RADIUS.r8, paddingVertical: 12, paddingHorizontal: 12,
    borderWidth: 1, borderColor: C.border,
  },
  statVal: { ...MONO, fontSize: 16, fontWeight: "700", color: C.text },
  statLbl: { fontSize: 12, color: C.textSub, marginTop: 2 },
  sectionTitle: { fontSize: 18, lineHeight: 28, fontWeight: "700", color: C.text, letterSpacing: -0.3, marginBottom: 12 },
  secRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  seeAll: { fontSize: 14, fontWeight: "700", color: C.cyan, marginBottom: 12 },
  bentoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  bentoTile: { width: (width - 44) / 2, padding: 16, gap: 4 },
  bentoIcon: { width: 40, height: 40, borderRadius: RADIUS.r8, alignItems: "center", justifyContent: "center", marginBottom: 4 },
  bentoTitle: { fontSize: 16, fontWeight: "700", color: C.text },
  bentoSub: { fontSize: 12, color: C.textSub },
  faqCard: { padding: 16, gap: 4 },
  faqRow: { paddingVertical: 12, gap: 8 },
  faqHairline: { height: 1, width: "100%", backgroundColor: C.border },
  faqQ: { fontSize: 14, fontWeight: "700", color: C.text, flex: 1 },
  faqA: { fontSize: 12, color: C.textSub, lineHeight: 18 },
  proofStrip: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
    paddingHorizontal: 8,
  },
  proofCell: { flex: 1, alignItems: "center", gap: 2 },
  proofDiv: { width: 1, height: 28, backgroundColor: C.border },
  proofNum: { ...MONO, fontSize: 20, fontWeight: "700", color: C.cyan },
  proofLbl: { ...MONO, fontSize: 11, fontWeight: "600", color: C.textMuted, letterSpacing: 0.1 },
  carousel: { gap: 12, paddingRight: 16 },
  storyCard: { width: 176, height: 226, borderRadius: RADIUS.r24, overflow: "hidden", borderWidth: 1, borderColor: C.border },
  storyScrim: { flex: 1, justifyContent: "flex-end", padding: 16 },
  storyCountry: { ...MONO, fontSize: 11, color: isDark ? "#38BDF8" : "#7DD3FC", fontWeight: "600", letterSpacing: 0.2 },
  storyName: { fontSize: 20, fontWeight: "700", color: C.white, marginTop: 2 },
  storyPrice: { ...MONO, fontSize: 12, color: "#CBD5E1", marginTop: 4 },
  corridorCard: { borderColor: `${C.emerald}55`, paddingVertical: 14, gap: 10 },
  corridorHeadRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    gap: 8, paddingHorizontal: 16,
  },
  corrIconBtn: {
    width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center",
    backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
  },
  shufflePill: {
    flexDirection: "row", alignItems: "center", gap: 4,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.full,
    backgroundColor: C.emeraldSoft, borderWidth: 1, borderColor: `${C.emerald}55`,
  },
  shuffleTxt: { fontSize: 11, fontWeight: "700", color: C.emerald },
  corridorInner: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16 },
  corridorTitle: { fontSize: 19, fontWeight: "700", color: C.text, letterSpacing: -0.3 },
  corridorHook: { fontSize: 12, color: C.textSub, lineHeight: 16 },
  corridorSub: { fontSize: 11.5, color: C.emerald, fontWeight: "700", marginTop: 2 },
  corridorScore: {
    width: 64, height: 64, borderRadius: RADIUS.r12, alignItems: "center", justifyContent: "center",
    backgroundColor: C.emeraldSoft, borderWidth: 1, borderColor: `${C.emerald}66`,
  },
  corridorNum: { ...MONO, fontSize: 24, fontWeight: "700", color: C.emerald },
  corridorLbl: { ...MONO, fontSize: 11, fontWeight: "600", color: C.emerald },
  corrChipRow: { gap: 7, paddingHorizontal: 16 },
  corrPickChip: {
    paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADIUS.full,
    backgroundColor: C.surface2, borderWidth: 1, borderColor: C.border,
  },
  corrPickTxt: { fontSize: 11, fontWeight: "700", color: C.textSub },
  corridorFoot: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8,
    paddingHorizontal: 16, paddingTop: 2,
  },
  corridorHint: { fontSize: 11, color: C.textMuted, flex: 1 },
  corridorAnyCta: { fontSize: 11.5, fontWeight: "700", color: C.cyan },
});
