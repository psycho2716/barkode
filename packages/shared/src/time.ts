/** Philippine time helpers. Manila is UTC+8 all year (no daylight saving). */
import { DISPLAY_TIME_ZONE } from "./constants";

type Style = "datetime" | "date" | "time" | "weekday";

const formats: Record<Style, Intl.DateTimeFormatOptions> = {
  datetime: { dateStyle: "medium", timeStyle: "short" },
  date: { dateStyle: "medium" },
  time: { hour: "numeric", minute: "2-digit" },
  weekday: { weekday: "short", month: "short", day: "numeric" },
};

/** "Dec 24, 2026, 8:30 AM" in Manila time. */
export function formatManila(instant: string | Date, style: Style = "datetime"): string {
  return new Intl.DateTimeFormat("en-PH", { timeZone: DISPLAY_TIME_ZONE, ...formats[style] }).format(new Date(instant));
}

/** A Manila wall-clock date and time ("2026-12-24", "08:30") as a UTC ISO string. */
export function manilaLocalToUtcIso(date: string, time: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) throw new Error("Expected YYYY-MM-DD and HH:MM");
  const d = new Date(`${date}T${time}:00+08:00`);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date or time");
  return d.toISOString();
}

/** Start and end (exclusive) of a Manila calendar day, as UTC ISO strings. */
export function manilaDayRange(date: string): { from: string; to: string } {
  const from = manilaLocalToUtcIso(date, "00:00");
  const to = new Date(new Date(from).getTime() + 24 * 3600 * 1000).toISOString();
  return { from, to };
}

/** Format typed digits as YYYY-MM-DD while the person types ("19900115" -> "1990-01-15"). */
export function formatDateTyping(input: string): string {
  const d = input.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 4) return d;
  if (d.length <= 6) return `${d.slice(0, 4)}-${d.slice(4)}`;
  return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
}

/** The hour (0–23) in Asia/Manila. Manila has no daylight saving: UTC+8 all year. */
export function manilaHour(at: Date | number = Date.now()): number {
  return new Date(new Date(at).getTime() + 8 * 3_600_000).getUTCHours();
}

/** "Good morning" before noon, "Good afternoon" until 6 pm, then "Good evening", in Manila time. */
export function manilaGreeting(at: Date | number = Date.now()): string {
  const h = manilaHour(at);
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
