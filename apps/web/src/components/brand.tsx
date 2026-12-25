import Link from "next/link";
import { cn, focusRing } from "@/components/ui";

/** The barKode mark, "code sunrise": the ticket code rising like the sun over a ferry (see branding/). */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1024 1024" aria-hidden className={cn("shrink-0", className)}>
      <rect width="1024" height="1024" rx="224" fill="#0A6CD1" />
      <path fill="#FFC53D" fillRule="evenodd" d="M408 160h208a88 88 0 0 1 88 88v208a88 88 0 0 1-88 88H408a88 88 0 0 1-88-88V248a88 88 0 0 1 88-88zm36 80a44 44 0 0 0-44 44v136a44 44 0 0 0 44 44h136a44 44 0 0 0 44-44V284a44 44 0 0 0-44-44z"/>
      <rect x="464" y="304" width="96" height="96" rx="20" fill="#FFC53D"/>
      <path fill="#fff" d="M152 536h720c-16 116-92 192-208 192H360c-116 0-192-76-208-192z"/>
      <path fill="none" stroke="#fff" strokeWidth="60" strokeLinecap="round" d="M144 784c62 0 62 44 122 44s62-44 124-44 60 44 122 44 62-44 122-44 62 44 124 44 60-44 122-44"/>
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
