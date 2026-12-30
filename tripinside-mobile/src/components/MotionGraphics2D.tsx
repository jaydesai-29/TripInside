import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Circle, Ellipse, Line, Path, Rect } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import { MOTION, useReducedMotion } from "../theme/motion";
import { useTheme } from "../theme/ThemeContext";
import type { PlanBScenario } from "../lib/planBEngine";
import type { RoutePriority } from "../lib/routeEngine";

/**
 * 2D rotating wireframe globe orb with an orbiting waypoint dot (Explore / Home accent).
 * Pure native-driver transform + lightweight SVG — zero WebGL overhead.
 */
export function SpinningCompassOrb({ size = 44 }: { size?: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced) {
      spin.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 9500,
        easing: (t) => t,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [reduced, spin]);

  const rotate = spin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Circle cx="24" cy="24" r="18" fill="none" stroke={colors.cyan} strokeWidth="1.4" opacity={0.45} />
        <Ellipse cx="24" cy="24" rx="18" ry="7.5" fill="none" stroke={colors.cyan} strokeWidth="1" opacity={0.4} />
        <Ellipse cx="24" cy="24" rx="8" ry="18" fill="none" stroke={colors.cyan} strokeWidth="1" opacity={0.35} />
        <Circle cx="24" cy="24" r="2.6" fill={colors.cyan} />
      </Svg>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { alignItems: "center", transform: [{ rotate }] },
        ]}
      >
        <View
          style={{
            marginTop: 2,
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: colors.amber,
            borderWidth: 1.5,
            borderColor: colors.bg,
          }}
        />
      </Animated.View>
    </View>
  );
}

/**
 * 2D animated route corridor arc whose speed & curve react dynamically to priority.
 */
export function AnimatedRouteArc({
  priority = "balanced",
  height = 54,
}: {
  priority?: RoutePriority;
  height?: number;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(reduced ? 0.5 : 0)).current;

  const duration = priority === "speed" ? 1500 : priority === "peace" ? 3600 : priority === "cost" ? 2900 : 2300;
  const arcColor =
    priority === "speed"
      ? colors.cyan
      : priority === "peace"
        ? colors.emerald
        : priority === "cost"
          ? colors.amber
          : colors.cyan;

  useEffect(() => {
    if (reduced) {
      progress.setValue(0.5);
      return;
    }
    progress.setValue(0);
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration,
        easing: MOTION.inOutSine,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [duration, priority, progress, reduced]);

  const peakY = priority === "speed" ? -28 : priority === "peace" ? -14 : -22;
  const tx = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 276] });
  const ty = progress.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, peakY * 0.78, peakY, peakY * 0.78, 0],
  });

  const pathD =
    priority === "speed"
      ? "M 16 44 Q 160 -2 304 44"
      : priority === "peace"
        ? "M 16 44 Q 160 22 304 44"
        : "M 16 44 Q 160 8 304 44";

  return (
    <View style={{ width: "100%", height, justifyContent: "center" }}>
      <Svg width="100%" height={height} viewBox="0 0 320 54" preserveAspectRatio="none">
        <Path
          d={pathD}
          fill="none"
          stroke={arcColor}
          strokeWidth="2.5"
          strokeDasharray={priority === "peace" ? "none" : "6 5"}
          strokeLinecap="round"
          opacity={0.75}
        />
        <Circle cx="16" cy="44" r="4.5" fill={colors.cyan} />
        <Circle cx="304" cy="44" r="4.5" fill={colors.emerald} />
      </Svg>
      <Animated.View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 12,
          bottom: 4,
          width: 12,
          height: 12,
          borderRadius: 6,
          backgroundColor: arcColor,
          borderWidth: 2,
          borderColor: colors.surface,
          transform: [{ translateX: tx }, { translateY: ty }],
        }}
      />
    </View>
  );
}

/**
 * 2D animated scene graphic responding to the selected Plan B disruption scenario.
 */
