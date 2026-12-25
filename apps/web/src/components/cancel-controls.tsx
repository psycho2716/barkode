"use client";

import { useState, useTransition } from "react";
import { cancelSailing, restoreSailing } from "@/app/(staff)/admin/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { Button } from "@/components/ui";
import type { ActionResult } from "@/lib/actions";

/** Cancel a sailing, saying first what happens to its bookings, or call a cancellation off. */
export function CancelControls({ tripId, cancelled, paid, unpaid }: { tripId: string; cancelled: boolean; paid: number; unpaid: number }) {
  const [result, setResult] = useState<ActionResult>(null);
  const [pending, start] = useTransition();
  const effects = [paid && `${paid} to refund`, unpaid && `${unpaid} unpaid to cancel`].filter(Boolean).join(", ");
  const run = (action: typeof cancelSailing) => start(async () => setResult(await action(tripId)));
  return (
    <>
      {cancelled ? (
        <Button type="button" variant="ghost" className="min-h-11 px-2 sm:min-h-9" disabled={pending} onClick={() => run(restoreSailing)}>Restore</Button>
      ) : (
        <ConfirmButton variant="ghost" className="min-h-11 px-2 sm:min-h-9" confirmLabel={effects ? `Confirm: ${effects}` : "Confirm cancel?"} onConfirm={() => run(cancelSailing)}>
          Cancel trip
        </ConfirmButton>
      )}
      {result && "error" in result && <p role="alert" className="w-full text-right text-sm text-bad">{result.error}</p>}
    </>
  );
}
