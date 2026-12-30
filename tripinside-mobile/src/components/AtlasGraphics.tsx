import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Path, RadialGradient, Stop } from "react-native-svg";
import { MOTION, useReducedMotion } from "../theme/motion";
import { useTheme } from "../theme/ThemeContext";

export function AmbientGlow({
  color = "#38BDF8",
  opacity = 0.22,
  size = 340,
  style,
}: {
  color?: string;
  opacity?: number;
  size?: number;
  style?: object;
}) {
  const { isDark } = useTheme();
  const effOpacity = isDark ? opacity : opacity * 0.42;
  const gradId = `ag_${color.replace("#", "")}`;
  return (
    <View
      pointerEvents="none"
      style={[{ position: "absolute", width: size, height: size }, style]}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={gradId} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={color} stopOpacity={effOpacity} />
            <Stop offset="55%" stopColor={color} stopOpacity={effOpacity * 0.32} />
            <Stop offset="100%" stopColor={color} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx="50" cy="50" r="50" fill={`url(#${gradId})`} />
      </Svg>
    </View>
  );
}

export function TopoBackdrop({ opacity = 0.24 }: { opacity?: number }) {
  const { colors, isDark } = useTheme();
  const effOpacity = isDark ? opacity : opacity * 0.65;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: effOpacity }]}>
      <Svg width="100%" height="100%" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <SvgGrad id="topoGrad" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.cyan} stopOpacity="0.65" />
            <Stop offset="0.6" stopColor={colors.cyan} stopOpacity="0.28" />
            <Stop offset="1" stopColor={colors.amber} stopOpacity="0.25" />
          </SvgGrad>
        </Defs>
        <Path d="M-20 55 Q80 18 175 62 T365 36 T440 72" fill="none" stroke="url(#topoGrad)" strokeWidth="1.2" />
        <Path d="M-20 92 Q90 46 190 96 T380 68 T440 105" fill="none" stroke="url(#topoGrad)" strokeWidth="1.1" />
        <Path d="M-20 132 Q105 84 210 134 T395 104 T440 140" fill="none" stroke="url(#topoGrad)" strokeWidth="1" />
        <Path d="M-20 174 Q120 124 235 176 T420 146" fill="none" stroke="url(#topoGrad)" strokeWidth="0.9" />
        <Path d="M-20 218 Q135 170 260 222 T430 188" fill="none" stroke="url(#topoGrad)" strokeWidth="0.85" />
      </Svg>
    </View>
  );
}

export function GeodesicArc({ height = 46 }: { height?: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(reduced ? 0.5 : 0)).current;

  useEffect(() => {
    if (reduced) {
      progress.setValue(0.5);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 2800,
        easing: MOTION.inOutSine,
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [progress, reduced]);

  const tx = progress.interpolate({ inputRange: [0, 1], outputRange: [0, 296] });
  const ty = progress.interpolate({
    inputRange: [0, 0.25, 0.5, 0.75, 1],
    outputRange: [0, -14, -18, -14, 0],
  });

  return (
    <View style={{ width: "100%", height, justifyContent: "center" }}>
      <Svg width="100%" height={height} viewBox="0 0 320 46" preserveAspectRatio="none">
        <Defs>
          <SvgGrad id="arcGrad" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={colors.cyan} stopOpacity="0.9" />
            <Stop offset="0.5" stopColor={colors.amber} stopOpacity="0.95" />
            <Stop offset="1" stopColor={colors.emerald} stopOpacity="0.9" />
          </SvgGrad>
        </Defs>
        <Path
          d="M 12 38 Q 160 2 308 38"
          fill="none"
          stroke="url(#arcGrad)"
          strokeWidth="2.5"
          strokeDasharray="6 5"
          strokeLinecap="round"
        />
        <Circle cx="12" cy="38" r="4.5" fill={colors.cyan} />
        <Circle cx="308" cy="38" r="4.5" fill={colors.emerald} />
      </Svg>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.arcBeacon,
          { backgroundColor: colors.amber, borderColor: colors.bg, transform: [{ translateX: tx }, { translateY: ty }] },
        ]}
      />
    </View>
  );
}

