"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui";

const staffLinks = [
  { href: "/booth", label: "Booth" },
  { href: "/manifests", label: "Manifests" },
  { href: "/id-review", label: "ID review" },
];
const adminLinks = [
  { href: "/admin", label: "Analytics" },
  { href: "/admin/trips", label: "Schedules" },
  { href: "/admin/routes", label: "Routes & fares" },
  { href: "/admin/fleet", label: "Vessels & classes" },
  { href: "/admin/discounts", label: "Discounts" },
  { href: "/admin/accounts", label: "Accounts" },
];

export function Nav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  const links = isAdmin ? [...staffLinks, ...adminLinks] : staffLinks;
  return (
    <nav className="flex flex-wrap gap-1">
      {links.map((l) => {
        const active = l.href === "/admin" ? path === "/admin" : path === l.href || path.startsWith(`${l.href}/`);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium",
              active ? "bg-sea-700 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
            )}
          >
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
