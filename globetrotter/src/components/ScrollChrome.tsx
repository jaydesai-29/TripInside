import { useEffect, useRef, useState } from "react";
import type Lenis from "lenis";
import { ArrowUp } from "lucide-react";
import { isReducedMotionPreferred } from "../lib/utils";

interface ScrollChromeProps {
  lenis?: Lenis | null;
}

/**
 * Hairline scroll-progress indicator + floating liquid-glass Back-to-Top button.
 * Lenis-synced with zero per-frame layout reads (maxScroll cached via ResizeObserver)
 * and direct GPU scaleX transform writes (zero React re-renders during scroll).
 */
export function ScrollChrome({ lenis }: ScrollChromeProps) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const maxScrollRef = useRef(0);
  const showTopRef = useRef(false);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const measure = () => {
      maxScrollRef.current = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
    };

    const applyProgress = (scrollY: number) => {
      const maxScroll = maxScrollRef.current;
      const p = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
      }
      const nextShow = scrollY > 420;
      if (nextShow !== showTopRef.current) {
        showTopRef.current = nextShow;
        setShowTop(nextShow);
      }
    };

    measure();
    applyProgress(lenis?.scroll ?? window.scrollY ?? 0);

    const ro = new ResizeObserver(measure);
    ro.observe(document.documentElement);
    window.addEventListener("resize", measure, { passive: true });

    if (lenis) {
      const onLenisScroll = ({ scroll }: { scroll: number }) => applyProgress(scroll);
      lenis.on("scroll", onLenisScroll);
      return () => {
        lenis.off("scroll", onLenisScroll);
        ro.disconnect();
        window.removeEventListener("resize", measure);
      };
    }

    const onNativeScroll = () => applyProgress(window.scrollY || 0);
    window.addEventListener("scroll", onNativeScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onNativeScroll);
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [lenis]);

  const scrollToTop = () => {
    if (lenis) {
      lenis.scrollTo(0);
    } else {
      window.scrollTo({
        top: 0,
        behavior: isReducedMotionPreferred() ? "auto" : "smooth",
      });
    }
  };

  return (
    <>
      <div
        ref={barRef}
        aria-hidden="true"
        className="no-print pointer-events-none fixed top-0 left-0 right-0 z-50 h-[3px] origin-left bg-[#0B6E99] dark:bg-[#38BDF8]"
        style={{ transform: "scaleX(0)" }}
      />

      {showTop ? (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Scroll to top"
          title="Back to top"
          className="ti-glass no-print fixed right-5 bottom-20 z-30 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-[#085476] shadow-md transition-transform duration-200 hover:-translate-y-0.5 hover:text-[#0F1D2B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6E99] dark:text-[#7DD3FC]"
        >
          <ArrowUp className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : null}
    </>
  );
}
