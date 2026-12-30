import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type ThemeMode = "dark" | "light";

export interface ThemePalette {
  bg: string;
  surface: string;
  surface2: string;
  surfaceGlass: string;
  dockBg: string;
  border: string;
  borderStrong: string;
  text: string;
  textSub: string;
  textMuted: string;
  cyan: string;
  cyanSoft: string;
  amber: string;
  amberSoft: string;
  emerald: string;
  emeraldSoft: string;
  coral: string;
  coralDeep: string;
  coralSoft: string;
  white: string;
  onAccent: string;
  scrimTop: string;
  scrimMid: string;
  scrimBot: string;
  gridDot: string;
  shadowColor: string;
  specular: string;
}

// Obsidian Compass (OLED Dark)
export const DARK_PALETTE: ThemePalette = {
  bg: "#090C10",
  surface: "#10151C",
  surface2: "#161D26",
  surfaceGlass: "rgba(16, 21, 28, 0.78)",
  dockBg: "rgba(11, 16, 23, 0.90)",
  border: "rgba(148, 195, 224, 0.14)",
  borderStrong: "rgba(56, 189, 248, 0.34)",
  text: "#F5F8FC",
  textSub: "#A8B7C9",
  textMuted: "#8596AC",
  cyan: "#38BDF8",
  cyanSoft: "rgba(56, 189, 248, 0.14)",
  amber: "#F59E0B",
  amberSoft: "rgba(245, 158, 11, 0.16)",
  emerald: "#10B981",
  emeraldSoft: "rgba(16, 185, 129, 0.16)",
  coral: "#F43F5E",
  coralDeep: "#BE123C",
  coralSoft: "rgba(244, 63, 94, 0.16)",
  white: "#FFFFFF",
  onAccent: "#061829",
  scrimTop: "rgba(9,12,16,0.16)",
  scrimMid: "rgba(9,12,16,0.38)",
  scrimBot: "rgba(9,12,16,0.95)",
  gridDot: "rgba(148, 195, 224, 0.12)",
  shadowColor: "#000000",
  specular: "rgba(255, 255, 255, 0.22)",
};

// Daylight Porcelain (Crisp Editorial Light — WCAG AA+ contrast)
export const LIGHT_PALETTE: ThemePalette = {
  bg: "#F3F6FA",
  surface: "#FFFFFF",
  surface2: "#E9EFF6",
  surfaceGlass: "rgba(255, 255, 255, 0.86)",
  dockBg: "rgba(255, 255, 255, 0.90)",
  border: "rgba(15, 23, 42, 0.10)",
  borderStrong: "rgba(3, 105, 161, 0.30)",
  text: "#0F172A",
  textSub: "#334155",
  textMuted: "#64748B",
  cyan: "#0369A1",
  cyanSoft: "rgba(3, 105, 161, 0.10)",
  amber: "#B45309",
  amberSoft: "rgba(180, 83, 9, 0.12)",
  emerald: "#047857",
  emeraldSoft: "rgba(4, 120, 87, 0.11)",
  coral: "#BE123C",
  coralDeep: "#9F1239",
  coralSoft: "rgba(190, 18, 60, 0.10)",
  white: "#FFFFFF",
  onAccent: "#FFFFFF",
  scrimTop: "rgba(15,23,42,0.12)",
  scrimMid: "rgba(15,23,42,0.32)",
  scrimBot: "rgba(15,23,42,0.88)",
  gridDot: "rgba(15, 23, 42, 0.08)",
  shadowColor: "#0F172A",
  specular: "rgba(255, 255, 255, 0.90)",
};

const THEME_KEY = "ti_mob_theme_v1";

interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  colors: ThemePalette;
  toggleTheme: () => void;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: "dark",
  isDark: true,
  colors: DARK_PALETTE,
  toggleTheme: () => {},
  setMode: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const sysScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>(sysScheme === "light" ? "light" : "dark");

  useEffect(() => {
    void AsyncStorage.getItem(THEME_KEY)
      .then((saved) => {
        if (saved === "light" || saved === "dark") setModeState(saved);
      })
      .catch(() => {});
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    void AsyncStorage.setItem(THEME_KEY, next).catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    setModeState((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      void AsyncStorage.setItem(THEME_KEY, next).catch(() => {});
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      mode,
      isDark: mode === "dark",
      colors: mode === "dark" ? DARK_PALETTE : LIGHT_PALETTE,
      toggleTheme,
      setMode,
    }),
    [mode, setMode, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
