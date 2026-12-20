import { ResetForm } from "./reset-form";

export const metadata = { title: "Set a new password · barKode" };

export default function ResetPasswordPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- small static logo */}
          <img src="/logo.svg" alt="" width={48} height={48} className="mx-auto mb-3 h-12 w-12" />
          <h1 className="text-2xl font-semibold">Set a new password</h1>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <ResetForm />
        </div>
      </div>
    </main>
  );
}
