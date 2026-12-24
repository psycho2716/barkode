import { ChevronDown, Pencil, Plus, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn, focusRing } from "@/components/ui";

const icons = { add: Plus, edit: Pencil, more: ChevronDown } satisfies Record<string, LucideIcon>;

/** A form or list kept closed until asked for, so pages lead with what's already there. */
export function Disclosure({ label, icon = "add", children, className, panelClassName }: {
  label: ReactNode; icon?: keyof typeof icons; children: ReactNode; className?: string; panelClassName?: string;
}) {
  const Icon = icons[icon];
  return (
    <details className={cn("group/disclosure min-w-0", className)}>
      <summary
        className={cn(
          "inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm font-medium text-ink-2 hover:bg-surface-2 hover:text-ink sm:min-h-10 [&::-webkit-details-marker]:hidden",
          focusRing,
        )}
      >
        <Icon aria-hidden className={cn("size-4", icon === "more" && "transition-transform group-open/disclosure:rotate-180")} strokeWidth={1.75} />
        {label}
      </summary>
      <div className={cn("mt-3", panelClassName)}>{children}</div>
    </details>
  );
}
