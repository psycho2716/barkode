"use client";

import { Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Button, cn } from "@/components/ui";
import type { ActionResult } from "@/lib/actions";

/**
 * Deletes something after a second, explicit step that names it and says what goes with it. The database
 * refuses anything with bookings behind it; that message is shown here.
 */
export function DeleteButton({ action, name, consequence, label = "Delete", verb = label, compact, className }: {
  action: () => Promise<ActionResult>;
  /** What is being deleted, as the person knows it. */
  name: string;
  consequence: string;
  label?: string;
  /** The confirming button, when the label is longer than a verb. */
  verb?: string;
  /** Icon only, for rows. */
  compact?: boolean;
  className?: string;
}) {
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<ActionResult>(null);
  const [pending, start] = useTransition();
  const error = result && "error" in result ? result.error : null;
  // Closing the question puts keyboard focus back on the button that opened it.
  const returnFocus = useRef(false);

  if (!asking)
    return (
      <Button
        ref={(el) => { if (el && returnFocus.current) { returnFocus.current = false; el.focus(); } }}
        type="button"
        variant="ghost"
        className={cn("min-h-11 text-bad hover:text-bad sm:min-h-9", compact ? "min-w-11 px-2 sm:min-w-9" : "px-3", className)}
        aria-label={`${label} ${name}`}
        title={`${label} ${name}`}
        onClick={() => { setResult(null); setAsking(true); }}
      >
        <Trash2 aria-hidden className="size-4" strokeWidth={1.75} />
        {!compact && label}
      </Button>
    );

  return (
    <div role="group" aria-label={`${label} ${name}?`} className="flex w-full basis-full flex-col gap-2 rounded-md border border-bad/30 bg-bad-soft px-3 py-2.5 text-left text-sm">
      <p className="text-ink"><strong className="font-semibold">{label} {name}?</strong> {consequence}</p>
      {error && <p role="alert" className="text-bad">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {!error && (
          <Button type="button" variant="danger" disabled={pending} onClick={() => start(async () => setResult(await action()))}>
            {pending ? "Working…" : verb}
          </Button>
        )}
        <Button type="button" variant="secondary" autoFocus onClick={() => { returnFocus.current = true; setAsking(false); }}>
          {error ? "Close" : "Keep it"}
        </Button>
      </div>
    </div>
  );
}
