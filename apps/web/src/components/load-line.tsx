import { LOAD_MARK, loadLine, type LoadState } from "@barkode/shared";
import { useId } from "react";

/** A ferry's side view: flat stern, long deck, raked bow. */
const HULL = "M3 3 H300 L317 3 C312 14 303 23 288 23 H16 C8 23 3 17 3 11 Z";
const water: Record<LoadState, string> = { room: "var(--signal)", tight: "var(--buoy)", full: "var(--bad)" };

/**
 * How full a sailing is, drawn as a ferry filling from the stern, with a load mark where "nearly full"
 * starts. A picture only: the page states the same numbers in words next to it.
 */
export function LoadLine({ taken, capacity, className }: { taken: number; capacity: number; className?: string }) {
  const clip = useId();
  const { share, state } = loadLine(taken, capacity);
  return (
    <svg viewBox="0 0 320 26" aria-hidden className={`block ${className ?? ""}`}>
      <defs>
        <clipPath id={clip}>
          <path d={HULL} />
        </clipPath>
      </defs>
      <path d={HULL} fill="var(--surface-2)" />
      <g clipPath={`url(#${clip})`}>
        <rect width={320 * share} height="26" fill={water[state]} />
      </g>
      <path d={HULL} fill="none" stroke="var(--ink)" strokeWidth="2" />
      <circle cx={320 * LOAD_MARK} cy="13" r="5" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2" />
      <path d={`M${320 * LOAD_MARK - 9} 13h18`} stroke="var(--ink)" strokeWidth="2" />
    </svg>
  );
}
