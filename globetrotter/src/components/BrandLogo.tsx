import { useId } from "react";

interface BrandLogoProps {
  size?: number;
  withWordmark?: boolean;
  inverted?: boolean;
  className?: string;
}

/**
 * Official TripInside geometric brand mark:
 * A map-pin portal ("inside" every destination) crossed by a sweeping geodesic route arc
 * terminating in a warm terracotta-amber destination beacon.
 * Uses React useId() so multiple logos mounted on one page never collide on gradient IDs.
 */
export function BrandLogo({ size = 36, withWordmark = false, inverted = false, className = "" }: BrandLogoProps) {
  const uid = `ti-logo-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <span className={`inline-flex shrink-0 items-center gap-2.5 ${className}`.trim()}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 128 128"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_6px_14px_rgba(11,110,153,0.32)]"
      >
        <defs>
          <linearGradient id={`${uid}-bg`} x1="16" y1="8" x2="112" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0E88BD" />
            <stop offset="52%" stopColor="#09567B" />
            <stop offset="100%" stopColor="#06192B" />
          </linearGradient>
          <radialGradient id={`${uid}-glow`} cx="76%" cy="22%" r="58%">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${uid}-beacon`} x1="78" y1="22" x2="102" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FCD34D" />
            <stop offset="55%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#A8570E" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="128" height="128" rx="30" fill={`url(#${uid}-bg)`} />
        <rect x="0" y="0" width="128" height="128" rx="30" fill={`url(#${uid}-glow)`} />
        <rect x="2" y="2" width="124" height="124" rx="28" fill="none" stroke="#FFFFFF" strokeOpacity="0.18" strokeWidth="2" />
        <path
          d="M64 24c-19.33 0-35 15.32-35 34.22 0 21.86 24.42 42.18 32.3 48.16a4.5 4.5 0 0 0 5.4 0C74.58 100.4 99 80.08 99 58.22 99 39.32 83.33 24 64 24Z"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="8.5"
          strokeLinejoin="round"
        />
        <path d="M44 72 C 49 51, 64 40, 81 36" fill="none" stroke="#FFFFFF" strokeWidth="6.5" strokeLinecap="round" />
        <circle cx="44" cy="72" r="5" fill="#7DD3FC" />
        <path d="M52 80 C 60 66, 72 58, 84 55" fill="none" stroke="#7DD3FC" strokeOpacity="0.58" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="88" cy="34" r="11.5" fill={`url(#${uid}-beacon)`} stroke="#072136" strokeWidth="3.5" />
        <circle cx="88" cy="34" r="4" fill="#FFFDF9" />
      </svg>

      {withWordmark ? (
        <span
          translate="no"
          className={`font-display text-lg font-bold tracking-tight ${
            inverted ? "text-white" : "text-[#132230] dark:text-[#F5F2EC]"
          }`}
        >
          Trip<span className={inverted ? "text-sky-300" : "text-[#0B6E99] dark:text-sky-400"}>Inside</span>
        </span>
      ) : null}
    </span>
  );
}
