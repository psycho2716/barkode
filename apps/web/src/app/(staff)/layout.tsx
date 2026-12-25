import { LogOut } from "lucide-react";
import { BrandLink } from "@/components/brand";
import { Swell } from "@/components/sea";
import { MobileNav, SidebarNav } from "@/components/nav";
import { focusRing, cn } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { signOut } from "../login/actions";

const roleLabel = { admin: "Admin", staff: "Booth staff", passenger: "Passenger" } as const;

export default async function StaffLayout({ children }: LayoutProps<"/">) {
  const session = await requireStaff();
  const isAdmin = session.profile.role === "admin";
  const name = session.profile.full_name || session.email;
  const account = (
    <div className="flex items-center justify-between gap-3 px-6">
      <div className="min-w-0 text-sm">
        <p className="truncate font-medium text-ink">{name}</p>
        <p className="truncate text-xs text-muted">{roleLabel[session.profile.role]}</p>
      </div>
      <form action={signOut}>
        <button
          aria-label="Sign out"
          title="Sign out"
          className={cn("inline-flex size-9 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-line hover:text-ink", focusRing)}
        >
          <LogOut aria-hidden className="size-4" strokeWidth={1.75} />
        </button>
      </form>
    </div>
  );
  const company = (
    <div className="px-6">
      <p className="text-[11px] font-medium tracking-wider text-muted uppercase">Company</p>
      <p className="mt-0.5 truncate text-sm font-medium text-ink" title={session.company.name}>{session.company.name}</p>
    </div>
  );

  return (
    <div className="min-h-full flex-1 lg:grid lg:grid-cols-[248px_minmax(0,1fr)] print:block">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:shadow"
      >
        Skip to content
      </a>

      <div className="no-print hidden border-r border-line bg-surface lg:block">
      <aside className="sticky top-0 flex h-dvh flex-col">
        <div className="flex h-14 items-center border-b border-line px-6">
          <BrandLink />
        </div>
        <div className="border-b border-line py-3">{company}</div>
        <div className="flex-1 overflow-y-auto pb-4">
          <SidebarNav isAdmin={isAdmin} />
        </div>
        <Swell below="var(--surface-2)" className="h-8 shrink-0" />
        <div className="bg-surface-2 py-3 [&>div]:pr-4">{account}</div>
      </aside>
      </div>

      <div className="flex min-w-0 flex-col">
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-line bg-surface px-4 lg:hidden">
          <BrandLink />
          <MobileNav
            isAdmin={isAdmin}
            footer={<div className="flex flex-col gap-4">{company}{account}</div>}
          />
        </header>
        <main id="main" className="mx-auto w-full max-w-[1200px] min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
