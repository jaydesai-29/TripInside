interface BorderBeamProps {
  className?: string;
}

/**
 * Magic UI-inspired traveling luminous border beam.
 * Uses pure CSS conic-gradient + mask-composite (compositor-friendly, zero JS loop).
 * Static / hidden under prefers-reduced-motion via global CSS.
 */
export function BorderBeam({ className = "" }: BorderBeamProps) {
  return (
    <div
      aria-hidden="true"
      className={`ti-border-beam pointer-events-none absolute inset-0 rounded-[inherit] ${className}`.trim()}
    />
  );
}
