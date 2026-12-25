"use client";

import { useState, useTransition } from "react";
import { markRefunded } from "@/app/(staff)/manifests/actions";
import { ConfirmButton } from "@/components/confirm-button";
import type { ActionResult } from "@/lib/actions";

/** Records that the booth handed the money back. */
export function RefundButton({ reservationId, amount }: { reservationId: string; amount: string }) {
  const [result, setResult] = useState<ActionResult>(null);
  const [, start] = useTransition();
  return (
    <div className="flex flex-col items-end gap-1">
      <ConfirmButton variant="secondary" confirmLabel={`Confirm: ${amount} given back`} onConfirm={() => start(async () => setResult(await markRefunded(reservationId)))}>
        Refunded
      </ConfirmButton>
      {result && "error" in result && <p role="alert" className="text-sm text-bad">{result.error}</p>}
    </div>
  );
}
