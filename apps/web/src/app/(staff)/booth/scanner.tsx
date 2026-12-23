"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { formatPeso, ID_TYPE_LABELS, type IdType } from "@barkode/shared";
import { Button, Card, Input, StatusBadge, cn } from "@/components/ui";
import type { ActionResult } from "@/lib/actions";
import { CameraScan } from "./camera";
import { EditReservation } from "./edit";
import { boardPassengers, issueTickets, scanToken, setDiscountRejected } from "./actions";
import type { ScanResponse, ScanTicket } from "./types";

/**
 * The USB scanner types the QR payload and presses Enter, like a keyboard. The field keeps focus so staff
 * never click before scanning. Pasting a payload works the same way.
 */
export function Scanner() {
  const input = useRef<HTMLInputElement>(null);
  const resultBox = useRef<HTMLDivElement>(null);
  const [token, setToken] = useState("");
  // The code the shown result belongs to; the input clears for the next passenger while this stays.
  const [scanned, setScanned] = useState("");
  const [scan, setScan] = useState<ScanResponse | null>(null);
  const [done, setDone] = useState<ActionResult>(null);
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  // Tickets were just issued here: the next job is the next passenger, not boarding this one.
  const [issued, setIssued] = useState(false);

  useEffect(() => {
    // Keep the field ready for a USB scanner, but don't pop up a phone's keyboard.
    if (!pending && !editing && window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, [pending, scan, editing]);

  const lookup = (value: string) =>
    start(async () => {
      setDone(null);
      setEditing(false);
      setIssued(false);
      setScanned(value);
      setScan(await scanToken(value));
    });

  // On a phone the result lands below the fold of the camera: bring it up.
  const found = scan?.result?.reservation?.id;
  useEffect(() => {
    if (found && window.matchMedia("(pointer: coarse)").matches) resultBox.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [found]);

  const next = () => {
    setScan(null);
    setDone(null);
    setToken("");
    setScanned("");
    setEditing(false);
    // The effect above refocuses the field on desktop; on a phone, go back up to the camera button.
    if (window.matchMedia("(pointer: coarse)").matches) window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const discounts = (scan?.result?.tickets ?? []).filter((t) => t.discount_code !== "regular").length;

  const act = (fn: (id: string) => Promise<ActionResult>) =>
    start(async () => {
      const id = scan?.result?.reservation?.id;
      if (!id) return;
      const r = await fn(id);
      setDone(r);
      setScan(await scanToken(scanned));
      // Ready for the next passenger: clear the field once the action went through.
      if (r && "ok" in r) {
        setToken("");
        if (fn === issueTickets) setIssued(true);
      }
    });

  const setRejected = (ticketId: string, rejected: boolean) =>
    start(async () => {
      setDone(await setDiscountRejected(ticketId, rejected));
      setScan(await scanToken(scanned));
    });

  const result = scan?.result;
  // One tap per discounted passenger, only before payment.
  const idButton = (t: ScanTicket) =>
    result?.action === "issue" && (t.discount_rejected || t.discount_code !== "regular") ? (
      <Button variant="secondary" className="px-2 py-1 text-xs" disabled={pending} onClick={() => setRejected(t.id, !t.discount_rejected)}>
        {t.discount_rejected ? `Undo: restore ${t.rejected_discount}` : "ID not valid: regular fare"}
        <span className="sr-only"> for {t.full_name}</span>
      </Button>
    ) : null;
  const tone = !result ? "slate" : result.ok ? "ok" : "bad";

  return (
    <div className="flex flex-col gap-4">
      <Card title="Check in and board" description="First scan: take payment and issue. Second scan, at the gangway: board.">
      <div className="flex flex-wrap items-start gap-2">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = token.trim();
          if (value) lookup(value);
        }}
        className="flex min-w-0 flex-1 basis-72 gap-2"
      >
        <Input
          ref={input}
          value={token}
          onChange={(e) => setToken(e.target.value)}
          onFocus={(e) => e.target.select()}
          placeholder="BK1.…"
          aria-label="QR code"
          data-autofocus
          autoComplete="off"
          spellCheck={false}
          className="font-mono text-base"
        />
        <Button type="submit" disabled={pending}>{pending ? "Checking…" : "Check"}</Button>
      </form>
      <CameraScan
        disabled={pending}
        onScan={(value) => {
          setToken(value);
          lookup(value);
        }}
      />
      </div>
      {!scan && <p className="mt-3 text-xs text-muted">USB scanner: just scan, the field is ready. Codes can also be typed or pasted.</p>}
      {scan?.error && <p role="alert" className="mt-3 rounded-md bg-bad-soft px-3 py-2 text-sm text-bad">{scan.error}</p>}
      </Card>

      {result && (
        <div ref={resultBox} className={cn("scroll-mt-4 rounded-lg border border-l-4 border-line bg-surface p-4", tone === "ok" && "border-l-ok bg-ok-soft", tone === "bad" && "border-l-bad bg-bad-soft")}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0" role="status">
              <p className="text-lg font-semibold">{result.message}</p>
              {scan?.trip && <p className="mt-1 text-sm text-ink-2">{scan.trip}</p>}
              {result.reservation && (
                <p className="mt-1 text-sm text-ink-2">
                  Reservation <span className="font-mono">{result.reservation.id.slice(0, 8)}</span> · <StatusBadge status={result.reservation.status} /> ·{" "}
                  {result.reservation.source === "app" ? "App reservation" : "Walk-in"}
                </p>
              )}
              {result.reservation && !result.reservation.payload_total_matches && !result.tickets?.some((t) => t.discount_rejected || t.edited) && (
                <p className="mt-2 text-sm text-warn">The passenger&apos;s QR code is older than the reservation (details changed since). The amounts below are current.</p>
              )}
            </div>
            {result.reservation && result.tickets && result.tickets.length > 0 && (
              <div className="flex flex-wrap items-center gap-4 max-sm:w-full">
                <p className="max-sm:w-full">
                  <span className="block text-xs text-muted">Amount due</span>
                  <span className="text-2xl font-semibold tnum">{formatPeso(result.reservation.total)}</span>
                  {result.action === "issue" && discounts > 0 && (
                    <span className="block text-xs font-medium text-warn">
                      {discounts} discount{discounts === 1 ? "" : "s"}: check {discounts === 1 ? "the ID" : "IDs"} below
                    </span>
                  )}
                </p>
                {result.action === "issue" && (
                  <Button onClick={() => act(issueTickets)} disabled={pending || editing} className="max-sm:w-full max-sm:justify-center">
                    Payment received: issue tickets
                  </Button>
                )}
                {result.action === "board" && (
                  <Button variant={issued ? "secondary" : "primary"} onClick={() => act(boardPassengers)} disabled={pending} className="max-sm:w-full max-sm:justify-center">
                    Board {result.tickets.filter((t) => t.status === "issued").length} passenger(s)
                  </Button>
                )}
              </div>
            )}
          </div>
          {!editing && (
            <Button variant={issued ? "primary" : "secondary"} onClick={next} disabled={pending} className="mt-3 max-sm:w-full">
              Next passenger
            </Button>
          )}
          {done && "ok" in done && <p role="status" className="mt-2 text-sm text-ok">{done.ok}</p>}
          {done && "error" in done && <p role="alert" className="mt-2 text-sm text-bad">{done.error}</p>}
        </div>
      )}

      {result?.tickets && result.tickets.length > 0 && (
        <Card
          title={editing ? "Edit reservation" : `${result.tickets.length} passenger${result.tickets.length === 1 ? "" : "s"}`}
          description={editing ? "Change only what is different. Payment waits until you save or discard." : "Look at the ID of anyone with a discount. If it isn't valid, charge the regular fare."}
          actions={
            !editing && result.action === "issue" && scan?.options ? (
              <Button variant="secondary" disabled={pending} onClick={() => { setDone(null); setEditing(true); }}>Edit details</Button>
            ) : null
          }
        >
          {editing && scan?.options ? (
            <EditReservation
              result={result}
              options={scan.options}
              onCancel={() => setEditing(false)}
              onSaved={(message) =>
                start(async () => {
                  setScan(await scanToken(scanned));
                  setEditing(false);
                  setDone({ ok: message, at: 0 });
                  requestAnimationFrame(() => resultBox.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
                })
              }
            />
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {result.tickets.map((t) => {
                const discounted = t.discount_code !== "regular";
                const photo = t.id_photo_path ? scan?.photos[t.id_photo_path] : undefined;
                return (
                  <li key={t.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3">
                    {photo ? (
                      <a href={photo} target="_blank" rel="noreferrer" className="shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                        <img src={photo} alt={`ID of ${t.full_name}`} width={80} height={48} className="h-12 w-20 rounded border object-cover" />
                      </a>
                    ) : null}
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="font-medium break-words">{t.full_name}</p>
                      <p className="text-sm text-ink-2">
                        Age {t.age} · {t.class} · {discounted ? <strong className="font-semibold">{t.discount}</strong> : "Regular"}
                        {t.free_with_vehicle ? " · Free with vehicle" : ""}
                      </p>
                      <p className="text-xs break-words text-muted">{t.address}{t.contact_number ? ` · ${t.contact_number}` : ""}</p>
                      {discounted && (
                        <p className="text-xs text-muted">{t.id_photo_path ? (t.id_type ? ID_TYPE_LABELS[t.id_type as IdType] : "ID photo on file") : "No photo: check the ID"}</p>
                      )}
                    </div>
                    <StatusBadge status={t.status} />
                    <p className="w-24 text-right font-medium tnum">{formatPeso(t.fare)}</p>
                    {(result.action === "issue" && (discounted || t.discount_rejected)) && <div className="flex basis-full justify-end sm:basis-auto">{idButton(t)}</div>}
                  </li>
                );
              })}
              {result.services?.map((s, i) => (
                <li key={`s${i}`} className="flex justify-between gap-3 py-3">
                  <span>{s.name} × {s.quantity}{s.plate_number ? ` · plate ${s.plate_number}` : ""}</span>
                  <span className="w-24 text-right font-medium tnum">{formatPeso(s.price * s.quantity)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
