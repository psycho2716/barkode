import { expect, test } from "@playwright/test";
import { SAMPLE_COMPANY_ID } from "@barkode/shared";
import { E2E_PASSWORD, serviceClient, signedInClient, users } from "./env";
import { passengerReservation, signIn } from "./helpers";

const count = async (table: "fares" | "service_rates" | "tickets", column: string, id: string) =>
  (await serviceClient().from(table).select("*", { count: "exact", head: true }).eq(column, id)).count;

test("an unused class deletes; anything with bookings is refused and nothing under it is lost", async ({ page }) => {
  const svc = serviceClient();
  const { trip, reservationId } = await passengerReservation(["Delete Check"]);
  const { data: route } = await svc
    .from("routes")
    .select("id, origin:ports!routes_origin_port_id_fkey(name), destination:ports!routes_destination_port_id_fkey(name)")
    .eq("id", trip.route_id)
    .single();
  const name = `Test class ${Date.now()}`;
  const fares = await count("fares", "route_id", route!.id);
  const services = await count("service_rates", "route_id", route!.id);

  await signIn(page, users.admin);
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/admin/fleet");
  await page.getByText("Add class").first().click();
  await page.getByLabel("Class name").fill(name);
  await page.getByRole("button", { name: "Add class" }).click();
  await page.getByRole("button", { name: `Delete the ${name} class` }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  // The question replaces the button at once, so wait on the database, not the page.
  await expect.poll(async () => (await svc.from("accommodation_classes").select("id").eq("name", name)).data?.length).toBe(0);
  await expect(page.getByRole("button", { name: `Delete the ${name} class` })).toHaveCount(0);

  await page.getByRole("button", { name: "Delete the Economy class" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "stays on record" })).toBeVisible();

  await page.goto(`/admin/routes?route=${route!.id}`);
  const short = (n: string) => n.replace(" Port", "");
  await page.getByRole("button", { name: `Delete ${short(route!.origin!.name)} → ${short(route!.destination!.name)}` }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "has trips or bookings" })).toBeVisible();

  expect(await count("fares", "route_id", route!.id)).toBe(fares);
  expect(await count("service_rates", "route_id", route!.id)).toBe(services);
  expect(await count("tickets", "reservation_id", reservationId)).toBe(1);
});

test("booth staff and another company's admin can't delete", async () => {
  const svc = serviceClient();
  const stamp = Date.now();
  const { data: vessel } = await svc.from("vessels").insert({ company_id: SAMPLE_COMPANY_ID, name: `Test vessel ${stamp}` }).select("id").single();
  const { data: company } = await svc.from("companies").insert({ name: `Test Rival ${stamp}`, contact_email: "barkode-test@example.com" }).select("id").single();
  const email = `barkode-test-rival-${stamp}@example.com`;
  const { data: rival } = await svc.auth.admin.createUser({ email, password: E2E_PASSWORD, email_confirm: true });
  await svc.from("profiles").update({ role: "admin", company_id: company!.id }).eq("id", rival.user!.id);

  for (const who of [users.staff, email]) {
    const client = await signedInClient(who);
    const { data } = await client.from("vessels").delete().eq("id", vessel!.id).select("id");
    expect(data ?? []).toHaveLength(0);
  }
  const { data: still } = await svc.from("vessels").select("id").eq("id", vessel!.id);
  expect(still).toHaveLength(1);

  const own = await signedInClient(users.admin);
  const { data: gone } = await own.from("vessels").delete().eq("id", vessel!.id).select("id");
  expect(gone).toHaveLength(1);
  await svc.auth.admin.deleteUser(rival.user!.id);
  await svc.from("companies").delete().eq("id", company!.id);
});
