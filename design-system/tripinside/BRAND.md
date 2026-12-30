# TripInside Brand & Design System

## Identity
- **Mark:** Geometric map-pin portal crossed by a sweeping geodesic route arc ending in an amber destination beacon (`128×128` viewBox, `rx=30`).
- **Web component:** `globetrotter/src/components/BrandLogo.tsx` (React `useId()` gradient IDs — safe to mount multiple times on one page).
- **Android component:** `tripinside-mobile/src/components/BrandMark.tsx` (native `react-native-svg` with `useId()` gradient IDs).
- **Clear space:** Minimum 20% of icon width around the mark; never flatten the geodesic arc or recolor the beacon to cool tones.

## Intentional Dual-Platform Personality
| Platform | Visual Theme | Canvas | Primary Accent | Display Font |
|----------|-------------|--------|----------------|--------------|
| **Web (Light)** | Sunlit Limestone & Aegean Atlas | `#FBF8F3` | `#0B6E99` / `#A8570E` | `Fraunces` |
| **Web (Dark)** | Midnight Coastal Atlas | `#0B141E` | `#38BDF8` / `#F59E0B` | `Fraunces` |
| **Android** | Obsidian Compass (OLED) | `#090C10` | `#38BDF8` / `#F59E0B` / `#10B981` | System Bold + `monospace` tabular |

## Accessibility Baseline (WCAG 2.2 AA)
- **Normal text contrast:** `>= 4.5:1` across all surfaces (`#A8570E` for white CTA labels on web, `#8596AC` muted ink and `#BE123C` coral pills on Android).
- **Focus & targets:** Visible `:focus-visible` outlines with `84px` sticky-header clearance on web; `>= 48dp` dock items, `hitSlop`, and TalkBack `accessibilityRole` / `accessibilityLabel` on Android.
- **Reduced motion:** CSS `@media (prefers-reduced-motion: reduce)` on web; `useReducedMotion()` hook on Android (`AccessibilityInfo.isReduceMotionEnabled()`).
- **Tokens source of truth:** `design-system/tripinside/tokens.json` (W3C DTCG format).
