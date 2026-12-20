import Link from "next/link";
import { cn, focusRing } from "@/components/ui";

/** The barKode mark: barcode bars shaped like a ferry over a signal-orange waterline (see branding/). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1024 1024" aria-hidden className={cn("shrink-0", className)}>
      <rect width="1024" height="1024" rx="224" fill="#0A2F4A" />
      <clipPath id="bk-hull"><path d="M216 220 H808 V400 L712 672 H276 L216 576 Z" /></clipPath>
      <g fill="#fff" clipPath="url(#bk-hull)">
        <rect x="216" y="400" width="72" height="272" />
        <rect x="316" y="400" width="28" height="272" />
        <rect x="372" y="260" width="100" height="412" />
        <rect x="500" y="260" width="28" height="412" />
        <rect x="556" y="260" width="72" height="412" />
        <rect x="656" y="400" width="28" height="272" />
        <rect x="712" y="400" width="96" height="272" />
      </g>
      <rect x="216" y="720" width="592" height="44" rx="22" fill="#F08A3C" />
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
