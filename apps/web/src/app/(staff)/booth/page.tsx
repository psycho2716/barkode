import { formatManila } from "@barkode/shared";
import { PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Scanner } from "./scanner";
import { BoothTabs } from "./tabs";
import { WalkInForm } from "./walk-in";

export const metadata = { title: "Booth, barKode" };

export default async function BoothPage() {
  const { companyId } = await requireStaff();
  const supabase = await createClient();
  const now = new Date();
  // Back far enough for a late ferry that is still boarding.
  const since = new Date(now.getTime() - 6 * 3600 * 1000).toISOString();
  const until = new Date(now.getTime() + 36 * 3600 * 1000).toISOString();
  const [{ data: trips }, { data: classes }, { data: discounts }, { data: fares }, { data: services }] = await Promise.all([
    supabase
      .from("trips")
      .select("id, departs_at, route_id, seats:trip_seat_counts(class_id), route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name))")
      .eq("company_id", companyId)
      .in("status", ["scheduled", "boarding"])
      .gte("departs_at", since)
      .lte("departs_at", until)
      .order("departs_at"),
    supabase.from("accommodation_classes").select("id, name").eq("company_id", companyId).order("sort_order"),
    supabase.from("discount_types").select("id, name, percent, min_age").eq("company_id", companyId).order("sort_order"),
    supabase.from("fares").select("route_id, class_id, price_centavos, route:routes!inner(company_id)").eq("route.company_id", companyId),
    supabase.from("service_rates").select("id, name, route_id, price_centavos, needs_plate_number, needs_driver, free_passengers, route:routes!inner(company_id)").eq("route.company_id", companyId).eq("active", true),
  ]);
  return (
    <>
      <PageHeader compact title="Booth" description="Scan to check in (take payment and issue) and scan again at the gangway to board." />
      <BoothTabs
        tabs={[
          { id: "scan", label: "Scan QR", panel: <Scanner /> },
          {
            id: "walk-in",
            label: "Walk-in",
            panel: (
                <WalkInForm
                companyId={companyId}
                  trips={(trips ?? []).map((t) => ({ id: t.id, route_id: t.route_id, classIds: t.seats.map((s) => s.class_id), label: `${formatManila(t.departs_at)}, ${t.route?.origin?.name} → ${t.route?.destination?.name}` }))}
                  classes={classes ?? []}
                  discounts={(discounts ?? []).map((d) => ({ ...d, percent: Number(d.percent) }))}
                  fares={(fares ?? []).map(({ route_id, class_id, price_centavos }) => ({ route_id, class_id, price_centavos }))}
                  services={(services ?? []).map(({ id, name, route_id, price_centavos, needs_plate_number, needs_driver, free_passengers }) => ({ id, name, route_id, price_centavos, needs_plate_number, needs_driver, free_passengers }))}
                />
            ),
          },
        ]}
      />
    </>
  );
}
