import { formatManila } from "@barkode/shared";
import { PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Scanner } from "./scanner";
import { WalkInForm } from "./walk-in";

export const metadata = { title: "Booth · barKode" };

export default async function BoothPage() {
  await requireStaff();
  const supabase = await createClient();
  const now = new Date();
  const until = new Date(now.getTime() + 36 * 3600 * 1000).toISOString();
  const [{ data: trips }, { data: classes }, { data: discounts }, { data: fares }, { data: services }] = await Promise.all([
    supabase
      .from("trips")
      .select("id, departs_at, route_id, route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name))")
      .in("status", ["scheduled", "boarding"])
      .gte("departs_at", now.toISOString())
      .lte("departs_at", until)
      .order("departs_at"),
    supabase.from("accommodation_classes").select("id, name").order("sort_order"),
    supabase.from("discount_types").select("id, name, percent, min_age").order("sort_order"),
    supabase.from("fares").select("route_id, class_id, price_centavos"),
    supabase.from("service_rates").select("id, name, route_id, price_centavos, needs_plate_number").eq("active", true),
  ]);
  return (
    <>
      <PageHeader title="Booth" description="Scan to check in (take payment and issue) and scan again at the gangway to board." />
      <div className="grid grid-cols-1 gap-6 [&>*]:min-w-0 xl:grid-cols-2">
        <Scanner />
        <WalkInForm
          trips={(trips ?? []).map((t) => ({ id: t.id, route_id: t.route_id, label: `${formatManila(t.departs_at)} · ${t.route?.origin?.name} → ${t.route?.destination?.name}` }))}
          classes={classes ?? []}
          discounts={(discounts ?? []).map((d) => ({ ...d, percent: Number(d.percent) }))}
          fares={fares ?? []}
          services={services ?? []}
        />
      </div>
    </>
  );
}
