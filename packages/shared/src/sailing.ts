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

/** For staff: what needs their attention, or what was recorded. */
export function staffNote(trip: SailingTimes, now: number): string | null {
  switch (trip.status) {
    case "scheduled":
    case "boarding":
      return new Date(trip.departs_at).getTime() <= now ? "Confirm departure" : null;
    case "departed":
      return trip.departed_at ? `Left at ${formatManila(trip.departed_at, "time")}` : "Departure not confirmed";
    case "arrived":
      return trip.arrived_at ? `Arrived at ${formatManila(trip.arrived_at, "time")}` : "Arrival not confirmed";
    default:
      return null;
  }
}
