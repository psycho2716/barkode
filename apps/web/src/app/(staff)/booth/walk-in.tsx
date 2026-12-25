"use client";

import { MonitorUp } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { applyDiscount, fareWithVehicle, formatPeso, freePassengerIndexes } from "@barkode/shared";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { channelName, MAX_PASSENGERS, type ToCustomer, type ToStaff } from "@/lib/customer-screen";
import { createWalkIn } from "./actions";
import type { WalkInResponse } from "./types";

interface Trip { id: string; label: string; route_id: string; classIds: string[] }
interface Option { id: string; name: string }
interface Discount extends Option { percent: number; min_age: number | null }
interface Fare { route_id: string; class_id: string; price_centavos: number }
interface Service extends Option { route_id: string; price_centavos: number; needs_plate_number: boolean; needs_driver: boolean; free_passengers: number }

interface Pax { key: string; fullName: string; address: string; age: string; contactNumber: string; classId: string; discountTypeId: string }
interface Svc { serviceRateId: string; quantity: string; plateNumber: string; driver: string }

/** Names a passenger row across the two windows, so edits land on the right one. */
const newKey = () => Math.random().toString(36).slice(2);

export function WalkInForm({ companyId, trips, classes, discounts, fares, services }: { companyId: string; trips: Trip[]; classes: Option[]; discounts: Discount[]; fares: Fare[]; services: Service[] }) {
  const regular = discounts.find((d) => d.percent === 0)?.id ?? discounts[0]?.id ?? "";
  const blank = (): Pax => ({ key: newKey(), fullName: "", address: "", age: "", contactNumber: "", classId: classes[0]?.id ?? "", discountTypeId: regular });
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

  // The customer screen (second monitor) mirrors these passengers and sends its typing back.
  const channel = useRef<BroadcastChannel | null>(null);
  const shared: ToCustomer = {
    type: "state",
    trip: trip?.label ?? "",
    total: formatPeso(preview),
    passengers: pax.map(({ key, fullName, address, age, contactNumber }) => ({ key, fullName, address, age, contactNumber })),
  };
  const latest = useRef({ shared, blank });
  useEffect(() => {
    const c = new BroadcastChannel(channelName(companyId));
    channel.current = c;
    c.onmessage = ({ data }: MessageEvent<ToStaff>) => {
      if (data.type === "hello") c.postMessage(latest.current.shared);
      else if (data.type === "add") setPax((all) => (all.length < MAX_PASSENGERS ? [...all, latest.current.blank()] : all));
      else setPax((all) => all.map((p) => (p.key === data.key ? { ...p, [data.field]: data.value } : p)));
    };
    const bye = () => c.postMessage({ type: "closed" } satisfies ToCustomer);
    window.addEventListener("pagehide", bye);
    return () => { window.removeEventListener("pagehide", bye); bye(); c.close(); };
  }, [companyId]);
  const snapshot = JSON.stringify(shared);
  useEffect(() => {
    latest.current = { shared, blank };
    channel.current?.postMessage(shared);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot]);

  const submit = () =>
    start(async () => {
      const r = await createWalkIn({
        tripId,
        passengers: pax.map((p) => ({ ...p, age: Number(p.age), contactNumber: p.contactNumber.trim() || undefined })),
        services: lines.map((s) => ({ serviceRateId: s.serviceRateId, quantity: s.quantity, plateNumber: s.plateNumber.trim() || undefined, driver: s.driver })),
      });
      setResult(r);
      if (!r.error) {
        channel.current?.postMessage({ type: "issued", passengers: r.passengers ?? pax.length } satisfies ToCustomer);
        setPax([blank()]);
        setSvcs([]);
      }
    });

  if (!trips.length) return <Card title="Walk-in"><p className="text-sm text-muted">No open trips today or tomorrow.</p></Card>;

  return (
    <Card title="Walk-in passengers" description="For passengers without a QR code. Take payment first: walk-in tickets are issued at once.">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 max-md:hidden">
          <Button type="button" variant="secondary" onClick={() => window.open("/customer-screen", "barkode-customer", "popup,width=900,height=900")}>
            <MonitorUp aria-hidden className="size-4" strokeWidth={1.75} /> Open customer screen
          </Button>
          <p className="min-w-0 flex-1 basis-56 text-xs text-muted">For a second monitor. Drag the window there, then press Full screen. The passenger and you can both type.</p>
        </div>
        <Field label="Trip">
          <Select value={tripId} onChange={(e) => setTripId(e.target.value)}>
            {trips.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </Select>
        </Field>
        {pax.map((p, i) => (
          <fieldset key={p.key} className="grid grid-cols-2 gap-3 rounded-xl border border-line p-3 sm:grid-cols-4">
            <legend className="px-1 text-xs font-medium text-muted">Passenger {i + 1}{free.has(i) ? ", free with vehicle" : ""}</legend>
            <Field label="Full name" className="col-span-2"><Input value={p.fullName} onChange={(e) => update(i, { fullName: e.target.value })} /></Field>
            <Field label="Address" className="col-span-2"><Input value={p.address} onChange={(e) => update(i, { address: e.target.value })} /></Field>
            <Field label="Age"><Input inputMode="numeric" value={p.age} onChange={(e) => update(i, { age: e.target.value })} /></Field>
            <Field label="Mobile"><Input value={p.contactNumber} placeholder="Optional" onChange={(e) => update(i, { contactNumber: e.target.value })} /></Field>
            <Field label="Class" className="col-span-2">
              <Select value={p.classId} onChange={(e) => update(i, { classId: e.target.value })}>
                {classes.filter((c) => fareOf(c.id) !== undefined).map((c) => <option key={c.id} value={c.id}>{c.name}, {formatPeso(fareOf(c.id)!)}</option>)}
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
                {routeServices.map((r) => <option key={r.id} value={r.id}>{r.name}, {formatPeso(r.price_centavos)}</option>)}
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
          {pax.length < MAX_PASSENGERS && <Button variant="secondary" onClick={() => setPax([...pax, blank()])}>Add passenger</Button>}
          {routeServices.length > 0 && (
            <Button variant="secondary" onClick={() => setSvcs([...svcs, { serviceRateId: routeServices[0]!.id, quantity: "1", plateNumber: "", driver: "" }])}>Add vehicle or cargo</Button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <p className="rounded-xl border-l-2 border-dashed border-sand-edge bg-sand px-4 py-2 font-display text-3xl leading-none text-ink">Total due: {formatPeso(preview)}</p>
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
