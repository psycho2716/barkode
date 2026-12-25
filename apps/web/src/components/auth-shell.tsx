import type { ReactNode } from "react";
import { BrandMark, Wordmark } from "@/components/brand";
import { Sun, Swell } from "@/components/sea";

const steps = [
  ["Reserve", "Passengers book seats and vehicle space in the barKode app and get one signed QR code."],
  ["Check in", "The booth scans the code, takes payment and issues the tickets."],
  ["Board", "A second scan at the gangway boards the group. The manifest updates as it happens."],
] as const;

/** Sign-in, registration and password pages: product panel on the left (large screens), form on the right. */
export function AuthShell({ title, description, children, footer, wide }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-full flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-brand text-on-brand lg:flex">
        <Sun className="absolute -top-16 -right-14 size-64" />
        <div className="relative flex items-center gap-3 px-10 pt-10">
          <BrandMark className="size-10 rounded-[10px] ring-1 ring-white/40" />
          <Wordmark className="text-3xl text-on-brand [&>span]:text-on-brand" />
        </div>
        <div className="relative max-w-lg px-10 py-8">
          <h2 className="font-display text-5xl leading-none text-balance">Ticketing and boarding for Philippine ferry lines.</h2>
          <ol className="mt-8 flex flex-col gap-5">
            {steps.map(([name, text], i) => (
              <li key={name} className="grid grid-cols-[2.5rem_1fr] gap-3">
                <span className="font-display text-2xl leading-none text-on-brand-muted">{String(i + 1).padStart(2, "0")}</span>
                <span>
                  <span className="block font-bold">{name}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-on-brand-muted">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="relative">
          <Swell below="var(--brand-soft)" className="h-12" />
          <p className="bg-brand-soft px-10 pt-2 pb-8 text-xs text-ink-2">Seat counts are enforced in the database, so a trip can never be oversold.</p>
        </div>
      </aside>

      <main className="flex flex-1 flex-col lg:items-center lg:justify-center">
        <div className="relative overflow-hidden bg-brand lg:hidden">
          <Sun className="absolute -top-9 -right-7 size-32" />
          <div className="relative flex items-center gap-2.5 px-4 pt-5">
            <BrandMark className="size-9 rounded-[9px] ring-1 ring-white/40" />
            <Wordmark className="text-3xl text-on-brand [&>span]:text-on-brand" />
          </div>
          <Swell className="relative mt-3 h-7" />
        </div>
        <div className="flex justify-center px-4 py-8 lg:w-full lg:py-16">
        <div className={wide ? "w-full max-w-xl" : "w-full max-w-sm"}>
          <h1 className="font-display text-4xl leading-none text-ink">{title}</h1>
          {description && <p className="mt-1.5 text-sm text-muted">{description}</p>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 border-t border-line pt-5 text-sm text-ink-2">{footer}</div>}
        </div>
        </div>
      </main>
    </div>
  );
}
