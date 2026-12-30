import { useEffect, useState } from "react";
import { isReducedMotionPreferred } from "../../lib/utils";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

interface ScrambleTextProps {
  text: string;
  className?: string;
  durationMs?: number;
}

/**
 * OriginKit-inspired single-shot kinetic text decode on mount.
 * Settles immediately into exact copy under prefers-reduced-motion.
 */
export function ScrambleText({ text, className = "", durationMs = 520 }: ScrambleTextProps) {
  const [output, setOutput] = useState(text);

  useEffect(() => {
    if (isReducedMotionPreferred()) {
      setOutput(text);
      return;
    }

    const start = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const settled = Math.floor(progress * text.length);
      let next = "";
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (i < settled || ch === " " || ch === "·") {
          next += ch;
        } else {
          next += GLYPHS[(i * 7 + Math.floor(now / 36)) % GLYPHS.length];
        }
      }
      setOutput(next);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setOutput(text);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text, durationMs]);

  return (
    <span className={className} aria-label={text}>
      {output}
    </span>
  );
}
