import { useEffect, useState } from "react";
import { AccessibilityInfo, Easing } from "react-native";

// Shared motion curves inspired by .plugins/gsap + .plugins/react-bits physics
export const MOTION = {
  // Crisp editorial ease-out (GSAP power3.out equivalent)
  outCubic: Easing.bezier(0.22, 1, 0.36, 1),
  // Soft cinematic breath (for Ken Burns & glow sweeps)
  inOutSine: Easing.bezier(0.37, 0, 0.63, 1),
  // Snappy tactile springs
  springSnappy: { damping: 18, stiffness: 260, mass: 0.9 },
  springGentle: { damping: 22, stiffness: 160, mass: 1 },
  // Stagger spacing (ms)
  stagger: 65,
} as const;

/**
 * Tracks OS Reduce Motion setting so animations gracefully settle for accessibility.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((val) => {
      if (alive) setReduced(Boolean(val));
    });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  return reduced;
}
