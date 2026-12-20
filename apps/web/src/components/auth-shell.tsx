import type { ReactNode } from "react";
import { BrandMark, Wordmark } from "@/components/brand";

const steps = [
  ["Reserve", "Passengers book seats and vehicle space in the barKode app and get one signed QR code."],
  ["Check in", "The booth scans the code, takes payment and issues the tickets."],
  ["Board", "A second scan at the gangway boards the group. The manifest updates as it happens."],
] as const;

/** Sign-in, registration and password pages: product panel on the left (large screens), form on the right. */
export function AuthShell({ title, description, children, footer, wide }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  return (
    <div className="flex min-h-full flex-1 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-navy px-10 py-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <BrandMark className="size-9 ring-1 ring-white/15 rounded-[9px]" />
          <Wordmark className="text-white [&>span]:text-[#9fc9ea]" />
        </div>
        <div className="max-w-md">
          <h2 className="text-[28px] leading-tight font-semibold tracking-tight">Ticketing and boarding for Philippine ferry lines.</h2>
          <ol className="mt-8 flex flex-col gap-5">
            {steps.map(([name, text], i) => (
              <li key={name} className="grid grid-cols-[2.5rem_1fr] gap-3">
                <span className="font-mono text-sm text-[#f3a46a]">{String(i + 1).padStart(2, "0")}</span>
                <span>
                  <span className="block font-medium">{name}</span>
                  <span className="mt-0.5 block text-sm leading-relaxed text-white/70">{text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <p className="border-t border-white/10 pt-5 text-xs text-white/60">Seat counts are enforced in the database, so a trip can never be oversold.</p>
      </aside>

      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-16">
        <div className={wide ? "w-full max-w-xl" : "w-full max-w-sm"}>
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <BrandMark className="size-8" />
            <Wordmark />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          {description && <p className="mt-1.5 text-sm text-muted">{description}</p>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-6 border-t border-line pt-5 text-sm text-ink-2">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
