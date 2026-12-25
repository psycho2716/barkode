import type { ComponentProps, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { Sun, Swell } from "@/components/sea";

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

/** Shared focus ring: visible on keyboard focus only. */
export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink";

type Variant = "primary" | "secondary" | "danger" | "ghost";
const variants: Record<Variant, string> = {
  // Primary stands out: solid brand blue, semibold, a soft blue shadow. Secondary stays quiet.
  primary: "bg-brand font-semibold text-on-brand shadow-[0_2px_8px_-1px_rgb(10_108_209_/_0.35)] hover:bg-brand-hover hover:shadow-[0_4px_12px_-2px_rgb(10_108_209_/_0.45)] active:translate-y-px disabled:opacity-50 disabled:shadow-none",
  secondary: "border border-line bg-surface text-ink-2 hover:border-line-strong hover:bg-surface-2 hover:text-ink disabled:opacity-50",
  danger: "bg-bad-solid text-white hover:brightness-95 disabled:opacity-50",
  ghost: "text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-50",
};

export function Button({ variant = "primary", className, ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return (
    <button
      className={cn(
        "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-[color,background-color,box-shadow,transform] duration-150 disabled:cursor-not-allowed",
        focusRing,
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}

const field =
  "min-h-11 rounded-lg border border-line-strong bg-surface px-3 py-2 text-base text-ink sm:min-h-9 sm:text-sm placeholder:text-muted transition-colors focus:border-brand-ink focus:outline-none focus:ring-3 focus:ring-brand-ink/15 disabled:bg-surface-2 disabled:text-muted";

/** Full width unless the caller sets its own width (w-*). */
const width = (className?: string) => (className && /(^|\s)(min-)?w-/.test(className) ? "" : "w-full");

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(field, width(className), className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select className={cn(field, width(className), "pr-8", className)} {...props}>
      {children}
    </select>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5 text-sm", className)}>
      <span className="font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Card({ title, description, actions, children, className, flush }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cn("min-w-0 overflow-clip rounded-2xl border border-line bg-surface print:overflow-visible", className)}>
      {(title || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={flush ? "" : "p-4"}>{children}</div>
    </section>
  );
}

type Tone = "neutral" | "ok" | "warn" | "bad" | "info";
const tones: Record<Tone, { box: string; dot: string }> = {
  neutral: { box: "bg-surface-2 text-ink-2", dot: "bg-muted" },
  ok: { box: "bg-ok-soft text-ok", dot: "bg-ok" },
  warn: { box: "bg-warn-soft text-warn", dot: "bg-warn" },
  bad: { box: "bg-bad-soft text-bad", dot: "bg-bad" },
  info: { box: "bg-brand-soft text-brand-ink", dot: "bg-brand-ink" },
};

export function Badge({ tone = "neutral", dot, children }: { tone?: Tone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", tones[tone].box)}>
      {dot && <span aria-hidden className={cn("size-1.5 rounded-full", tones[tone].dot)} />}
      {children}
    </span>
  );
}

const statusTones: Record<string, Tone> = {
  reserved: "info", issued: "ok", boarded: "neutral", cancelled: "bad", no_show: "warn", expired: "warn", completed: "neutral",
  scheduled: "info", boarding: "ok", departed: "neutral", arrived: "neutral",
  pending: "warn", verified: "ok", mismatch: "bad", needs_review: "warn", rejected: "bad", unreadable: "warn",
  passenger: "neutral", staff: "info", admin: "ok",
};
const statusLabels: Record<string, string> = { no_show: "No-show", needs_review: "Needs review" };

export function StatusBadge({ status }: { status: string }) {
  const label = statusLabels[status] ?? status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, " ");
  return <Badge tone={statusTones[status] ?? "neutral"} dot>{label}</Badge>;
}

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className="relative -mx-4 overflow-x-auto print:overflow-visible first:-mt-4 last:-mb-4 [&_tbody:last-child_tr:last-child_td]:border-b-0">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  );
}
export function Th({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={cn("border-b border-line bg-surface-2/60 px-4 py-2 text-left text-xs font-medium whitespace-nowrap text-muted", className)} {...props} />;
}
export function Td({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("border-b border-line px-4 py-2.5 align-top", className)} {...props} />;
}

/**
 * The top of a dashboard page: a band of sea with the sun on the horizon, running down into the page.
 * `compact` keeps it short where the work below must stay on screen (the booth).
 */
export function PageHeader({ title, description, actions, eyebrow, compact }: { title: string; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode; compact?: boolean }) {
  return (
    <div className={cn("sea relative overflow-hidden rounded-t-2xl bg-brand text-on-brand", compact ? "mb-3" : "mb-5")}>
      <Sun className="absolute -top-9 -right-7 size-28" />
      <div className={cn("relative flex flex-wrap items-end justify-between gap-3 pr-20 pl-4 sm:pl-5", compact ? "pt-3" : "pt-5")}>
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-xs font-semibold text-on-brand-muted">{eyebrow}</p>}
          <h1 className={cn("font-display leading-none text-balance", compact ? "text-3xl" : "text-4xl")}>{title}</h1>
          {description && <p className={cn("mt-1.5 max-w-3xl text-sm text-on-brand-muted", compact && "max-sm:hidden")}>{description}</p>}
        </div>
        {actions}
      </div>
      <Swell className={cn("relative mt-1", compact ? "h-4" : "h-6")} />
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty overflow-hidden rounded-2xl border border-line bg-surface text-center text-sm text-muted">
      <p className="px-6 pt-7 pb-2">{children}</p>
      <Swell below="var(--surface-2)" className="h-5" />
    </div>
  );
}

/** A labelled figure for KPI strips: label on top, big tall number, optional note. */
export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="@container min-w-0 rounded-2xl border border-line bg-surface px-4 py-3">
      <p className="text-xs font-medium text-muted">{label}</p>
      {/* Sized to its tile, so a long peso figure still fits on a phone. */}
      <p className="mt-1 font-display text-[clamp(1.25rem,17cqi,2.25rem)] leading-none whitespace-nowrap text-ink">{value}</p>
      {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
    </div>
  );
}
