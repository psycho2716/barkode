import Link from "next/link";
import { Nav } from "@/components/nav";
import { requireStaff } from "@/lib/auth";
import { signOut } from "../login/actions";

export default async function StaffLayout({ children }: LayoutProps<"/">) {
  const session = await requireStaff();
  const user = (
    <form action={signOut} className="flex items-center justify-between gap-3 px-1 text-sm text-slate-500">
      <span className="min-w-0 truncate">
        <span className="font-medium text-slate-700 dark:text-slate-200">{session.company.name}</span> · {session.profile.full_name || session.email} · {session.profile.role}
      </span>
      <button className="shrink-0 rounded-md px-2 py-1 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-sea-600 dark:hover:bg-slate-800">
        Sign out
      </button>
    </form>
  );
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow"
      >
        Skip to content
      </a>
      <header className="no-print border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-4">
            <Link href="/" className="flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight text-sea-700 dark:text-sea-100" translate="no">
              {/* eslint-disable-next-line @next/next/no-img-element -- small static logo */}
              <img src="/logo.svg" alt="" width={32} height={32} className="h-8 w-8" />
              barKode
            </Link>
            <Nav isAdmin={session.profile.role === "admin"} user={user} />
          </div>
          <div className="hidden lg:block">{user}</div>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl min-w-0 flex-1 overflow-x-hidden px-4 py-6">
        {children}
      </main>
    </div>
  );
}
