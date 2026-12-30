import { useEffect, useRef, useState } from "react";
import { isReducedMotionPreferred } from "../lib/utils";

interface TaglineRevealProps {
  lines: string[];
}

/**
 * Word-by-word scroll tagline reveal (landing-page-design B11).
 * Uses IntersectionObserver (never an unthrottled scroll listener) and renders
 * full ink immediately under prefers-reduced-motion.
 */
export function TaglineReveal({ lines }: TaglineRevealProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const words = lines.flatMap((line, li) =>
    line.split(" ").map((word, wi, arr) => ({
      word,
      key: `${li}-${wi}`,
      breakAfter: wi === arr.length - 1 && li < lines.length - 1,
    }))
  );

  const [litCount, setLitCount] = useState(() =>
    isReducedMotionPreferred() ? words.length : 0
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || isReducedMotionPreferred()) {
      setLitCount(words.length);
      return;
    }

    let timer = 0;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          let i = 0;
          const step = () => {
            i += 1;
            setLitCount(i);
            if (i < words.length) {
              timer = window.setTimeout(step, 85);
            }
          };
          step();
          obs.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    obs.observe(el);

    return () => {
      obs.disconnect();
      if (timer) window.clearTimeout(timer);
    };
  }, [words.length]);

  return (
    <section
      ref={containerRef}
      aria-label="Core promise"
      className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
    >
      <p className="max-w-[680px] font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
        {words.map((item, idx) => {
          const lit = idx < litCount;
          return (
            <span key={item.key}>
              <span
                className="transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{ opacity: lit ? 1 : 0.26 }}
              >
                {item.word}
              </span>
              {item.breakAfter ? <br /> : " "}
            </span>
          );
        })}
      </p>
    </section>
  );
}
