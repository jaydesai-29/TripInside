import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { isReducedMotionPreferred } from "../lib/utils";

interface ReelScene {
  src: string;
  alt: string;
  title: string;
  place: string;
  motionClass: string;
}

const REEL_SCENES: ReelScene[] = [
  {
    src: "/images/hero-atlas.jpg",
    alt: "Sunlit coastal cliffs meeting calm turquoise sea at golden hour",
    title: "Coastal Horizon",
    place: "Mediterranean Atlas",
    motionClass: "ti-cam-push",
  },
  {
    src: "/images/dest-udaipur.jpg",
    alt: "Marble palaces overlooking calm Lake Pichola in Udaipur at dusk",
    title: "Lake Pichola Dusk",
    place: "Udaipur, India",
    motionClass: "ti-cam-pan-left",
  },
  {
    src: "/images/dest-ladakh.jpg",
    alt: "Sapphire glacial lake framed by high Himalayan peaks in Leh-Ladakh",
    title: "High-Altitude Silence",
    place: "Leh-Ladakh, India",
    motionClass: "ti-cam-pan-right",
  },
  {
    src: "/images/dest-tokyo.jpg",
    alt: "Pagoda rising above golden hour light in historic Tokyo",
    title: "Temple & Twilight",
    place: "Tokyo, Japan",
    motionClass: "ti-cam-rise",
  },
  {
    src: "/images/dest-bali.jpg",
    alt: "Emerald morning mist over Tegallalang rice terraces in Ubud",
    title: "Emerald Terraces",
    place: "Ubud & Bali, Indonesia",
    motionClass: "ti-cam-push",
  },
];

const SCENE_DURATION_MS = 6200;

interface HeroReelProps {
  /** Ref forwarded to the parallax wrapper controlled by GSAP ScrollTrigger */
  wrapperRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * Cinema-grade looping aerial hero background with distinct per-scene camera moves,
 * 1.8s cross-fade dissolves, subtle sunlit bokeh particles, progress bars & pause/play control.
 * Zero video buffering, crisp high-DPI local assets, reduced-motion safe.
 */
export function HeroReel({ wrapperRef }: HeroReelProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(() => isReducedMotionPreferred());

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % REEL_SCENES.length);
    }, SCENE_DURATION_MS);
    return () => window.clearInterval(id);
  }, [paused]);

  const activeScene = REEL_SCENES[index];

  return (
    <>
      {/* Layered cinema frame stack with parallax wrapper */}
      <div
        ref={wrapperRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {REEL_SCENES.map((scene, idx) => {
          const isActive = idx === index;
          return (
            <img
              key={scene.src}
              src={scene.src}
              alt=""
              loading={idx === 0 ? "eager" : "lazy"}
              fetchPriority={idx === 0 ? "high" : "auto"}
              // 21st-review-disable-next-line motion-long-duration -- intentional cinema cross-fade dissolve
              className={`absolute inset-0 h-[114%] w-full object-cover object-center transition-opacity duration-[1600ms] ease-in-out ${
                isActive ? "opacity-95" : "opacity-0"
              } ${!paused && isActive ? scene.motionClass : ""}`}
            />
          );
        })}

        {/* Floating ambient sunlit dust / bokeh orbs (pure GPU CSS) */}
        {!paused ? (
          <div className="absolute inset-0 overflow-hidden">
            <span className="ti-bokeh ti-bokeh-1" />
            <span className="ti-bokeh ti-bokeh-2" />
            <span className="ti-bokeh ti-bokeh-3" />
          </div>
        ) : null}
      </div>

      {/* Minimal cinema film-strip scrubber & scene label */}
      <div className="pointer-events-none absolute inset-x-0 bottom-14 z-20 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="ti-glass-dark pointer-events-auto inline-flex max-w-full items-center gap-3 rounded-full px-3 py-1.5 text-[11px] text-white/95 shadow-lg">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play background reel" : "Pause background reel"}
            className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
          >
            {paused ? <Play className="h-3 w-3 translate-x-[0.5px]" aria-hidden="true" /> : <Pause className="h-3 w-3" aria-hidden="true" />}
          </button>

          <div className="hidden items-center gap-1.5 sm:flex" role="tablist" aria-label="Hero scenes">
            {REEL_SCENES.map((scene, idx) => {
              const isActive = idx === index;
              return (
                <button
                  key={scene.src}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Show scene ${idx + 1}: ${scene.place}`}
                  onClick={() => setIndex(idx)}
                  className="relative h-1.5 w-8 cursor-pointer overflow-hidden rounded-full bg-white/25"
                >
                  {isActive ? (
                    <span
                      key={`${index}-${paused ? "p" : "r"}`}
                      className={`absolute inset-y-0 left-0 rounded-full bg-amber-300 ${
                        paused ? "w-full" : "ti-reel-progress"
                      }`}
                    />
                  ) : idx < index ? (
                    <span className="absolute inset-0 rounded-full bg-white/60" />
                  ) : null}
                </button>
              );
            })}
          </div>

          <span className="truncate font-mono text-[10px] tracking-wide text-amber-200">
            {String(index + 1).padStart(2, "0")}/{String(REEL_SCENES.length).padStart(2, "0")}
          </span>
          <span className="truncate font-semibold text-white">{activeScene.title}</span>
          <span className="hidden truncate text-slate-300 md:inline">• {activeScene.place}</span>
        </div>
      </div>
    </>
  );
}
