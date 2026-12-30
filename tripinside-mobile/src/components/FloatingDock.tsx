import React, { useEffect, useRef } from "react";
import { Animated, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { MOTION, useReducedMotion } from "../theme/motion";
import { useTheme } from "../theme/ThemeContext";
import { RADIUS } from "../theme/obsidian";
import type { TabId } from "../types";

interface FloatingDockProps {
  active: TabId;
  onSelect: (tab: TabId) => void;
  bottomInset: number;
}

const ITEMS: Array<{
  id: TabId;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  accentKey: "cyan" | "emerald" | "amber" | "coral";
}> = [
  { id: "home", label: "Home", icon: "compass-outline", activeIcon: "compass", accentKey: "cyan" },
  { id: "explore", label: "Places", icon: "globe-outline", activeIcon: "globe", accentKey: "cyan" },
  { id: "routes", label: "Routes", icon: "git-compare-outline", activeIcon: "git-compare", accentKey: "emerald" },
  { id: "planb", label: "Plan B", icon: "shuffle-outline", activeIcon: "shuffle", accentKey: "amber" },
  { id: "safety", label: "SOS", icon: "shield-checkmark-outline", activeIcon: "shield-checkmark", accentKey: "coral" },
];

function DockButton({
  item,
  isActive,
  accent,
  onPress,
}: {
  item: (typeof ITEMS)[number];
  isActive: boolean;
  accent: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const bounce = useRef(new Animated.Value(isActive ? 1 : 0)).current;

  useEffect(() => {
    if (reduced) {
      bounce.setValue(isActive ? 1 : 0);
      return;
    }
    Animated.spring(bounce, {
      toValue: isActive ? 1 : 0,
      ...MOTION.springSnappy,
      useNativeDriver: true,
    }).start();
  }, [bounce, isActive, reduced]);

  const iconScale = bounce.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const iconY = bounce.interpolate({ inputRange: [0, 1], outputRange: [0, -1.5] });

  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      pressRetentionOffset={{ top: 10, bottom: 10, left: 10, right: 10 }}
      style={({ pressed }) => [
        styles.item,
        isActive && {
          backgroundColor: `${accent}20`,
          borderColor: `${accent}4E`,
          borderWidth: 1,
        },
        pressed && { transform: [{ scale: 0.96 }] },
      ]}
      accessibilityRole="tab"
      accessibilityState={{ selected: isActive }}
      accessibilityLabel={item.label}
    >
      <Animated.View style={{ transform: [{ scale: iconScale }, { translateY: iconY }] }}>
        <Ionicons
          name={isActive ? item.activeIcon : item.icon}
          size={20}
          color={isActive ? accent : colors.textSub}
        />
      </Animated.View>
      <Text style={[styles.label, { color: isActive ? accent : colors.textMuted }]}>
        {item.label}
      </Text>
      {isActive ? (
        <View style={[styles.activePip, { backgroundColor: accent }]} />
      ) : null}
    </Pressable>
  );
}

export function FloatingDock({ active, onSelect, bottomInset }: FloatingDockProps) {
  const { colors, isDark } = useTheme();

  const handlePress = (id: TabId) => {
    if (id === active) return;
    if (Platform.OS !== "web") {
      void Haptics.selectionAsync();
    }
    onSelect(id);
  };

  return (
    <View style={[styles.outer, { bottom: Math.max(bottomInset, 12) }]}>
      <BlurView
        intensity={isDark ? 75 : 85}
        tint={isDark ? "dark" : "light"}
        style={[
          styles.pill,
          {
            backgroundColor: colors.dockBg,
            borderColor: isDark ? "rgba(148, 195, 224, 0.28)" : "rgba(15, 23, 42, 0.12)",
            shadowColor: colors.shadowColor,
            shadowOpacity: isDark ? 0.45 : 0.14,
          },
        ]}
      >
        <View pointerEvents="none" style={[styles.rimLight, { backgroundColor: colors.specular }]} />
        <View
          pointerEvents="none"
          style={[styles.bottomBounce, { backgroundColor: isDark ? "rgba(56,189,248,0.18)" : "rgba(3,105,161,0.10)" }]}
        />
        {ITEMS.map((item) => (
          <DockButton
            key={item.id}
            item={item}
            isActive={active === item.id}
            accent={colors[item.accentKey]}
            onPress={() => handlePress(item.id)}
          />
        ))}
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: "absolute",
    left: 14,
    right: 14,
    zIndex: 50,
    alignItems: "center",
  },
  pill: {
    width: "100%",
    maxWidth: 460,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    overflow: "hidden",
    borderWidth: 1,
    elevation: 18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
  },
  rimLight: {
    position: "absolute",
    top: 0,
    left: 24,
    right: 24,
    height: 1,
  },
  bottomBounce: {
    position: "absolute",
    bottom: 0,
    left: 32,
    right: 32,
    height: 1,
  },
  item: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    gap: 2,
    borderWidth: 1,
    borderColor: "transparent",
  },
  label: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  activePip: {
    width: 14,
    height: 2.5,
    borderRadius: 2,
    marginTop: 1,
  },
});
