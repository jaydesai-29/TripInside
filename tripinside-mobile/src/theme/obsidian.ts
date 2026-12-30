// Obsidian Compass — TripInside Android Design System
// Two-layer figma-designer token architecture:
// Core Colors (raw brand palettes) -> Color System (semantic roles) -> C alias.
// Strict Tailwind radius scale (0,2,4,6,8,12,16,24,9999) and spacing scale (0..96).

export const CORE_COLORS = {
  primary: { 400: "#38BDF8", 500: "#0B6E99", 600: "#095B80", 850: "#06293B" },
  accent: { 300: "#FBBF24", 400: "#F59E0B", 500: "#A8570E", 600: "#8C470B" },
  grayscale: {
    0: "#FFFDF9",
    50: "#F5F8FC",
    200: "#A8B7C9",
    400: "#8596AC",
    800: "#161D26",
    850: "#10151C",
    950: "#090C10",
    1000: "#000000",
  },
  green: { 400: "#10B981", 900: "#022C22" },
  red: { 400: "#F43F5E", 600: "#BE123C", 900: "#4C0519" },
  yellow: { 300: "#FBBF24", 400: "#F59E0B", 900: "#451A03" },
  alpha: {
    border: "rgba(148, 195, 224, 0.14)",
    borderStrong: "rgba(56, 189, 248, 0.34)",
    surfaceGlass: "rgba(16, 21, 28, 0.78)",
    cyanSoft: "rgba(56, 189, 248, 0.14)",
    amberSoft: "rgba(245, 158, 11, 0.16)",
    emeraldSoft: "rgba(16, 185, 129, 0.16)",
    coralSoft: "rgba(244, 63, 94, 0.16)",
  },
} as const;

export const COLOR_SYSTEM = {
  surface: {
    oled: CORE_COLORS.grayscale[950],
    primary: CORE_COLORS.grayscale[850],
    secondary: CORE_COLORS.grayscale[800],
    glass: CORE_COLORS.alpha.surfaceGlass,
    infoSubtle: CORE_COLORS.alpha.cyanSoft,
    warningSubtle: CORE_COLORS.alpha.amberSoft,
    successSubtle: CORE_COLORS.alpha.emeraldSoft,
    errorSubtle: CORE_COLORS.alpha.coralSoft,
  },
  border: {
    primary: CORE_COLORS.alpha.border,
    strong: CORE_COLORS.alpha.borderStrong,
  },
  action: {
    primary: CORE_COLORS.primary[400],
    accent: CORE_COLORS.accent[400],
    error: CORE_COLORS.red[600],
  },
  text: {
    primary: CORE_COLORS.grayscale[50],
    secondary: CORE_COLORS.grayscale[200],
    muted: CORE_COLORS.grayscale[400],
    inverted: CORE_COLORS.grayscale[950],
  },
} as const;

export const C = {
  bg: COLOR_SYSTEM.surface.oled,           // True OLED canvas
  surface: COLOR_SYSTEM.surface.primary,   // Primary obsidian card
  surface2: COLOR_SYSTEM.surface.secondary,// Elevated / pressed layer
  surfaceGlass: COLOR_SYSTEM.surface.glass,
  border: COLOR_SYSTEM.border.primary,
  borderStrong: COLOR_SYSTEM.border.strong,
  text: COLOR_SYSTEM.text.primary,
  textSub: COLOR_SYSTEM.text.secondary,    // WCAG AA 8.31:1 on surface2
  textMuted: COLOR_SYSTEM.text.muted,      // WCAG AA 5.62:1+ across bg/surface/surface2
  cyan: COLOR_SYSTEM.action.primary,       // Primary interactive accent (Glacier)
  cyanSoft: COLOR_SYSTEM.surface.infoSubtle,
  amber: COLOR_SYSTEM.action.accent,       // Solar highlight / money / CTA
  amberSoft: COLOR_SYSTEM.surface.warningSubtle,
  emerald: CORE_COLORS.green[400],         // Peace score / verified / Plan B active
  emeraldSoft: COLOR_SYSTEM.surface.successSubtle,
  coral: CORE_COLORS.red[400],             // SOS / emergency / disruption
  coralDeep: COLOR_SYSTEM.action.error,    // WCAG AA 6.2:1+ with white label text
  coralSoft: COLOR_SYSTEM.surface.errorSubtle,
  white: "#FFFFFF",
} as const;

// figma-designer: Tailwind radius scale only (0, 2, 4, 6, 8, 12, 16, 24, 9999)
export const RADIUS = {
  r0: 0,
  r2: 2,
  r4: 4,
  r6: 6,
  r8: 8,
  r12: 12,
  r16: 16,
  r24: 24,
  full: 9999,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 24,
  pill: 9999,
} as const;

// figma-designer: spacing scale only (0, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96)
export const SPACE = {
  s0: 0,
  s25: 2,
  s50: 4,
  s75: 8,
  s100: 12,
  s200: 16,
  s300: 24,
  s400: 32,
  s500: 40,
  s600: 48,
  s700: 64,
  s800: 80,
  s900: 96,
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const MONO = {
  fontFamily: "monospace",
  fontVariant: ["tabular-nums"] as ("tabular-nums")[],
};

// figma-designer: Tailwind type scale steps (12..60), no italics, max weight Bold (700)
export const TEXT_STYLES = {
  heading1: { fontSize: 36, lineHeight: 40, letterSpacing: -0.9, fontWeight: "700" as const },
  heading2: { fontSize: 30, lineHeight: 36, letterSpacing: -0.6, fontWeight: "700" as const },
  heading3: { fontSize: 24, lineHeight: 32, letterSpacing: -0.45, fontWeight: "700" as const },
  heading4: { fontSize: 20, lineHeight: 28, letterSpacing: -0.25, fontWeight: "700" as const },
  title1: { fontSize: 20, lineHeight: 28, letterSpacing: -0.2, fontWeight: "600" as const },
  title2: { fontSize: 18, lineHeight: 28, letterSpacing: -0.2, fontWeight: "600" as const },
  title3: { fontSize: 16, lineHeight: 24, letterSpacing: 0, fontWeight: "600" as const },
  body3: { fontSize: 16, lineHeight: 24, letterSpacing: 0, fontWeight: "400" as const },
  body6: { fontSize: 14, lineHeight: 20, letterSpacing: 0, fontWeight: "400" as const },
  buttonMd: { fontSize: 16, lineHeight: 24, letterSpacing: 0, fontWeight: "600" as const },
  buttonSm: { fontSize: 14, lineHeight: 20, letterSpacing: 0, fontWeight: "600" as const },
  caption: { fontSize: 12, lineHeight: 16, letterSpacing: 0.4, fontWeight: "600" as const },
} as const;

// Apple HIG size-specific optical typography tokens (capped at Bold 700)
export const TYPE = {
  display: { fontSize: 30, lineHeight: 36, letterSpacing: -0.8, fontWeight: "700" as const },
  title: { fontSize: 24, lineHeight: 32, letterSpacing: -0.45, fontWeight: "700" as const },
  headline: { fontSize: 18, lineHeight: 24, letterSpacing: -0.2, fontWeight: "700" as const },
  body: { fontSize: 14, lineHeight: 20, letterSpacing: 0, fontWeight: "400" as const },
  label: { fontSize: 12, lineHeight: 16, letterSpacing: 0.15, fontWeight: "600" as const },
  caption: { fontSize: 12, lineHeight: 16, letterSpacing: 0.6, fontWeight: "600" as const },
} as const;
