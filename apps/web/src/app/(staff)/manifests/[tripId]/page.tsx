import Link from "next/link";
import { notFound } from "next/navigation";
import { formatManila, formatPeso } from "@barkode/shared";
import { SailingControls } from "@/components/sailing-controls";
import { SailingNotes } from "@/components/sailing-notes";
import { Card, Empty, PageHeader, StatusBadge, Table, Td, Th } from "@/components/ui";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PrintButton } from "./print-button";

export const metadata = { title: "Manifest, barKode" };

export default async function ManifestPage({ params, searchParams }: PageProps<"/manifests/[tripId]">) {
  const { companyId } = await requireStaff();
  const { tripId } = await params;
  const { all } = await searchParams;
  const supabase = await createClient();
  const { data: trip } = await supabase
    .from("trips")
    .select("id, departs_at, status, original_departs_at, departed_at, arrived_at, vessel:vessels(name), route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name))")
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
      <div>
        <PageHeader
          eyebrow="Passenger manifest"
          title={`${trip.route?.origin?.name} → ${trip.route?.destination?.name}`}
          description={`${formatManila(trip.departs_at)}, ${trip.vessel?.name}, ${tickets?.length ?? 0} passengers`}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={trip.status} />
            <div><SailingNotes trip={trip} now={new Date().getTime()} /></div>
          </div>
          <div className="no-print flex gap-2">
            <a href={all ? "?" : "?all=1"} className="rounded-full px-3 py-2 text-sm font-medium text-brand-ink hover:underline">
              {all ? "Hide cancelled" : "Show cancelled"}
            </a>
            <PrintButton />
          </div>
        </div>
      </div>
      {trip.status === "cancelled" && (
        <p className="no-print rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">
          This sailing is cancelled. Paid bookings are under <Link href="/manifests" className="font-semibold underline">Refunds to give</Link>.
        </p>
      )}
      <SailingControls
        tripId={trip.id}
        name="this sailing"
        status={trip.status}
        departsAt={trip.departs_at}
        overdue={new Date(trip.departs_at).getTime() <= new Date().getTime()}
        notBoarded={tickets?.filter((t) => t.status === "issued").length ?? 0}
      />
      <Card>
        {!tickets?.length ? (
          <Empty>No passengers yet.</Empty>
        ) : (
          <>
          {/* Phones: one card per passenger, so no column hides off-screen. Print always uses the table. */}
          <ol className="flex flex-col divide-y divide-line xl:hidden print:hidden">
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
                  Age {t.age}, {t.class?.name}, {t.discount?.name}{t.free_with_vehicle ? ", Free with vehicle" : ""}, <span className="tnum">{formatPeso(t.fare_centavos)}</span>
                </p>
                <p className="text-xs break-words text-muted">
                  {t.address}
                  {t.contact_number ? `, ${t.contact_number}` : ""}, {t.reservation?.source === "walk_in" ? "Walk-in" : "App"}
                </p>
              </li>
            ))}
          </ol>
          <div className="hidden xl:block print:block">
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
                  <Td>{t.discount?.name}{t.free_with_vehicle ? ", Free with vehicle" : ""}</Td>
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
                {v.plate_number ? `, ${v.plate_number}` : ""}
                {v.driver_ticket_id ? `, Driver: ${tickets?.find((t) => t.id === v.driver_ticket_id)?.full_name ?? "not listed"}` : ""}
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-xs text-muted">Printed {formatManila(new Date())}. Contains personal information (RA 10173): keep it secure and dispose of it properly.</p>
    </div>
  );
}
