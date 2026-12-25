import { delayNote, staffNote, type SailingTimes } from "@barkode/shared";

/** The delay, and what staff still need to say or have said, under a sailing. */
export function SailingNotes({ trip, now }: { trip: SailingTimes; now?: number }) {
  const delay = delayNote(trip);
  const note = now === undefined ? null : staffNote(trip, now);
  return (
    <>
      {delay && <span className="block text-sm font-semibold text-warn">{delay}</span>}
      {note && (
        // Times staff recorded belong on a printed manifest; reminders don't.
        <span className={`block text-xs font-medium ${note === "Confirm departure" ? "text-warn" : "text-muted"}${/^(Left|Arrived) at/.test(note) ? "" : " no-print"}`}>{note}</span>
      )}
    </>
  );
}