export function ScenarioMotionCanvas({
  scenario,
  onDark = false,
}: {
  scenario: PlanBScenario;
  onDark?: boolean;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const loopVal = useRef(new Animated.Value(0)).current;

  const pCyan = onDark ? "#7DD3FC" : colors.cyan;
  const pCyanSoft = onDark ? "rgba(125,211,252,0.18)" : colors.cyanSoft;
  const pAmber = onDark ? "#FBBF24" : colors.amber;
  const pAmberSoft = onDark ? "rgba(251,191,36,0.18)" : colors.amberSoft;
  const pEmerald = onDark ? "#34D399" : colors.emerald;
  const pEmeraldSoft = onDark ? "rgba(52,211,153,0.18)" : colors.emeraldSoft;
  const pViolet = onDark ? "#C4B5FD" : "#7C3AED";
  const pVioletSoft = onDark ? "rgba(196,181,253,0.18)" : "rgba(124,58,237,0.12)";

  useEffect(() => {
    if (reduced) {
      loopVal.setValue(0.5);
      return;
    }
    loopVal.setValue(0);
    const loop = Animated.loop(
      Animated.timing(loopVal, {
        toValue: 1,
        duration: scenario === "weather" ? 1300 : scenario === "delay" ? 3200 : 2200,
        easing: (t) => t,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [loopVal, reduced, scenario]);

  if (scenario === "weather") {
    const dropY = loopVal.interpolate({ inputRange: [0, 1], outputRange: [-6, 18] });
    const dropOpacity = loopVal.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 0.9, 0] });
    return (
      <View style={styles.sceneBox}>
        <Svg width={56} height={56} viewBox="0 0 56 56">
          <Path
            d="M15 30 H41 A7 7 0 0 0 40 16 A10 10 0 0 0 21 15 A6 6 0 0 0 15 30 Z"
            fill={pCyanSoft}
            stroke={pCyan}
            strokeWidth="2"
          />
        </Svg>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { alignItems: "center", justifyContent: "flex-end", paddingBottom: 6, opacity: dropOpacity, transform: [{ translateY: dropY }] },
          ]}
        >
          <Svg width={44} height={22} viewBox="0 0 44 22">
            <Line x1="10" y1="2" x2="6" y2="12" stroke={pCyan} strokeWidth="2.2" strokeLinecap="round" />
            <Line x1="22" y1="4" x2="18" y2="14" stroke={pCyan} strokeWidth="2.2" strokeLinecap="round" />
            <Line x1="34" y1="2" x2="30" y2="12" stroke={pCyan} strokeWidth="2.2" strokeLinecap="round" />
          </Svg>
        </Animated.View>
      </View>
    );
  }

  if (scenario === "delay") {
    const rotate = loopVal.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
    return (
      <View style={styles.sceneBox}>
        <Svg width={56} height={56} viewBox="0 0 56 56">
          <Circle cx="28" cy="28" r="19" fill={pAmberSoft} stroke={pAmber} strokeWidth="2" />
          <Circle cx="28" cy="28" r="2.5" fill={pAmber} />
        </Svg>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", transform: [{ rotate }] }]}>
          <View style={{ width: 2.8, height: 15, borderRadius: 2, backgroundColor: pAmber, marginBottom: 12 }} />
        </Animated.View>
      </View>
    );
  }

  if (scenario === "budget") {
    const bob = loopVal.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-4, 4, -4] });
    return (
      <View style={styles.sceneBox}>
        <Animated.View style={{ transform: [{ translateY: bob }] }}>
          <Svg width={52} height={52} viewBox="0 0 52 52">
            <Circle cx="26" cy="26" r="18" fill={pEmeraldSoft} stroke={pEmerald} strokeWidth="2" />
            <Path d="M26 16 V36 M20 22 C20 18 32 18 32 22 C32 26 20 26 20 30 C20 34 32 34 32 30" fill="none" stroke={pEmerald} strokeWidth="2.4" strokeLinecap="round" />
          </Svg>
        </Animated.View>
      </View>
    );
  }

  const pulseScale = loopVal.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.92, 1.07, 0.92] });
  return (
    <View style={styles.sceneBox}>
      <Animated.View style={{ transform: [{ scale: pulseScale }] }}>
        <Svg width={56} height={56} viewBox="0 0 56 56">
          <Rect x="8" y="8" width="40" height="40" rx="20" fill={pVioletSoft} stroke={pViolet} strokeWidth="1.8" />
          <Path d="M14 29 H20 L24 20 L29 36 L34 25 L37 29 H42" fill="none" stroke={pViolet} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </Animated.View>
    </View>
  );
}

/**
 * Staggered 3-dot wave typing indicator for AI Copilot.
 */
export function TypingDots({ color }: { color?: string }) {
  const { colors } = useTheme();
  const dotColor = color ?? colors.cyan;
  const reduced = useReducedMotion();
  const d0 = useRef(new Animated.Value(0)).current;
  const d1 = useRef(new Animated.Value(0)).current;
  const d2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced) return;
    const mk = (v: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, { toValue: -5, duration: 280, easing: MOTION.inOutSine, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration: 280, easing: MOTION.inOutSine, useNativeDriver: true }),
          Animated.delay(240),
        ])
      );
    const a = mk(d0, 0);
    const b = mk(d1, 140);
    const c = mk(d2, 280);
    a.start(); b.start(); c.start();
    return () => { a.stop(); b.stop(); c.stop(); };
  }, [d0, d1, d2, reduced]);

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 18 }}>
      {[d0, d1, d2].map((v, i) => (
        <Animated.View
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: dotColor,
            transform: [{ translateY: v }],
          }}
        />
      ))}
    </View>
  );
}

/**
 * Animated icon that spins smoothly when `trigger` increments (e.g. swap route / dice roulette).
 */
export function SpinActionIcon({
  name,
  trigger,
  size = 18,
  color,
  degrees = 180,
}: {
  name: keyof typeof Ionicons.glyphMap;
  trigger: number;
  size?: number;
  color: string;
  degrees?: number;
}) {
  const reduced = useReducedMotion();
  const rot = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (trigger === 0 || reduced) return;
    rot.setValue(0);
    Animated.spring(rot, { toValue: 1, ...MOTION.springSnappy, useNativeDriver: true }).start();
  }, [reduced, rot, trigger]);

  const rotate = rot.interpolate({ inputRange: [0, 1], outputRange: ["0deg", `${degrees}deg`] });

  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <Ionicons name={name} size={size} color={color} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sceneBox: {
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
  },
});
