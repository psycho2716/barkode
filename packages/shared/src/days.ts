/** Days of the week a sailing repeats on, ISO numbered: 1 = Monday, 7 = Sunday. */
export const WEEKDAYS = [
  [1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [7, "Sun"],
] as const;

/** "Every day", "Weekdays", "Weekends" or "Mon, Wed, Fri". */
export function daysLabel(days: readonly number[]): string {
  const set = WEEKDAYS.filter(([n]) => days.includes(n));
  const key = set.map(([n]) => n).join("");
  if (key === "1234567") return "Every day";
  if (key === "12345") return "Weekdays";
  if (key === "67") return "Weekends";
  return set.map(([, name]) => name).join(", ");
}
