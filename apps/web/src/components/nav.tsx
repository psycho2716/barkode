"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapPin,
  BarChart3,
  Building2,
  CalendarClock,
  ClipboardList,
  Menu,
  Percent,
  Route,
  ScanLine,
  Ship,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn, focusRing } from "@/components/ui";

interface NavLink { href: string; label: string; icon: LucideIcon }

const staffLinks: NavLink[] = [
  { href: "/booth", label: "Booth", icon: ScanLine },
  { href: "/manifests", label: "Manifests", icon: ClipboardList },
];
const adminLinks: NavLink[] = [
  { href: "/admin", label: "Analytics", icon: BarChart3 },
  { href: "/admin/trips", label: "Schedules", icon: CalendarClock },
  { href: "/admin/routes", label: "Routes & fares", icon: Route },
  { href: "/admin/fleet", label: "Vessels & classes", icon: Ship },
  { href: "/admin/discounts", label: "Discounts", icon: Percent },
  { href: "/admin/accounts", label: "Accounts", icon: Users },
  { href: "/admin/branches", label: "Branches", icon: MapPin },
  { href: "/admin/company", label: "Company", icon: Building2 },
];

function isActive(path: string, href: string) {
  return href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`);
}

function NavLinks({ isAdmin, path }: { isAdmin: boolean; path: string }) {
  const groups = isAdmin
    ? [{ title: "Operations", links: staffLinks }, { title: "Management", links: adminLinks }]
    : [{ title: "Operations", links: staffLinks }];
  return (
    <>
      {groups.map((g) => (
        <div key={g.title} className="flex flex-col gap-0.5">
          <p className="px-3 pt-4 pb-1.5 text-[11px] font-medium tracking-wider text-muted uppercase">{g.title}</p>
          {g.links.map(({ href, label, icon: Icon }) => {
            const active = isActive(path, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex min-h-9 items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                  focusRing,
                  active ? "bg-brand-soft font-medium text-brand-ink" : "text-ink-2 hover:bg-surface-2 hover:text-ink",
                )}
              >
                {active && <span aria-hidden className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-brand" />}
                <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
                {label}
              </Link>
            );
          })}
        </div>
      ))}
    </>
  );
}

/** Sidebar navigation on large screens. */
export function SidebarNav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col px-3">
      <NavLinks isAdmin={isAdmin} path={path} />
    </nav>
  );
}

/** Below lg: a menu button in the top bar that opens the same links as a sheet. */
export function MobileNav({ isAdmin, footer }: { isAdmin: boolean; footer: React.ReactNode }) {
  const path = usePathname();
  const current = [...staffLinks, ...adminLinks].find((l) => isActive(path, l.href))?.label;
  return (
    <details key={path} className="group">
      <summary
        className={cn(
          "flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-md border border-line-strong px-3 py-1.5 text-sm font-medium text-ink [&::-webkit-details-marker]:hidden",
          focusRing,
        )}
      >
        <Menu aria-hidden className="size-4" strokeWidth={1.75} />
        {current ?? "Menu"}
      </summary>
      <div className="fixed inset-x-0 top-14 bottom-0 z-30 overflow-y-auto border-t border-line bg-surface pb-6">
        <nav aria-label="Main" className="flex flex-col px-3">
          <NavLinks isAdmin={isAdmin} path={path} />
        </nav>
        <div className="mt-4 border-t border-line pt-4">{footer}</div>
      </div>
    </details>
  );
}
