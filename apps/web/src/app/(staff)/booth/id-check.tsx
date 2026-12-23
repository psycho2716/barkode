"use client";

import { RotateCcw, X } from "lucide-react";
import { formatPeso, ID_TYPE_LABELS, type IdType } from "@barkode/shared";
import { Button, cn } from "@/components/ui";
import type { ScanTicket } from "./types";

/**
 * The staff's ID check for one discounted passenger. The discount stands unless they say otherwise, so the
 * usual case needs no tap; a bad ID is one tap, and can be undone until payment.
 */
export function IdCheck({ ticket, photo, regularFare, canChange, disabled, onChange }: {
  ticket: ScanTicket;
  photo?: string;
  /** What this class costs without a discount, when it can be shown. */
  regularFare?: number;
  canChange: boolean;
  disabled: boolean;
  onChange: (rejected: boolean) => void;
}) {
  const rejected = ticket.discount_rejected;
  const idName = ticket.id_type ? ID_TYPE_LABELS[ticket.id_type as IdType] : "ID";
  const discount = rejected ? ticket.rejected_discount : ticket.discount;
  return (
    <div className={cn("flex basis-full flex-wrap items-center gap-3 rounded-lg border p-3", rejected ? "border-bad/40 bg-bad-soft" : "border-warn/40 bg-warn-soft")}>
      {photo ? (
        <a href={photo} target="_blank" rel="noreferrer" className="shrink-0 rounded focus-visible:outline-2 focus-visible:outline-brand-ink">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
          <img src={photo} alt={`Open the ID photo of ${ticket.full_name}`} width={112} height={72} className="h-18 w-28 rounded border border-line bg-surface object-cover" />
        </a>
      ) : null}
      <div className="min-w-0 flex-1 basis-44">
        <p className="text-sm font-semibold text-ink">{rejected ? "ID not valid: paying the regular fare" : `Check ${photo ? `the ${idName}` : "their physical ID"}`}</p>
        <p className="text-sm text-ink-2">
          {rejected ? (
            `${discount} discount removed.`
          ) : (
            <>
              {discount} fare <strong className="tnum">{formatPeso(ticket.fare)}</strong>
              {regularFare !== undefined && regularFare > ticket.fare ? <span className="tnum"> · regular {formatPeso(regularFare)}</span> : null}
              {photo ? null : " · no photo on file"}
            </>
          )}
        </p>
      </div>
      {canChange &&
        (rejected ? (
          <Button variant="secondary" className="max-sm:w-full" disabled={disabled} onClick={() => onChange(false)}>
            <RotateCcw aria-hidden="true" className="size-4" />
            Undo, restore {discount}
            <span className="sr-only"> for {ticket.full_name}</span>
          </Button>
        ) : (
          <Button variant="danger" className="max-sm:w-full" disabled={disabled} onClick={() => onChange(true)}>
            <X aria-hidden="true" className="size-4" />
            ID not valid
            <span className="sr-only"> for {ticket.full_name}</span>
          </Button>
        ))}
    </div>
  );
}
