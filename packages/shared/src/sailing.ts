/** What to say about a sailing beyond its status: delays, and whether staff confirmed what the clock did. */
import { manilaDate } from "./fares";
import { formatManila } from "./time";

export interface SailingTimes {
  status: string;
  departs_at: string;
  /** The time first announced; set only while the sailing is delayed. */
  original_departs_at: string | null;
  departed_at?: string | null;
  arrived_at?: string | null;
}

/** "Delayed, was 12:00 PM" (with the date when the delay crosses midnight), or null. */
export function delayNote(trip: SailingTimes): string | null {
  const was = trip.original_departs_at;
  if (!was || trip.status === "cancelled") return null;
  const sameDay = manilaDate(new Date(was)) === manilaDate(new Date(trip.departs_at));
  return `Delayed, was ${formatManila(was, sameDay ? "time" : "datetime")}`;
}

/** Old sailings aren't worth chasing, and most predate these records. */
const recent = (trip: SailingTimes, now: number) => now - new Date(trip.departs_at).getTime() < 2 * 86_400_000;

/** For staff: what needs their attention, or what was recorded. */
export function staffNote(trip: SailingTimes, now: number): string | null {
  switch (trip.status) {
    case "scheduled":
    case "boarding":
      return new Date(trip.departs_at).getTime() <= now ? "Confirm departure" : null;
    case "departed":
      if (trip.departed_at) return `Left at ${formatManila(trip.departed_at, "time")}`;
      return recent(trip, now) ? "Departure not confirmed" : null;
    case "arrived":
      if (trip.arrived_at) return `Arrived at ${formatManila(trip.arrived_at, "time")}`;
      return recent(trip, now) ? "Arrival not confirmed" : null;
    default:
      return null;
  }
}
