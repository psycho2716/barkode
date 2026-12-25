"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/components/ui";

/** One job on screen at a time. Both panels stay mounted, so switching keeps what was typed or scanned. */
export function BoothTabs({ tabs }: { tabs: { id: string; label: string; panel: ReactNode }[] }) {
  const [active, setActive] = useState(tabs[0]!.id);
  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Booth" className="flex gap-1 border-b border-line">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={active === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={active === t.id ? 0 : -1}
            onClick={() => {
              setActive(t.id);
              // A USB scanner types into the focused field, so give it back (not on phones: no keyboard pop-up).
              if (window.matchMedia("(pointer: fine)").matches)
                requestAnimationFrame(() => document.querySelector<HTMLElement>(`#panel-${t.id} [data-autofocus]`)?.focus());
            }}
            onKeyDown={(e) => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              const to = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]!.id;
              setActive(to);
              document.getElementById(`tab-${to}`)?.focus();
            }}
            className={cn(
              "-mb-px min-h-11 cursor-pointer border-b-2 px-4 text-sm focus-visible:outline-2 focus-visible:outline-brand-ink max-sm:flex-1",
              active === t.id ? "border-brand font-bold text-brand-ink" : "border-transparent font-medium text-muted hover:text-ink",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={active !== t.id} className="min-w-0">
          {t.panel}
        </div>
      ))}
    </div>
  );
}
