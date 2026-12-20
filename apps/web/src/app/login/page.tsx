import { ActionForm } from "@/components/action-form";
import { Button, Field, Input } from "@/components/ui";
import { signIn } from "./actions";

export const metadata = { title: "Sign in · barKode" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { error } = await searchParams;
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static logo */}
          <img src="/logo.svg" alt="barKode logo" width={64} height={64} className="mx-auto mb-3 h-16 w-16" />
          <p className="text-3xl font-bold tracking-tight text-sea-700 dark:text-sea-100">barKode</p>
          <p className="mt-1 text-sm text-slate-500">Ferry staff dashboard</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {error === "staff" && (
            <p className="mb-4 text-sm text-amber-700">This dashboard is for ferry staff. Passengers use the Android app.</p>
          )}
          <ActionForm action={signIn} resetOnSuccess={false}>
            <Field label="Email">
              <Input name="email" type="email" autoComplete="username" required />
            </Field>
            <Field label="Password">
              <Input name="password" type="password" autoComplete="current-password" required />
            </Field>
            <Button type="submit">Sign in</Button>
          </ActionForm>
        </div>
        <p className="mt-4 text-center text-sm"><a href="/forgot-password" className="text-sea-700 hover:underline">Forgot password?</a></p>
        <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-400">
          Run a ferry line? <a href="/register" className="text-sea-700 hover:underline dark:text-sea-100">Register your company</a>
        </p>
        <p className="mt-2 text-center text-xs text-slate-500">Staff accounts are created by their company&rsquo;s admin.</p>
      </div>
    </main>
  );
}
