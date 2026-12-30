import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";
import * as Haptics from "expo-haptics";
import { MOTION, useReducedMotion } from "../theme/motion";
import { C, RADIUS } from "../theme/obsidian";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/**
 * OriginKit-inspired single-shot kinetic eyebrow decode for Android.
 * Immediately displays exact final text when OS Reduce Motion is enabled.
 */
export function ScrambleLabel({
  text,
  style,
  durationMs = 460,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  durationMs?: number;
}) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(text);

  useEffect(() => {
    if (reduced) {
      setShown(text);
      return;
    }
    const start = Date.now();
    let raf = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / durationMs);
      const settled = Math.floor(p * text.length);
      let next = "";
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (i < settled || ch === " " || ch === "·") {
          next += ch;
        } else {
          next += GLYPHS[(i * 7 + Math.floor(Date.now() / 42)) % GLYPHS.length];
        }
      }
      setShown(next);
      if (p < 1) raf = requestAnimationFrame(tick);
      else setShown(text);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [durationMs, reduced, text]);

  return (
    <Text style={style} accessibilityLabel={text}>
      {shown}
    </Text>
  );
}

/**
 * Magic UI DotPattern / OriginKit architectural grid backdrop (zero JS loop, OLED-safe).
 */
export function KineticGridBackdrop({
  dotColor = "rgba(148, 195, 224, 0.14)",
  spacing = 24,
  style,
}: {
  dotColor?: string;
  spacing?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="ti-dot-pat" width={spacing} height={spacing} patternUnits="userSpaceOnUse">
            <Circle cx={spacing / 2} cy={spacing / 2} r={1.05} fill={dotColor} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#ti-dot-pat)" />
      </Svg>
    </View>
  );
}

/**
 * Magic UI-inspired primary CTA with a single arrival shimmer sweep (no battery-draining infinite loop).
 */
export function ShimmerButton({
  label,
  onPress,
  icon,
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const reduced = useReducedMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const sweep = useRef(new Animated.Value(-180)).current;

  useEffect(() => {
    if (reduced) return;
    const anim = Animated.timing(sweep, {
      toValue: 320,
      duration: 900,
      delay: 260,
      easing: MOTION.outCubic,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [reduced, sweep]);

  const onPressIn = () => {
    if (!reduced) {
      Animated.spring(scale, { toValue: 0.97, ...MOTION.springSnappy, useNativeDriver: true }).start();
    }
  };
  const onPressOut = () => {
    if (!reduced) {
      Animated.spring(scale, { toValue: 1, ...MOTION.springSnappy, useNativeDriver: true }).start();
    }
  };

  return (
    <Pressable
      onPress={() => {
        if (Platform.OS !== "web") void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
    >
      <Animated.View style={[styles.shimmerBtn, style, { transform: [{ scale }] }]}>
        <LinearGradient
          colors={["#38BDF8", "#0EA5E9", "#0B6E99"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {!reduced ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.beam, { transform: [{ translateX: sweep }, { skewX: "-20deg" }] }]}
          />
        ) : null}
        {icon}
        <Text style={styles.shimmerTxt}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shimmerBtn: {
    minHeight: 48,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
  },
  beam: {
    position: "absolute",
    top: -12,
    bottom: -12,
    width: 48,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  shimmerTxt: {
    fontSize: 14,
    fontWeight: "700",
    color: "#061829",
    letterSpacing: -0.1,
  },
});
