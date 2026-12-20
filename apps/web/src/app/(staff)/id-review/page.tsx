import { formatManila, ID_TYPE_LABELS, type IdType } from "@barkode/shared";
import { ConfirmButton } from "@/components/confirm-button";
import { Button, Card, Empty, PageHeader, StatusBadge } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { reviewId } from "./actions";

export const metadata = { title: "ID review · barKode" };

export default async function IdReviewPage() {
  await requireStaff();
  const supabase = await createClient();
  const { data: queue } = await supabase
    .from("id_verifications")
    .select("id, id_type, id_photo_path, created_at, traveler:travelers(full_name, birth_date, address)")
    .eq("result", "needs_review")
    .order("created_at");
  const { data: recent } = await supabase
    .from("id_verifications")
    .select("id, id_type, result, reason, method, created_at, traveler:travelers(full_name)")
    .in("result", ["mismatch", "verified", "rejected"])
    .order("created_at", { ascending: false })
    .limit(15);
  const paths = (queue ?? []).map((q) => q.id_photo_path);
  const { data: signed } = paths.length ? await supabase.storage.from("id-photos").createSignedUrls(paths, 600) : { data: [] };
  const urlOf = (p: string) => signed?.find((s) => s.path === p)?.signedUrl ?? undefined;

  return (
    <>
      <PageHeader
        title="ID review"
        description="IDs the app couldn't read after two tries. Approve if the photo shows a valid ID matching the name and birth date; the traveler then gets any discount the ID supports."
      />
      {!queue?.length ? (
        <Empty>Nothing to review.</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {queue.map((q) => (
            <Card key={q.id} title={q.traveler?.full_name} description={`Born ${q.traveler?.birth_date ? formatManila(`${q.traveler.birth_date}T04:00:00Z`, "date") : "—"} · ${ID_TYPE_LABELS[q.id_type as IdType]}`}>
              {urlOf(q.id_photo_path) ? (
                <a href={urlOf(q.id_photo_path)} target="_blank" rel="noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                  <img src={urlOf(q.id_photo_path)} alt={`ID photo of ${q.traveler?.full_name}`} width={640} height={400} className="mb-3 h-auto max-h-64 w-full rounded-md border object-contain" />
                </a>
              ) : (
                <p className="mb-3 text-sm text-slate-500">Photo unavailable.</p>
              )}
              <p className="mb-3 text-xs text-slate-500">Submitted {formatManila(q.created_at)}</p>
              <div className="flex gap-2">
                <form action={reviewId.bind(null, q.id, true)}><Button>Approve</Button></form>
                <form action={reviewId.bind(null, q.id, false)}><ConfirmButton variant="secondary" confirmLabel="Confirm reject?">Reject</ConfirmButton></form>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Card title="Recent ID checks" className="mt-6">
        {!recent?.length ? <Empty>No ID checks yet.</Empty> : null}
        <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
          {recent?.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
              <StatusBadge status={r.result} />
              <span className="font-medium">{r.traveler?.full_name}</span>
              <span className="text-slate-500">{ID_TYPE_LABELS[r.id_type as IdType]} · {r.method === "automatic" ? "app" : "staff"} · {formatManila(r.created_at)}</span>
              {r.reason && <span className="w-full text-xs text-slate-500">{r.reason}</span>}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
