import Link from "next/link";
import { cn, focusRing } from "@/components/ui";

/** The barKode mark: a ferry ("barko") drawn in QR modules, with a finder-square cabin (see branding/). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1024 1024" aria-hidden className={cn("shrink-0", className)}>
      <rect width="1024" height="1024" rx="224" fill="#0A6CD1" />
      <g fill="#fff">
        <rect x="406" y="295" width="64" height="64" rx="10" />
        <rect x="480" y="295" width="64" height="64" rx="10" />
        <rect x="554" y="295" width="64" height="64" rx="10" />
        <rect x="406" y="369" width="64" height="64" rx="10" />
        <rect x="554" y="369" width="64" height="64" rx="10" />
        <rect x="406" y="443" width="64" height="64" rx="10" />
        <rect x="480" y="443" width="64" height="64" rx="10" />
        <rect x="554" y="443" width="64" height="64" rx="10" />
        <rect x="110" y="517" width="64" height="64" rx="10" />
        <rect x="184" y="517" width="64" height="64" rx="10" />
        <rect x="258" y="517" width="64" height="64" rx="10" />
        <rect x="332" y="517" width="64" height="64" rx="10" />
        <rect x="406" y="517" width="64" height="64" rx="10" />
        <rect x="480" y="517" width="64" height="64" rx="10" />
        <rect x="554" y="517" width="64" height="64" rx="10" />
        <rect x="628" y="517" width="64" height="64" rx="10" />
        <rect x="702" y="517" width="64" height="64" rx="10" />
        <rect x="776" y="517" width="64" height="64" rx="10" />
        <rect x="850" y="517" width="64" height="64" rx="10" />
        <rect x="184" y="591" width="64" height="64" rx="10" />
        <rect x="258" y="591" width="64" height="64" rx="10" />
        <rect x="332" y="591" width="64" height="64" rx="10" />
        <rect x="406" y="591" width="64" height="64" rx="10" />
        <rect x="480" y="591" width="64" height="64" rx="10" />
        <rect x="554" y="591" width="64" height="64" rx="10" />
        <rect x="628" y="591" width="64" height="64" rx="10" />
        <rect x="702" y="591" width="64" height="64" rx="10" />
        <rect x="776" y="591" width="64" height="64" rx="10" />
        <rect x="850" y="591" width="64" height="64" rx="10" />
        <rect x="258" y="665" width="64" height="64" rx="10" />
        <rect x="332" y="665" width="64" height="64" rx="10" />
        <rect x="406" y="665" width="64" height="64" rx="10" />
        <rect x="480" y="665" width="64" height="64" rx="10" />
        <rect x="554" y="665" width="64" height="64" rx="10" />
        <rect x="628" y="665" width="64" height="64" rx="10" />
        <rect x="702" y="665" width="64" height="64" rx="10" />
        <rect x="776" y="665" width="64" height="64" rx="10" />
      </g>
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span translate="no" className={cn("text-[17px] font-semibold tracking-tight text-ink", className)}>
      bar<span className="text-brand-ink">Kode</span>
    </span>
  );
}

export function BrandLink() {
  return (
    <Link href="/" aria-label="barKode home" className={cn("flex items-center gap-2.5 rounded-md", focusRing)}>
      <BrandMark className="size-7" />
      <Wordmark />
    </Link>
  );
}
