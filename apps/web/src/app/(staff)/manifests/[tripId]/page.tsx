import { notFound } from "next/navigation";
import { formatManila, formatPeso } from "@barkode/shared";
import { Card, Empty, StatusBadge, Table, Td, Th } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PrintButton } from "./print-button";

export const metadata = { title: "Manifest · barKode" };

export default async function ManifestPage({ params, searchParams }: PageProps<"/manifests/[tripId]">) {
  const { companyId } = await requireStaff();
  const { tripId } = await params;
  const { all } = await searchParams;
  const supabase = await createClient();
  const { data: trip } = await supabase
    .from("trips")
    .select("id, departs_at, status, vessel:vessels(name), route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name))")
    .eq("id", tripId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (!trip) notFound();
  const statuses = all ? ["reserved", "issued", "boarded", "no_show", "cancelled"] : ["reserved", "issued", "boarded", "no_show"];
  const [{ data: tickets }, { data: services }] = await Promise.all([
    supabase
      .from("tickets")
      .select("id, full_name, address, age, contact_number, fare_centavos, free_with_vehicle, status, created_at, boarded_at, reservation_id, class:accommodation_classes(name), discount:discount_types(name, code), reservation:reservations(source)")
      .eq("trip_id", tripId)
      .in("status", statuses as ("reserved" | "issued" | "boarded" | "no_show" | "cancelled")[])
      .order("full_name"),
    supabase.from("reservation_services").select("name, quantity, plate_number, driver_ticket_id, reservation:reservations!inner(trip_id, status)").eq("reservation.trip_id", tripId),
  ]);
  const vehicles = (services ?? []).filter((s) => s.reservation && !["cancelled", "expired"].includes(s.reservation.status));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Passenger manifest</p>
          <h1 className="text-2xl font-semibold">
            {trip.route?.origin?.name} → {trip.route?.destination?.name}
          </h1>
          <p className="text-sm text-ink-2">
            {formatManila(trip.departs_at)} · {trip.vessel?.name} · <StatusBadge status={trip.status} /> · {tickets?.length ?? 0} passengers
          </p>
        </div>
        <div className="no-print flex gap-2">
          <a href={all ? "?" : "?all=1"} className="rounded-md px-3 py-2 text-sm text-brand-ink hover:underline">
            {all ? "Hide cancelled" : "Show cancelled"}
          </a>
          <PrintButton />
        </div>
      </div>
      <Card>
        {!tickets?.length ? (
          <Empty>No passengers yet.</Empty>
        ) : (
          <>
          {/* Phones: one card per passenger, so no column hides off-screen. Print always uses the table. */}
          <ol className="flex flex-col divide-y divide-line sm:hidden print:hidden">
            {tickets.map((t, i) => (
              <li key={t.id} className="flex flex-col gap-1 py-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 font-medium break-words">
                    <span className="mr-2 text-muted tnum">{i + 1}.</span>
                    {t.full_name}
                  </p>
                  <StatusBadge status={t.status} />
                </div>
                <p className="text-sm text-ink-2">
                  Age {t.age} · {t.class?.name} · {t.discount?.name}{t.free_with_vehicle ? " · Free with vehicle" : ""} · <span className="tnum">{formatPeso(t.fare_centavos)}</span>
                </p>
                <p className="text-xs break-words text-muted">
                  {t.address}
                  {t.contact_number ? ` · ${t.contact_number}` : ""} · {t.reservation?.source === "walk_in" ? "Walk-in" : "App"}
                </p>
              </li>
            ))}
          </ol>
          <div className="hidden sm:block print:block">
          <Table>
            <thead>
              <tr><Th>#</Th><Th>Full name</Th><Th>Age</Th><Th>Address</Th><Th>Contact</Th><Th>Class</Th><Th>Fare type</Th><Th className="text-right">Fare</Th><Th>Source</Th><Th>Status</Th></tr>
            </thead>
            <tbody>
              {tickets.map((t, i) => (
                <tr key={t.id}>
                  <Td className="tnum">{i + 1}</Td>
                  <Td className="font-medium">{t.full_name}</Td>
                  <Td className="tnum">{t.age}</Td>
                  <Td>{t.address}</Td>
                  <Td>{t.contact_number ?? ""}</Td>
                  <Td>{t.class?.name}</Td>
                  <Td>{t.discount?.name}{t.free_with_vehicle ? " · Free with vehicle" : ""}</Td>
                  <Td className="text-right tnum">{formatPeso(t.fare_centavos)}</Td>
                  <Td>{t.reservation?.source === "walk_in" ? "Walk-in" : "App"}</Td>
                  <Td><StatusBadge status={t.status} /></Td>
                </tr>
              ))}
            </tbody>
          </Table>
          </div>
          </>
        )}
      </Card>
      {vehicles.length > 0 && (
        <Card title="Vehicles and cargo">
          <ul className="text-sm">
            {vehicles.map((v, i) => (
              <li key={i}>
                {v.name} × {v.quantity}
                {v.plate_number ? ` · ${v.plate_number}` : ""}
                {v.driver_ticket_id ? ` · Driver: ${tickets?.find((t) => t.id === v.driver_ticket_id)?.full_name ?? "not listed"}` : ""}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-xs text-muted">Printed {formatManila(new Date())}. Contains personal information (RA 10173): keep it secure and dispose of it properly.</p>
    </div>
  );
}
