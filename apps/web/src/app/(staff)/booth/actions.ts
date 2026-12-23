"use server";

import { revalidatePath } from "next/cache";
import { formatManila, walkInInput } from "@barkode/shared";
import { fail, ok, type ActionResult } from "@/lib/actions";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ScanResponse, ScanResult, WalkInResponse } from "./types";

/** Verify a scanned QR token and load the ID photos (short-lived signed links) for the passengers. */
export async function scanToken(token: string): Promise<ScanResponse> {
  await requireStaff();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("booth_scan", { p_token: token });
  if (error) return { result: null, photos: {}, error: error.message };
  const result = data as unknown as ScanResult;
  const paths = (result.tickets ?? []).map((t) => t.id_photo_path).filter((p): p is string => !!p);
  const photos: Record<string, string> = {};
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("id-photos").createSignedUrls(paths, 600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) photos[s.path] = s.signedUrl;
  }
  let trip: string | undefined;
  if (result.reservation) {
    const { data: t } = await supabase
      .from("trips")
      .select("departs_at, route:routes(origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)), vessel:vessels(name)")
      .eq("id", result.reservation.trip_id)
      .single();
    if (t) trip = `${t.route?.origin?.name} → ${t.route?.destination?.name} · ${formatManila(t.departs_at)} · ${t.vessel?.name}`;
  }
  return { result, photos, trip };
}

export async function issueTickets(reservationId: string): Promise<ActionResult> {
  await requireStaff();
  const { error } = await (await createClient()).rpc("issue_reservation", { p_reservation_id: reservationId });
  if (error) return fail(error);
  revalidatePath("/manifests");
  return ok("Paid: tickets issued and added to the manifest.");
}

export async function boardPassengers(reservationId: string): Promise<ActionResult> {
  await requireStaff();
  const { data, error } = await (await createClient()).rpc("board_reservation", { p_reservation_id: reservationId });
  if (error) return fail(error);
  revalidatePath("/manifests");
  return ok(`${data} passenger${data === 1 ? "" : "s"} boarded.`);
}

/** The ID didn't pass the staff's look: charge the regular fare (or undo a mistaken tap). */
export async function setDiscountRejected(ticketId: string, rejected: boolean): Promise<ActionResult> {
  await requireStaff();
  const { error } = await (await createClient()).rpc("set_ticket_discount_rejected", { p_ticket_id: ticketId, p_rejected: rejected });
  if (error) return fail(error);
  return ok(rejected ? "Regular fare applied." : "Discount restored.");
}

/** Walk-in: validated with the shared schema, then booked through the same seat check as the app. */
export async function createWalkIn(input: unknown): Promise<WalkInResponse> {
  await requireStaff();
  const parsed = walkInInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details." };
  const w = parsed.data;
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("create_walk_in", {
    p_trip_id: w.tripId,
    p_passengers: w.passengers.map((p) => ({
      full_name: p.fullName,
      address: p.address,
      age: p.age,
      contact_number: p.contactNumber ?? null,
      class_id: p.classId,
      discount_type_id: p.discountTypeId,
    })),
    p_services: w.services.map((s) => ({ service_rate_id: s.serviceRateId, quantity: s.quantity, plate_number: s.plateNumber ?? null })),
  });
  if (error) return { error: error.message };
  const { data: res } = await supabase.from("reservations").select("total_centavos").eq("id", id).single();
  revalidatePath("/manifests");
  return { reservationId: id, total: res?.total_centavos ?? 0, passengers: w.passengers.length };
}
