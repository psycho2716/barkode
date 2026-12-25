"use client";

import { Maximize } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Sun, Swell } from "@/components/sea";
import { Button, Field, Input } from "@/components/ui";
import { channelName, MAX_PASSENGERS, type CustomerField, type CustomerPassenger, type ToCustomer, type ToStaff } from "@/lib/customer-screen";

const FIELDS: { field: CustomerField; label: string; hint?: string; inputMode?: "numeric" | "tel"; type?: "tel"; wide?: boolean }[] = [
  { field: "fullName", label: "Full name", wide: true },
  { field: "address", label: "Address", wide: true },
  { field: "age", label: "Age", inputMode: "numeric" },
  { field: "contactNumber", label: "Mobile number", hint: "You can leave this empty.", inputMode: "tel", type: "tel" },
];

const onFullscreenChange = (changed: () => void) => {
  document.addEventListener("fullscreenchange", changed);
  return () => document.removeEventListener("fullscreenchange", changed);
};

async function goFullScreen() {
  await document.documentElement.requestFullscreen();
  // Chrome and Edge: browser shortcuts typed on the passenger's keyboard come to this page instead, and
  // leaving needs Esc held down.
  await (navigator as Navigator & { keyboard?: { lock?: () => Promise<void> } }).keyboard?.lock?.();
}

export function CustomerForm({ companyId, company }: { companyId: string; company: string }) {
  const [state, setState] = useState<Extract<ToCustomer, { type: "state" }> | null>(null);
  const [issued, setIssued] = useState<number | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const full = useSyncExternalStore(onFullscreenChange, () => !!document.fullscreenElement, () => false);

  useEffect(() => {
    const c = new BroadcastChannel(channelName(companyId));
    channel.current = c;
    let timer: ReturnType<typeof setTimeout> | undefined;
    c.onmessage = ({ data }: MessageEvent<ToCustomer>) => {
      if (data.type === "closed") return setState(null);
      if (data.type === "issued") {
        clearTimeout(timer);
        setIssued(data.passengers);
        timer = setTimeout(() => setIssued(null), 8000);
        return;
      }
      // Don't let an echo overwrite the box being typed in here: it can be a keystroke behind.
      const box = document.hasFocus() ? (document.activeElement as HTMLInputElement | null) : null;
      setState((old) => ({
        ...data,
        passengers: data.passengers.map((p) => {
          const mine = old?.passengers.find((o) => o.key === p.key);
          const field = box?.dataset.key === p.key ? (box.dataset.field as CustomerField) : null;
          return mine && field ? { ...p, [field]: mine[field] } : p;
        }),
      }));
    };
    c.postMessage({ type: "hello" } satisfies ToStaff);
    return () => { clearTimeout(timer); c.close(); };
  }, [companyId]);

  const send = (message: ToStaff) => channel.current?.postMessage(message);
  const edit = (p: CustomerPassenger, field: CustomerField, value: string) => {
    setIssued(null);
    setState((s) => s && { ...s, passengers: s.passengers.map((x) => (x.key === p.key ? { ...x, [field]: value } : x)) });
    send({ type: "edit", key: p.key, field, value });
  };

  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-2xl flex-col gap-6 px-5 py-8 text-lg">
      <header className="sea relative -mx-5 -mt-8 overflow-hidden bg-brand text-on-brand sm:mx-0 sm:mt-0 sm:rounded-t-2xl">
        <Sun className="absolute -top-9 -right-7 size-32" />
        <div className="relative flex flex-wrap items-end justify-between gap-3 px-5 pt-6">
        <div>
          <p className="text-base text-on-brand-muted">{company}</p>
          <h1 className="font-display text-5xl leading-none text-balance">Your details</h1>
        </div>
        {!full && (
          <Button type="button" variant="secondary" onClick={goFullScreen}>
            <Maximize aria-hidden className="size-4" strokeWidth={1.75} /> Full screen
          </Button>
        )}
        </div>
        <Swell className="relative mt-2 h-7" />
      </header>

      {issued !== null && (
        <p role="status" className="rounded-lg bg-ok-soft px-4 py-3 font-medium text-ok">
          Thank you. {issued} ticket{issued === 1 ? "" : "s"} issued.
        </p>
      )}

      {!state ? (
        <p role="status" className="text-muted">Waiting for the ticket booth…</p>
      ) : (
        <form autoComplete="off" onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-5">
          <p className="text-base text-ink-2">Type your details, or tell the staff and they will type them for you.</p>
          {state.passengers.map((p, i) => (
            <fieldset key={p.key} className="grid grid-cols-1 gap-4 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2">
              <legend className="px-1 text-base font-medium text-muted">Passenger {i + 1}</legend>
              {FIELDS.map((f) => (
                <Field key={f.field} label={f.label} hint={f.hint} className={f.wide ? "sm:col-span-2" : undefined}>
                  <Input
                    className="min-h-12 text-lg sm:text-lg"
                    name={f.field}
                    type={f.type}
                    inputMode={f.inputMode}
                    autoComplete="off"
                    spellCheck={false}
                    data-key={p.key}
                    data-field={f.field}
                    value={p[f.field]}
                    onChange={(e) => edit(p, f.field, e.target.value)}
                  />
                </Field>
              ))}
            </fieldset>
          ))}
          {state.passengers.length < MAX_PASSENGERS && (
            <Button type="button" variant="secondary" className="self-start" onClick={() => send({ type: "add" })}>Add another passenger</Button>
          )}
          <div className="rounded-2xl border-t-2 border-dashed border-sand-edge bg-sand px-4 py-3">
            <p className="text-base text-ink-2">{state.trip}</p>
            <p className="font-display text-5xl leading-none text-ink">Total to pay: {state.total}</p>
          </div>
        </form>
      )}
    </main>
  );
}
