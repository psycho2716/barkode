import { formatManila, RESERVATION_CLOSE_MINUTES } from "@barkode/shared";
import { formatDuration } from "@/components/ticket";

/** "Book until 5:30 AM", or how long is left once that is near. */
export function bookingNote(departsAt: string, now: number): { text: string; urgent: boolean } {
  const closes = new Date(departsAt).getTime() - RESERVATION_CLOSE_MINUTES * 60_000;
  if (closes <= now) return { text: "Booking closed", urgent: false };
  if (closes - now < 2 * 60 * 60_000) return { text: `Booking closes in ${formatDuration(closes - now)}`, urgent: true };
  return { text: `Book until ${formatManila(new Date(closes).toISOString(), "time")}`, urgent: false };
}

/** "6:00 AM" as its two parts, so the hour can be large and AM/PM small. */
export function clockParts(iso: string): { time: string; half: string } {
  const [time = "", half = ""] = formatManila(iso, "time").split(/\s+/u);
  return { time, half };
}
