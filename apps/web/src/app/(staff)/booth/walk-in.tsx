"use client";

import { useMemo, useState, useTransition } from "react";
import { applyDiscount, fareWithVehicle, formatPeso, freePassengerIndexes } from "@barkode/shared";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { createWalkIn } from "./actions";
import type { WalkInResponse } from "./types";

interface Trip { id: string; label: string; route_id: string; classIds: string[] }
interface Option { id: string; name: string }
interface Discount extends Option { percent: number; min_age: number | null }
interface Fare { route_id: string; class_id: string; price_centavos: number }
interface Service extends Option { route_id: string; price_centavos: number; needs_plate_number: boolean; needs_driver: boolean; free_passengers: number }

interface Pax { fullName: string; address: string; age: string; contactNumber: string; classId: string; discountTypeId: string }
interface Svc { serviceRateId: string; quantity: string; plateNumber: string; driver: string }

export function WalkInForm({ trips, classes, discounts, fares, services }: { trips: Trip[]; classes: Option[]; discounts: Discount[]; fares: Fare[]; services: Service[] }) {
  const regular = discounts.find((d) => d.percent === 0)?.id ?? discounts[0]?.id ?? "";
  const blank = (): Pax => ({ fullName: "", address: "", age: "", contactNumber: "", classId: classes[0]?.id ?? "", discountTypeId: regular });
  const [tripId, setTripId] = useState(trips[0]?.id ?? "");
  const [pax, setPax] = useState<Pax[]>([blank()]);
  const [svcs, setSvcs] = useState<Svc[]>([]);
  const [result, setResult] = useState<WalkInResponse | null>(null);
  const [pending, start] = useTransition();

  const trip = trips.find((t) => t.id === tripId);
  const routeServices = services.filter((s) => s.route_id === trip?.route_id);
  const fareOf = (classId: string) => fares.find((f) => f.route_id === trip?.route_id && f.class_id === classId)?.price_centavos;
  const rateOf = (s: Svc) => routeServices.find((r) => r.id === s.serviceRateId);
  // A vehicle is one line with one driver; cargo keeps its quantity.
  const lines = svcs.map((s) => ({
    ...s,
    quantity: rateOf(s)?.needs_driver ? 1 : Number(s.quantity) || 0,
    driver: rateOf(s)?.needs_driver && s.driver !== "" && Number(s.driver) < pax.length ? Number(s.driver) : undefined,
    freePassengers: rateOf(s)?.free_passengers ?? 0,
  }));
  const free = freePassengerIndexes(lines, pax.length);
  const sailing = (trip?.classIds ?? []).map(fareOf).filter((f): f is number => f !== undefined);
  const cheapest = sailing.length ? Math.min(...sailing) : undefined;
  const preview = useMemo(() => {
    let total = 0;
    pax.forEach((p, i) => {
      const base = fareOf(p.classId);
      if (base === undefined) return;
      const percent = discounts.find((x) => x.id === p.discountTypeId)?.percent ?? 0;
      const fare = applyDiscount(base, percent);
      total += free.has(i) && cheapest !== undefined ? fareWithVehicle(fare, cheapest, percent) : fare;
    });
    for (const s of svcs) total += (routeServices.find((r) => r.id === s.serviceRateId)?.price_centavos ?? 0) * (rateOf(s)?.needs_driver ? 1 : Number(s.quantity) || 0);
    return total;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pax, svcs, tripId]);

  const update = (i: number, patch: Partial<Pax>) => setPax((all) => all.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const submit = () =>
    start(async () => {
      const r = await createWalkIn({
        tripId,
        passengers: pax.map((p) => ({ ...p, age: Number(p.age), contactNumber: p.contactNumber.trim() || undefined })),
        services: lines.map((s) => ({ serviceRateId: s.serviceRateId, quantity: s.quantity, plateNumber: s.plateNumber.trim() || undefined, driver: s.driver })),
      });
      setResult(r);
      if (!r.error) {
        setPax([blank()]);
        setSvcs([]);
      }
    });

  if (!trips.length) return <Card title="Walk-in"><p className="text-sm text-muted">No open trips today or tomorrow.</p></Card>;

  return (
    <Card title="Walk-in passengers" description="For passengers without a QR code. Take payment first: walk-in tickets are issued at once.">
      <div className="flex flex-col gap-4">
        <Field label="Trip">
          <Select value={tripId} onChange={(e) => setTripId(e.target.value)}>
            {trips.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </Select>
        </Field>
        {pax.map((p, i) => (
          <fieldset key={i} className="grid grid-cols-2 gap-3 rounded-md border border-line p-3 sm:grid-cols-4">
            <legend className="px-1 text-xs font-medium text-muted">Passenger {i + 1}{free.has(i) ? " · free with vehicle" : ""}</legend>
            <Field label="Full name" className="col-span-2"><Input value={p.fullName} onChange={(e) => update(i, { fullName: e.target.value })} /></Field>
            <Field label="Address" className="col-span-2"><Input value={p.address} onChange={(e) => update(i, { address: e.target.value })} /></Field>
            <Field label="Age"><Input inputMode="numeric" value={p.age} onChange={(e) => update(i, { age: e.target.value })} /></Field>
            <Field label="Mobile"><Input value={p.contactNumber} placeholder="Optional" onChange={(e) => update(i, { contactNumber: e.target.value })} /></Field>
            <Field label="Class" className="col-span-2">
              <Select value={p.classId} onChange={(e) => update(i, { classId: e.target.value })}>
                {classes.filter((c) => fareOf(c.id) !== undefined).map((c) => <option key={c.id} value={c.id}>{c.name} · {formatPeso(fareOf(c.id)!)}</option>)}
              </Select>
            </Field>
            <Field label="Fare type" hint="Discounts: check the physical ID." className="col-span-2 sm:col-span-2">
              <Select value={p.discountTypeId} onChange={(e) => update(i, { discountTypeId: e.target.value })}>
                {discounts.map((d) => <option key={d.id} value={d.id}>{d.name}{d.percent ? ` (−${d.percent}%)` : ""}</option>)}
              </Select>
            </Field>
            <div className="flex items-end">
              {pax.length > 1 && (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setPax(pax.filter((_, j) => j !== i));
                    // Drivers are positions in the list, so they shift with it.
                    setSvcs(svcs.map((s) => ({ ...s, driver: s.driver === "" || Number(s.driver) === i ? "" : String(Number(s.driver) - (Number(s.driver) > i ? 1 : 0)) })));
                  }}
                >
                  Remove
                </Button>
              )}
            </div>
          </fieldset>
        ))}
        {svcs.map((s, i) => (
          <div key={`s${i}`} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Field label="Service">
              <Select value={s.serviceRateId} onChange={(e) => setSvcs(svcs.map((x, j) => (j === i ? { ...x, serviceRateId: e.target.value } : x)))}>
                {routeServices.map((r) => <option key={r.id} value={r.id}>{r.name} · {formatPeso(r.price_centavos)}</option>)}
              </Select>
            </Field>
            {rateOf(s)?.needs_driver ? (
              <Field label="Driver">
                <Select value={s.driver} onChange={(e) => setSvcs(svcs.map((x, j) => (j === i ? { ...x, driver: e.target.value } : x)))}>
                  <option value="">Choose the driver…</option>
                  {pax.map((p, k) => <option key={k} value={k}>Passenger {k + 1}{p.fullName ? `: ${p.fullName}` : ""}</option>)}
                </Select>
              </Field>
            ) : (
              <Field label="Quantity"><Input inputMode="numeric" value={s.quantity} onChange={(e) => setSvcs(svcs.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} /></Field>
            )}
            <Field label="Plate number"><Input value={s.plateNumber} onChange={(e) => setSvcs(svcs.map((x, j) => (j === i ? { ...x, plateNumber: e.target.value } : x)))} /></Field>
            <div className="flex items-end"><Button variant="ghost" onClick={() => setSvcs(svcs.filter((_, j) => j !== i))}>Remove</Button></div>
          </div>
        ))}
        {free.size > 0 && <p className="text-xs text-muted">Each vehicle&apos;s driver rides free; any other free place goes to the next passenger listed. An upgrade pays the difference.</p>}
        <div className="flex flex-wrap gap-2">
          {pax.length < 10 && <Button variant="secondary" onClick={() => setPax([...pax, blank()])}>Add passenger</Button>}
          {routeServices.length > 0 && (
            <Button variant="secondary" onClick={() => setSvcs([...svcs, { serviceRateId: routeServices[0]!.id, quantity: "1", plateNumber: "", driver: "" }])}>Add vehicle or cargo</Button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <p className="text-lg font-semibold">Total due: {formatPeso(preview)}</p>
          <Button onClick={submit} disabled={pending}>{pending ? "Saving…" : "Issue walk-in tickets"}</Button>
        </div>
        {result?.error && <p role="alert" className="text-sm text-bad">{result.error}</p>}
        {result?.reservationId && (
          <p role="status" className="text-sm text-ok">
            Issued {result.passengers} ticket(s), {formatPeso(result.total ?? 0)}. They are on the trip manifest.
          </p>
        )}
      </div>
    </Card>
  );
}
