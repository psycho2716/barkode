/** How full a sailing is, for the load line in the app and the dashboard. */

/** Where the load mark sits: past this share of seats taken the sailing is nearly full. */
export const LOAD_MARK = 0.8;

export type LoadState = "room" | "tight" | "full";

export function loadLine(taken: number, capacity: number): { left: number; share: number; state: LoadState } {
  const left = Math.max(0, capacity - taken);
  const share = capacity > 0 ? Math.max(0, Math.min(1, taken / capacity)) : 0;
  const state = left === 0 ? "full" : share >= LOAD_MARK ? "tight" : "room";
  return { left, share, state };
}
