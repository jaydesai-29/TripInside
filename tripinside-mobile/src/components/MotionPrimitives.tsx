import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { MOTION, useReducedMotion } from "../theme/motion";
import { useTheme } from "../theme/ThemeContext";
import { RADIUS } from "../theme/obsidian";

export function RevealView({
  children,
  delay = 0,
  offsetY = 10,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  offsetY?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(reduced ? 1 : 0)).current;
  const ty = useRef(new Animated.Value(reduced ? 0 : offsetY)).current;

  useEffect(() => {
    if (reduced) {
      opacity.setValue(1);
      ty.setValue(0);
      return;
    }
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 240,
        delay,
        easing: MOTION.outCubic,
        useNativeDriver: true,
      }),
      Animated.timing(ty, {
        toValue: 0,
        duration: 260,
        delay,
        easing: MOTION.outCubic,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [delay, opacity, reduced, ty]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY: ty }] }]}>
      {children}
    </Animated.View>
  );
}

export function GlassCard({
  children,
  onPress,
  style,
  containerStyle,
  highlight,
  accessibilityLabel,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  highlight?: string;
  accessibilityLabel?: string;
}) {
  const { colors, isDark } = useTheme();
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const isFlat = highlight === "transparent";
  const effHighlight = highlight ?? (isDark ? "rgba(56, 189, 248, 0.22)" : "rgba(3, 105, 161, 0.06)");

  const pressIn = () => {
    if (reduced) return;
    Animated.spring(scale, { toValue: 0.97, ...MOTION.springSnappy, useNativeDriver: true }).start();
  };
  const pressOut = () => {
    if (reduced) return;
    Animated.spring(scale, { toValue: 1, ...MOTION.springSnappy, useNativeDriver: true }).start();
  };

  const inner = (
    <Animated.View
      style={[
        styles.glassOuter,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          shadowColor: colors.shadowColor,
          shadowOpacity: isDark || isFlat ? 0 : 0.07,
          shadowRadius: isDark || isFlat ? 0 : 12,
          shadowOffset: { width: 0, height: isDark || isFlat ? 0 : 4 },
          elevation: isDark || isFlat ? 0 : 2,
        },
        style,
        { transform: [{ scale }] },
      ]}
    >
      {!isFlat ? (
        <>
          <LinearGradient
            colors={[effHighlight, isDark ? "rgba(255,255,255,0.02)" : "rgba(255,255,255,0.35)", "transparent"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0.7 }}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[styles.specularLine, { backgroundColor: colors.specular }]}
            pointerEvents="none"
          />
          <View
            style={[styles.bottomEdge, { backgroundColor: isDark ? "rgba(56,189,248,0.14)" : "rgba(15,23,42,0.05)" }]}
            pointerEvents="none"
          />
        </>
      ) : null}
      {children}
    </Animated.View>
  );

  if (!onPress) return inner;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={pressIn}
      onPressOut={pressOut}
      style={containerStyle}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      {inner}
    </Pressable>
  );
}

export function GlowFrame({
  children,
  colors: gradColors = ["#38BDF8", "#0B6E99", "#F59E0B"],
  radius = RADIUS.lg,
  style,
}: {
  children: React.ReactNode;
  colors?: [string, string, string];
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, isDark } = useTheme();
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(reduced ? 0.85 : 0.6)).current;

  useEffect(() => {
    if (reduced) {
      pulse.setValue(0.85);
      return;
    }
    const anim = Animated.timing(pulse, {
      toValue: isDark ? 0.88 : 0.68,
      duration: 420,
      easing: MOTION.outCubic,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [isDark, pulse, reduced]);

  return (
    <View style={[{ borderRadius: radius, padding: 1.5, overflow: "hidden" }, style]}>
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: pulse }]}>
        <LinearGradient
          colors={gradColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <View style={{ borderRadius: radius - 1.5, backgroundColor: colors.surface, overflow: "hidden" }}>
        {children}
      </View>
    </View>
  );
}

export function SheenBadge({
  label,
  color,
  bg,
  style,
}: {
  label: string;
  color?: string;
  bg?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const c = color ?? colors.cyan;
  const b = bg ?? colors.cyanSoft;
  const reduced = useReducedMotion();
  const tx = useRef(new Animated.Value(-140)).current;

  useEffect(() => {
    if (reduced) return;
    const anim = Animated.timing(tx, {
      toValue: 220,
      duration: 950,
      delay: 180,
      easing: MOTION.outCubic,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [reduced, tx]);

  return (
    <View style={[styles.sheenWrap, { backgroundColor: b, borderColor: `${c}55` }, style]}>
      <Text style={[styles.sheenText, { color: c }]}>{label}</Text>
      {!reduced ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.sheenBeam,
            { transform: [{ translateX: tx }, { skewX: "-20deg" }] },
          ]}
        />
      ) : null}
    </View>
  );
}

export function CountUpText({
  target,
  prefix = "",
  suffix = "",
  duration = 850,
  style,
}: {
  target: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  style?: StyleProp<TextStyle>;
}) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState(reduced ? target : 0);

  useEffect(() => {
    if (reduced) {
      setDisplay(target);
      return;
    }
    const start = Date.now();
    let raf = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, reduced]);

  return (
    <Text style={[{ fontVariant: ["tabular-nums"] }, style]}>
      {prefix}
      {display.toLocaleString("en-IN")}
      {suffix}
    </Text>
  );
}

export function AnimatedMeter({
  value,
  color,
  delay = 100,
}: {
  value: number;
  color: string;
  delay?: number;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, value / 100));
  const scaleAnim = useRef(new Animated.Value(reduced ? clamped : 0)).current;

  useEffect(() => {
    if (reduced) {
      scaleAnim.setValue(clamped);
      return;
    }
    const anim = Animated.timing(scaleAnim, {
      toValue: clamped,
      duration: 420,
      delay,
      easing: MOTION.outCubic,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [clamped, delay, reduced, scaleAnim]);

  return (
    <View style={[styles.meterTrack, { backgroundColor: colors.surface2 }]}>
      <Animated.View
        style={[
          styles.meterFill,
          {
            width: "100%",
            backgroundColor: color,
            transformOrigin: "left",
            transform: [{ scaleX: scaleAnim }],
          },
        ]}
      />
    </View>
  );
}

export function PulseDot({ color, size = 7 }: { color?: string; size?: number }) {
  const { colors } = useTheme();
  const dotColor = color ?? colors.emerald;
  return (
    <View style={{ width: size + 6, height: size + 6, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          position: "absolute",
          width: size + 5,
          height: size + 5,
          borderRadius: (size + 5) / 2,
          backgroundColor: dotColor,
          opacity: 0.24,
        }}
      />
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: dotColor }} />
    </View>
  );
}

const styles = StyleSheet.create({
  glassOuter: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: "hidden",
  },
  specularLine: {
    position: "absolute",
    top: 0,
    left: 16,
    right: 16,
    height: 1,
  },
  bottomEdge: {
    position: "absolute",
    bottom: 0,
    left: 24,
    right: 24,
    height: 1,
  },
  sheenWrap: {
    overflow: "hidden",
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignSelf: "flex-start",
  },
  sheenText: {
    fontSize: 10,
    fontWeight: "700",
    fontFamily: "monospace",
    letterSpacing: 0.9,
  },
  sheenBeam: {
    position: "absolute",
    top: -10,
    bottom: -10,
    width: 34,
    backgroundColor: "rgba(255,255,255,0.24)",
  },
  meterTrack: {
    height: 7,
    borderRadius: 4,
    overflow: "hidden",
  },
  meterFill: {
    height: "100%",
    borderRadius: 4,
  },
});
