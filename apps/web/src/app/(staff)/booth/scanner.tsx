"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { formatPeso, ID_TYPE_LABELS, type IdType } from "@barkode/shared";
import { Badge, Button, Card, Input, StatusBadge, Table, Td, Th, cn } from "@/components/ui";
import type { ActionResult } from "@/lib/actions";
import { boardPassengers, issueTickets, scanToken } from "./actions";
import type { ScanResponse } from "./types";

/**
 * The USB scanner types the QR payload and presses Enter, like a keyboard. The field keeps focus so staff
 * never click before scanning. Pasting a payload works the same way.
 */
export function Scanner() {
  const input = useRef<HTMLInputElement>(null);
  const [token, setToken] = useState("");
  // The code the shown result belongs to; the input clears for the next passenger while this stays.
  const [scanned, setScanned] = useState("");
  const [scan, setScan] = useState<ScanResponse | null>(null);
  const [done, setDone] = useState<ActionResult>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (!pending) input.current?.focus();
  }, [pending, scan]);

  const lookup = (value: string) =>
    start(async () => {
      setDone(null);
      setScanned(value);
      setScan(await scanToken(value));
    });

  const act = (fn: (id: string) => Promise<ActionResult>) =>
    start(async () => {
      const id = scan?.result?.reservation?.id;
      if (!id) return;
      const r = await fn(id);
      setDone(r);
      setScan(await scanToken(scanned));
      // Ready for the next passenger: clear the field once the action went through.
      if (r && "ok" in r) setToken("");
    });

  const result = scan?.result;
  const tone = !result ? "slate" : result.ok ? "ok" : "bad";

  return (
    <div className="flex flex-col gap-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = token.trim();
          if (value) lookup(value);
        }}
        className="flex gap-2"
      >
        <Input
          ref={input}
          value={token}
          onChange={(e) => setToken(e.target.value)}
          onFocus={(e) => e.target.select()}
          placeholder="Scan a reservation QR code…"
          aria-label="QR code"
          autoComplete="off"
          spellCheck={false}
          className="font-mono text-base"
        />
        <Button type="submit" disabled={pending}>{pending ? "Checking…" : "Check"}</Button>
      </form>

      {scan?.error && <p role="alert" className="text-sm text-red-700">{scan.error}</p>}

      {result && (
        <div
          role="status"
          className={cn(
            "rounded-lg border-2 p-4",
            tone === "ok" && "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40",
            tone === "bad" && "border-red-500 bg-red-50 dark:bg-red-950/40",
          )}
        >
          <p className="text-lg font-semibold">{result.message}</p>
          {scan?.trip && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{scan.trip}</p>}
          {result.reservation && (
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Reservation <span className="font-mono">{result.reservation.id.slice(0, 8)}</span> · <StatusBadge status={result.reservation.status} /> ·{" "}
              {result.reservation.source === "app" ? "App reservation" : "Walk-in"}
            </p>
          )}
          {result.reservation && !result.reservation.payload_total_matches && (
            <p className="mt-2 text-sm text-amber-800">
              The passenger&apos;s QR code is older than the reservation (details changed since). The amounts below are current.
            </p>
          )}
        </div>
      )}

      {result?.tickets && result.tickets.length > 0 && (
        <Card title={`${result.tickets.length} passenger${result.tickets.length === 1 ? "" : "s"}`} description="Check each physical ID against the photo on file.">
          {/* Phones: one row per passenger so the fare and amount due never scroll out of view. */}
          <ul className="flex flex-col divide-y divide-slate-100 sm:hidden dark:divide-slate-800">
            {result.tickets.map((t) => (
              <li key={t.id} className="flex items-start gap-3 py-3">
                {t.id_photo_path && scan?.photos[t.id_photo_path] ? (
                  <a href={scan.photos[t.id_photo_path]} target="_blank" rel="noreferrer" className="shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                    <img src={scan.photos[t.id_photo_path]} alt={`ID of ${t.full_name}`} width={64} height={40} className="h-10 w-16 rounded border object-cover" />
                  </a>
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium break-words">{t.full_name}</p>
                    <p className="shrink-0 tabular-nums">{formatPeso(t.fare)}</p>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Age {t.age} · {t.class} · {t.discount_code === "regular" ? "Regular" : t.discount}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <StatusBadge status={t.status} />
                    {t.id_status && <StatusBadge status={t.id_status} />}
                  </div>
                </div>
              </li>
            ))}
            {result.services?.map((s, i) => (
              <li key={`s${i}`} className="flex justify-between gap-3 py-3 text-sm">
                <span>{s.name} × {s.quantity}{s.plate_number ? ` · ${s.plate_number}` : ""}</span>
                <span className="tabular-nums">{formatPeso(s.price * s.quantity)}</span>
              </li>
            ))}
          </ul>
          <div className="hidden sm:block">
          <Table>
            <thead>
              <tr><Th>Passenger</Th><Th>Age</Th><Th>Class</Th><Th>Fare type</Th><Th>ID on file</Th><Th className="text-right">Fare</Th><Th>Ticket</Th></tr>
            </thead>
            <tbody>
              {result.tickets.map((t) => (
                <tr key={t.id}>
                  <Td>
                    <div className="font-medium">{t.full_name}</div>
                    <div className="text-xs text-slate-500">{t.address}{t.contact_number ? ` · ${t.contact_number}` : ""}</div>
                  </Td>
                  <Td>{t.age}</Td>
                  <Td>{t.class}</Td>
                  <Td>{t.discount_code === "regular" ? "Regular" : <Badge tone="blue">{t.discount}</Badge>}</Td>
                  <Td>
                    {t.id_photo_path && scan?.photos[t.id_photo_path] ? (
                      <a href={scan.photos[t.id_photo_path]} target="_blank" rel="noreferrer" className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                        <img src={scan.photos[t.id_photo_path]} alt={`ID of ${t.full_name}`} width={80} height={48} className="h-12 w-20 rounded border object-cover" />
                        <span className="text-xs">
                          {t.verified_id_type ? ID_TYPE_LABELS[t.verified_id_type as IdType] : ""}
                          <br />
                          {t.id_status && <StatusBadge status={t.id_status} />}
                        </span>
                      </a>
                    ) : (
                      <span className="text-xs text-slate-500">{t.traveler_id ? "No photo yet" : "Walk-in"}</span>
                    )}
                  </Td>
                  <Td className="text-right tabular-nums">{formatPeso(t.fare)}</Td>
                  <Td><StatusBadge status={t.status} /></Td>
                </tr>
              ))}
              {result.services?.map((s, i) => (
                <tr key={`s${i}`}>
                  <Td colSpan={5}>
                    {s.name} × {s.quantity}
                    {s.plate_number ? ` · plate ${s.plate_number}` : ""}
                  </Td>
                  <Td className="text-right tabular-nums">{formatPeso(s.price * s.quantity)}</Td>
                  <Td />
                </tr>
              ))}
            </tbody>
          </Table>
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
            <span className="font-semibold">Amount due</span>
            <span className="text-xl font-semibold tabular-nums">{formatPeso(result.reservation?.total ?? 0)}</span>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {result.action === "issue" && (
              <Button onClick={() => act(issueTickets)} disabled={pending}>
                Payment received: issue tickets
              </Button>
            )}
            {result.action === "board" && (
              <Button onClick={() => act(boardPassengers)} disabled={pending}>
                Board {result.tickets.filter((t) => t.status === "issued").length} passenger(s)
              </Button>
            )}
            {done && "ok" in done && <span className="text-sm text-emerald-700">{done.ok}</span>}
            {done && "error" in done && <span className="text-sm text-red-700">{done.error}</span>}
          </div>
        </Card>
      )}
    </div>
  );
}
