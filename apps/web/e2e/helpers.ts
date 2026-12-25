import { expect, type Page } from "@playwright/test";
import { SAMPLE_COMPANY_ID } from "@barkode/shared";
import { E2E_PASSWORD, serviceClient, signedInClient, users } from "./env";

export async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** A trip at least two days out, so reservations don't expire mid-test. */
export async function upcomingTrip() {
  const { data } = await serviceClient()
    .from("trips")
    .select("id, route_id")
    .eq("status", "scheduled")
    .eq("company_id", SAMPLE_COMPANY_ID)
    .gt("departs_at", new Date(Date.now() + 2 * 86_400_000).toISOString())
    .order("departs_at")
    .limit(1)
    .single();
  expect(data).toBeTruthy();
  return data!;
}

/** The passenger books through the same RPCs the app uses and gets the signed QR token. */
export async function passengerReservation(names: string[], discountCode = "regular", on?: { id: string; route_id: string }) {
  const trip = on ?? (await upcomingTrip());
  const passenger = await signedInClient(users.passenger);
  const { data: me } = await passenger.auth.getUser();
  const svc = serviceClient();
  const { data: economy } = await svc.from("accommodation_classes").select("id").eq("name", "Economy").eq("company_id", SAMPLE_COMPANY_ID).single();
  const travelerIds: string[] = [];
  for (const name of names) {
    const { data, error } = await passenger
      .from("travelers")
      .insert({ account_id: me.user!.id, full_name: name, address: "Calapan City", birth_date: "1990-01-15", contact_number: "09171234567", discount_code: discountCode })
      .select("id")
      .single();
    if (error) throw error;
    travelerIds.push(data.id);
  }
  const { data: reservationId, error } = await passenger.rpc("create_reservation", {
    p_trip_id: trip.id,
    p_passengers: travelerIds.map((id) => ({ traveler_id: id, class_id: economy!.id })),
    p_services: [],
  });
  if (error) throw error;
  const { data: token, error: qrError } = await passenger.rpc("reservation_qr", { p_reservation_id: reservationId });
  if (qrError) throw qrError;
  return { trip, reservationId: reservationId as string, token: token as string, passenger, travelerIds, userId: me.user!.id };
}
