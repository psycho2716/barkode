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
  { href: "/admin/company", label: "Company" },
];

function isActive(path: string, href: string) {
  return href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`);
}

function NavLinks({ isAdmin, path, vertical }: { isAdmin: boolean; path: string; vertical?: boolean }) {
  const groups = isAdmin ? [{ title: "Operations", links: staffLinks }, { title: "Admin", links: adminLinks }] : [{ title: "Operations", links: staffLinks }];
  return (
    <>
      {groups.map((g) => (
        <div key={g.title} className={cn(vertical ? "flex flex-col gap-1" : "contents")}>
          {vertical && <p className="px-3 pt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.title}</p>}
          {g.links.map((l) => {
            const active = isActive(path, l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sea-600",
                  active ? "bg-sea-700 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800",
                )}
              >
                {l.label}
              </Link>
            );
          })}
        </div>
      ))}
    </>
  );
}

/** Inline links on large screens; a compact "Menu" disclosure below that, so phones don't get four rows of links. */
export function Nav({ isAdmin, user }: { isAdmin: boolean; user: React.ReactNode }) {
  const path = usePathname();
  const current = [...staffLinks, ...adminLinks].find((l) => isActive(path, l.href))?.label;
  return (
    <>
      <nav aria-label="Main" className="hidden flex-wrap gap-1 lg:flex">
        <NavLinks isAdmin={isAdmin} path={path} />
      </nav>
      <details key={path} className="group relative lg:hidden">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium dark:border-slate-700 [&::-webkit-details-marker]:hidden">
          <span aria-hidden="true">☰</span> {current ?? "Menu"}
        </summary>
        <div className="fixed inset-x-4 top-16 z-20 flex flex-col sm:absolute sm:inset-x-auto sm:top-auto sm:left-0 sm:mt-2 sm:w-64 gap-1 rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-800 dark:bg-slate-900">
          <nav aria-label="Main" className="flex flex-col gap-1">
            <NavLinks isAdmin={isAdmin} path={path} vertical />
          </nav>
          <div className="mt-1 border-t border-slate-200 pt-2 dark:border-slate-800">{user}</div>
        </div>
      </details>
    </>
  );
}
