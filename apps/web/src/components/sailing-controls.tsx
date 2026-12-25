"use client";

import { useState, useTransition } from "react";
import { manilaDate } from "@barkode/shared";
import { delaySailing, markSailing } from "@/app/(staff)/manifests/actions";
import { ActionForm } from "@/components/action-form";
import { ConfirmButton } from "@/components/confirm-button";
import { Disclosure } from "@/components/disclosure";
import { Button, Field, Input } from "@/components/ui";
import type { ActionResult } from "@/lib/actions";

const manilaTime = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** What staff at the pier can say about one sailing: it's late, it left, it arrived. */
export function SailingControls({ tripId, name, status, departsAt, notBoarded }: {
  tripId: string;
  /** The sailing as staff know it, for screen readers. */
  name: string;
  status: string;
  departsAt: string;
  /** Paid passengers who haven't boarded: they become no-shows when it leaves. */
  notBoarded: number;
}) {
  const [result, setResult] = useState<ActionResult>(null);
  const [pending, start] = useTransition();
  // Read once on mount: the page is reloaded by every action.
  const [overdue] = useState(() => new Date(departsAt).getTime() <= Date.now());
  const mark = (step: "departed" | "arrived" | "undo") => start(async () => setResult(await markSailing(tripId, step)));
  if (!["scheduled", "boarding", "departed"].includes(status)) return null;

  return (
    <div role="group" aria-label={`Update ${name}`} className="no-print flex flex-wrap items-start gap-2 has-[details[open]]:w-full">
      {(status === "boarding" || (status === "scheduled" && overdue)) && (
        <ConfirmButton
          variant="primary"
          onConfirm={() => mark("departed")}
          confirmLabel={notBoarded ? `Confirm: ${notBoarded} no-show${notBoarded === 1 ? "" : "s"}` : "Confirm departed"}
        >
          Departed
        </ConfirmButton>
      )}
      {status === "departed" && (
        <>
          <ConfirmButton variant="primary" onConfirm={() => mark("arrived")} confirmLabel="Confirm arrived">Arrived</ConfirmButton>
          <Button variant="ghost" disabled={pending} onClick={() => mark("undo")}>Undo departed</Button>
        </>
      )}
      {status !== "departed" && (
        <Disclosure label="Delay" icon="edit" className="open:w-full">
          <ActionForm action={delaySailing} resetOnSuccess={false}>
            <input type="hidden" name="trip_id" value={tripId} />
            <div className="flex flex-wrap items-end gap-3">
              <Field label="New date"><Input type="date" name="date" defaultValue={manilaDate(new Date(departsAt))} required className="w-auto" /></Field>
              <Field label="New time (PHT)"><Input type="time" name="time" defaultValue={manilaTime(departsAt)} required className="w-auto" /></Field>
              <Button type="submit">Save new time</Button>
            </div>
            <p className="text-xs text-muted">Passengers aren&apos;t sent a message. The app shows the new time when they open it.</p>
          </ActionForm>
        </Disclosure>
      )}
      {result && "error" in result && <p role="alert" className="w-full text-sm text-bad">{result.error}</p>}
    </div>
  );
}
