/** barKode's texture, as in the passenger app: three layers of water and a sun on the horizon. */

/** One swell of the sea, repeated across a 1600-wide strip. */
const swell = (y: number, rise: number, step: number) => {
  let d = `M0 ${y}`;
  for (let x = 0; x < 1600; x += step) d += ` q${step / 4} ${-rise} ${step / 2} 0 t${step / 2} 0`;
  return `${d} V30 H0 Z`;
};
const layers = [swell(12, 8, 80), swell(19, 7, 100), swell(26, 5, 50)] as const;

/** The strip is cut off rather than stretched, so the waves keep their shape at any width. */
export function Swell({ below = "var(--canvas)", className }: { below?: string; className?: string }) {
  return (
    <svg viewBox="0 0 1600 30" preserveAspectRatio="xMinYMax slice" aria-hidden className={`block w-full ${className ?? ""}`}>
      <path d={layers[0]} fill="var(--lagoon)" />
      <path d={layers[1]} fill="var(--shallows)" />
      <path d={layers[2]} fill={below} />
    </svg>
  );
}

export function Sun({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" aria-hidden className={`pointer-events-none ${className ?? ""}`}>
      <circle cx="60" cy="60" r="58" fill="#fff" fillOpacity="0.07" />
      <circle cx="60" cy="60" r="38" fill="#fff" fillOpacity="0.08" />
      <circle cx="60" cy="60" r="20" fill="var(--sunrise)" />
    </svg>
  );
}
