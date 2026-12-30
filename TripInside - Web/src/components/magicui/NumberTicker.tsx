import { useEffect, useRef, useState } from "react";
import { isReducedMotionPreferred } from "../../lib/utils";

interface NumberTickerProps {
  value: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
  className?: string;
}

/**
 * Magic UI-inspired scroll-triggered tabular number counter.
 * Respects prefers-reduced-motion and renders the final value immediately when reduced.
 */
export function NumberTicker({
  value,
  suffix = "",
  prefix = "",
  durationMs = 850,
  className = "",
}: NumberTickerProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [display, setDisplay] = useState(() => (isReducedMotionPreferred() ? value : 0));
  const startedRef = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || isReducedMotionPreferred()) {
      setDisplay(value);
      return;
    }

    let raf = 0;
    const run = () => {
      if (startedRef.current) return;
      startedRef.current = true;
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / durationMs);
        const eased = 1 - Math.pow(1 - p, 3);
        setDisplay(Math.round(value * eased));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          run();
          obs.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    obs.observe(el);

    return () => {
      obs.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [value, durationMs]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`.trim()}>
      {prefix}
      {display.toLocaleString("en-IN")}
      {suffix}
    </span>
  );
}
