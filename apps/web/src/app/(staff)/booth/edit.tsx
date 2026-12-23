"use client";

import { useState, useTransition } from "react";
import { formatPeso, freePassengerSlots, MAX_PASSENGERS_PER_RESERVATION } from "@barkode/shared";
import { Button, Field, Input, Select } from "@/components/ui";
import { updateReservation } from "./actions";
import type { EditOptions, ScanResult } from "./types";

interface Pax { key: string; ticketId?: string; fullName: string; age: string; address: string; contactNumber: string; classId: string; discountTypeId: string; free: boolean }
/** `driver` is the key of a passenger, so it follows them when others are removed. */
interface Svc { id?: string; serviceRateId: string; quantity: string; plateNumber: string; driver: string }

/** Correct the scanned reservation before payment. The server reprices whatever changed. */
export function EditReservation({ result, options, onSaved, onCancel }: { result: ScanResult; options: EditOptions; onSaved: (message: string) => void; onCancel: () => void }) {
  const [pax, setPax] = useState<Pax[]>(() =>
    (result.tickets ?? []).map((t) => ({
      key: t.id, ticketId: t.id, fullName: t.full_name, age: String(t.age), address: t.address, contactNumber: t.contact_number ?? "",
      classId: t.class_id, discountTypeId: t.discount_type_id, free: t.free_with_vehicle,
    })),
  );
  const [svcs, setSvcs] = useState<Svc[]>(() =>
    (result.services ?? []).map((s) => ({
      id: s.id, serviceRateId: s.service_rate_id, quantity: String(s.quantity), plateNumber: s.plate_number ?? "",
      driver: result.tickets?.some((t) => t.id === s.driver_ticket_id) ? s.driver_ticket_id! : "",
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  const rateOf = (s: Svc) => options.services.find((r) => r.id === s.serviceRateId);
  const needsDriver = svcs.some((s) => rateOf(s)?.needsDriver && !pax.some((p) => p.key === s.driver));
  const slots = freePassengerSlots(
    svcs.map((s) => ({ freePassengers: options.services.find((r) => r.id === s.serviceRateId)?.freePassengers ?? 0, quantity: rateOf(s)?.needsDriver ? 1 : Number(s.quantity) || 0 })),
  );
  const used = pax.filter((p) => p.free).length;
  const update = (i: number, patch: Partial<Pax>) => setPax((all) => all.map((p, j) => (j === i ? { ...p, ...patch } : p)));
  const updateSvc = (i: number, patch: Partial<Svc>) => setSvcs((all) => all.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const offered = options.services.filter((s) => s.active);
  const regular = options.discounts.find((d) => d.percent === 0)?.id ?? options.discounts[0]?.id ?? "";

  const save = () =>
    start(async () => {
      setError(null);
      const r = await updateReservation(result.reservation!.id, {
        passengers: pax.map((p) => ({ ...p, age: p.age.trim() === "" ? undefined : Number(p.age) })),
        services: svcs.map((s) => {
          const vehicle = rateOf(s)?.needsDriver;
          const driver = pax.findIndex((p) => p.key === s.driver);
          return { ...s, quantity: vehicle ? 1 : Number(s.quantity), driver: vehicle && driver >= 0 ? driver : undefined };
        }),
      });
      if (r && "error" in r) setError(r.error);
      else onSaved(r?.ok ?? "Changes saved.");
    });

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <h3 className="text-sm font-semibold">Vehicles and cargo</h3>
      {svcs.length === 0 && <p className="text-sm text-muted">None on this reservation.</p>}
      {svcs.map((s, i) => (
        <div key={s.id ?? `new-${i}`} className="grid grid-cols-2 gap-3 sm:grid-cols-[2fr_1.5fr_1.5fr_auto]">
          <Field label="Service">
            <Select value={s.serviceRateId} onChange={(e) => updateSvc(i, { serviceRateId: e.target.value })}>
              {options.services.filter((r) => r.active || r.id === s.serviceRateId).map((r) => <option key={r.id} value={r.id}>{r.name} · {formatPeso(r.price)}</option>)}
            </Select>
          </Field>
          {rateOf(s)?.needsDriver ? (
            <Field label="Driver">
              <Select
                value={s.driver}
                onChange={(e) => {
                  updateSvc(i, { driver: e.target.value });
                  // The driver takes the vehicle's free place.
                  if ((rateOf(s)?.freePassengers ?? 0) > 0) setPax((all) => all.map((p) => (p.key === e.target.value ? { ...p, free: true } : p.key === s.driver ? { ...p, free: false } : p)));
                }}
              >
                <option value="">Choose the driver…</option>
                {pax.map((p, k) => <option key={p.key} value={p.key}>{p.fullName || `Passenger ${k + 1}`}</option>)}
              </Select>
            </Field>
          ) : (
            <Field label="Quantity"><Input type="number" min={1} max={20} value={s.quantity} onChange={(e) => updateSvc(i, { quantity: e.target.value })} /></Field>
          )}
          <Field label="Plate number"><Input value={s.plateNumber} autoCapitalize="characters" spellCheck={false} onChange={(e) => updateSvc(i, { plateNumber: e.target.value })} /></Field>
          <div className="flex items-end"><Button type="button" variant="ghost" onClick={() => setSvcs(svcs.filter((_, j) => j !== i))}>Remove</Button></div>
        </div>
      ))}
      {offered.length > 0 && svcs.length < 10 && (
        <Button type="button" variant="secondary" className="self-start" onClick={() => setSvcs([...svcs, { serviceRateId: offered[0]!.id, quantity: "1", plateNumber: "", driver: "" }])}>Add vehicle or cargo</Button>
      )}

      <h3 className="border-t border-line pt-4 text-sm font-semibold">Passengers</h3>
      <p className="text-sm text-muted" role="status">
        {slots > 0 ? `${used} of ${slots} free ${slots === 1 ? "place" : "places"} with the vehicle used. Tick who rides free.` : "No free places without a vehicle."}
      </p>
      {pax.map((p, i) => (
        <fieldset key={p.key} className="grid grid-cols-2 gap-3 rounded-md border border-line p-3 lg:grid-cols-4">
          <legend className="px-1 text-xs font-medium text-muted">Passenger {i + 1}</legend>
          <Field label="Full name" className="col-span-2"><Input value={p.fullName} onChange={(e) => update(i, { fullName: e.target.value })} /></Field>
          <Field label="Age"><Input inputMode="numeric" value={p.age} onChange={(e) => update(i, { age: e.target.value })} /></Field>
          <Field label="Mobile"><Input inputMode="tel" value={p.contactNumber} onChange={(e) => update(i, { contactNumber: e.target.value })} /></Field>
          <Field label="Address" className="col-span-2"><Input value={p.address} onChange={(e) => update(i, { address: e.target.value })} /></Field>
          <Field label="Class">
            <Select value={p.classId} onChange={(e) => update(i, { classId: e.target.value })}>
              {options.classes.map((c) => <option key={c.id} value={c.id}>{c.name} · {formatPeso(c.fare)} {c.seatsLeft > 0 ? "" : " · full"}</option>)}
            </Select>
          </Field>
          <Field label="Fare type">
            <Select value={p.discountTypeId} onChange={(e) => update(i, { discountTypeId: e.target.value })}>
              {options.discounts.map((d) => <option key={d.id} value={d.id}>{d.name}{d.percent ? ` (−${d.percent}%)` : ""}</option>)}
            </Select>
          </Field>
          <label className="col-span-2 flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4" checked={p.free} disabled={!p.free && used >= slots} onChange={(e) => update(i, { free: e.target.checked })} />
            Rides free with the vehicle
          </label>
          {pax.length > 1 && (
            <div className="col-span-2 flex justify-end">
              <Button type="button" variant="ghost" onClick={() => setPax(pax.filter((_, j) => j !== i))}>Remove passenger</Button>
            </div>
          )}
        </fieldset>
      ))}
      {pax.length < MAX_PASSENGERS_PER_RESERVATION && (
        <Button
          type="button"
          variant="secondary"
          className="self-start"
          onClick={() => setPax([...pax, { key: crypto.randomUUID(), fullName: "", age: "", address: "", contactNumber: "", classId: options.classes[0]?.id ?? "", discountTypeId: regular, free: false }])}
        >
          Add passenger
        </Button>
      )}

      {used > slots && <p role="alert" className="text-sm text-bad">These vehicles carry {slots} free. Untick {used - slots}.</p>}
      {needsDriver && <p className="text-sm text-warn">Choose who drives each vehicle.</p>}
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <div className="sticky bottom-0 -mx-4 -mb-4 flex flex-wrap gap-3 rounded-b-lg border-t border-line bg-surface px-4 py-3">
        <Button type="submit" disabled={saving || used > slots || needsDriver}>{saving ? "Saving…" : "Save changes"}</Button>
        <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>Discard</Button>
      </div>
    </form>
  );
}
