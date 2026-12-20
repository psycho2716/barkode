import Link from "next/link";
import { Nav } from "@/components/nav";
import { requireStaff } from "@/lib/auth";
import { signOut } from "../login/actions";

export default async function StaffLayout({ children }: LayoutProps<"/">) {
  const session = await requireStaff();
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="no-print border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight text-sea-700 dark:text-sea-100">
              {/* eslint-disable-next-line @next/next/no-img-element -- small static logo */}
              <img src="/logo.svg" alt="" className="h-8 w-8" />
              barKode
            </Link>
            <Nav isAdmin={session.profile.role === "admin"} />
          </div>
          <form action={signOut} className="flex items-center gap-3 text-sm text-slate-500">
            <span>
              {session.profile.full_name || session.email} · {session.profile.role}
            </span>
            <button className="rounded-md px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