/**
 * Upgraded 2D Safety Radar with expanding concentric rings AND a smooth 360° rotating sweep beam.
 */
export function SafetyRadarGraphic() {
  const { colors, isDark } = useTheme();
  const reduced = useReducedMotion();
  const w1 = useRef(new Animated.Value(0)).current;
  const w2 = useRef(new Animated.Value(0)).current;
  const w3 = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reduced) {
      w1.setValue(0.35);
      w2.setValue(0.68);
      w3.setValue(0);
      sweep.setValue(0);
      return;
    }
    const mk = (val: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, { toValue: 1, duration: 2400, easing: MOTION.outCubic, useNativeDriver: true }),
          Animated.timing(val, { toValue: 0, duration: 0, useNativeDriver: true }),
        ])
      );
    const rotLoop = Animated.loop(
      Animated.timing(sweep, { toValue: 1, duration: 3200, easing: (t) => t, useNativeDriver: true })
    );
    const a1 = mk(w1, 0);
    const a2 = mk(w2, 800);
    const a3 = mk(w3, 1600);
    a1.start(); a2.start(); a3.start(); rotLoop.start();
    return () => { a1.stop(); a2.stop(); a3.stop(); rotLoop.stop(); };
  }, [reduced, sweep, w1, w2, w3]);

  const ringStyle = (v: Animated.Value) => ({
    opacity: v.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.75, 0.25, 0] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1.15] }) }],
  });
  const sweepRotate = sweep.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  return (
    <View style={styles.radarBox}>
      <Svg width={132} height={132} viewBox="0 0 132 132" style={StyleSheet.absoluteFill}>
        <Circle
          cx="66"
          cy="66"
          r="58"
          fill="none"
          stroke={isDark ? "rgba(148,195,224,0.2)" : "rgba(15,23,42,0.14)"}
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <Circle
          cx="66"
          cy="66"
          r="36"
          fill="none"
          stroke={isDark ? "rgba(148,195,224,0.16)" : "rgba(15,23,42,0.11)"}
          strokeWidth="1"
        />
        <Circle cx="98" cy="36" r="4.5" fill={colors.cyan} />
        <Circle cx="34" cy="86" r="4.5" fill={colors.emerald} />
        <Circle cx="90" cy="96" r="4.5" fill={colors.amber} />
      </Svg>
      {/* 360° rotating radar sweep sector */}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { alignItems: "center", justifyContent: "center", transform: [{ rotate: sweepRotate }] },
        ]}
      >
        <Svg width={132} height={132} viewBox="0 0 132 132">
          <Defs>
            <SvgGrad id="sweepGrad" x1="0.5" y1="0" x2="1" y2="0.5">
              <Stop offset="0" stopColor={colors.coral} stopOpacity="0.42" />
              <Stop offset="1" stopColor={colors.coral} stopOpacity="0" />
            </SvgGrad>
          </Defs>
          <Path d="M 66 66 L 66 8 A 58 58 0 0 1 116 37 Z" fill="url(#sweepGrad)" />
          <Path d="M 66 66 L 66 8" stroke={colors.coral} strokeWidth="1.5" strokeOpacity="0.7" />
        </Svg>
      </Animated.View>
      {[w1, w2, w3].map((v, i) => (
        <Animated.View key={i} style={[styles.radarRing, { borderColor: colors.coral }, ringStyle(v)]} />
      ))}
      <View style={[styles.radarCore, { backgroundColor: colors.coral, borderColor: colors.white }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  arcBeacon: {
    position: "absolute",
    left: 6,
    bottom: 2,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 2,
  },
  radarBox: {
    width: 132,
    height: 132,
    alignItems: "center",
    justifyContent: "center",
  },
  radarRing: {
    position: "absolute",
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 2,
  },
  radarCore: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 3,
  },
});
