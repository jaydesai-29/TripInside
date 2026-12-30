import React, { useId } from "react";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";

interface BrandMarkProps {
  size?: number;
}

/**
 * Official TripInside geometric brand mark for Android / iOS:
 * Map-pin portal crossed by a sweeping geodesic route arc terminating in an amber destination beacon.
 * Uses a per-instance SVG gradient ID prefix so multiple marks can mount simultaneously safely.
 */
export function BrandMark({ size = 38 }: BrandMarkProps) {
  const raw = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const uid = `ti-mob-${raw}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 128 128" accessible accessibilityLabel="TripInside logo">
      <Defs>
        <LinearGradient id={`${uid}-bg`} x1="16" y1="8" x2="112" y2="120" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#0E88BD" />
          <Stop offset="52%" stopColor="#09567B" />
          <Stop offset="100%" stopColor="#06192B" />
        </LinearGradient>
        <RadialGradient id={`${uid}-glow`} cx="76%" cy="22%" r="58%">
          <Stop offset="0%" stopColor="#F59E0B" stopOpacity="0.34" />
          <Stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id={`${uid}-beacon`} x1="78" y1="22" x2="102" y2="48" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FCD34D" />
          <Stop offset="55%" stopColor="#F59E0B" />
          <Stop offset="100%" stopColor="#A8570E" />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="128" height="128" rx="30" fill={`url(#${uid}-bg)`} />
      <Rect x="0" y="0" width="128" height="128" rx="30" fill={`url(#${uid}-glow)`} />
      <Rect
        x="2"
        y="2"
        width="124"
        height="124"
        rx="28"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.2"
        strokeWidth="2"
      />
      <Path
        d="M64 24c-19.33 0-35 15.32-35 34.22 0 21.86 24.42 42.18 32.3 48.16a4.5 4.5 0 0 0 5.4 0C74.58 100.4 99 80.08 99 58.22 99 39.32 83.33 24 64 24Z"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="8.5"
        strokeLinejoin="round"
      />
      <Path
        d="M44 72 C 49 51, 64 40, 81 36"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="6.5"
        strokeLinecap="round"
      />
      <Circle cx="44" cy="72" r="5" fill="#7DD3FC" />
      <Path
        d="M52 80 C 60 66, 72 58, 84 55"
        fill="none"
        stroke="#7DD3FC"
        strokeOpacity="0.58"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <Circle cx="88" cy="34" r="11.5" fill={`url(#${uid}-beacon)`} stroke="#072136" strokeWidth="3.5" />
      <Circle cx="88" cy="34" r="4" fill="#FFFDF9" />
    </Svg>
  );
}
