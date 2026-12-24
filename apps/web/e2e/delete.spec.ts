import { expect, test } from "@playwright/test";
import { SAMPLE_COMPANY_ID } from "@barkode/shared";
import { PROVINCES } from "@barkode/shared/places";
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

test("an admin deletes an unused trip, rate, route and branch, and removes a staff member", async ({ page }) => {
  const svc = serviceClient();
  const stamp = Date.now();
  const must = async <T>(q: PromiseLike<{ data: T; error: unknown }>) => {
    const { data, error } = await q;
    if (error) throw error;
    return data as NonNullable<T>;
  };
  const port = async (n: string) => (await must(svc.from("ports").insert({ name: `Test ${n} ${stamp}` }).select("id").single())).id;
  const [origin, destination] = [await port("A"), await port("B")];
  const route = await must(svc.from("routes").insert({ company_id: SAMPLE_COMPANY_ID, origin_port_id: origin, destination_port_id: destination, duration_min: 60 }).select("id").single());
  const klass = await must(svc.from("accommodation_classes").select("id").eq("company_id", SAMPLE_COMPANY_ID).eq("name", "Economy").single());
  await must(svc.from("fares").insert({ route_id: route.id, class_id: klass.id, price_centavos: 10000 }));
  const rate = `Test rate ${stamp}`;
  await must(svc.from("service_rates").insert({ route_id: route.id, name: rate, price_centavos: 5000 }));
  const branchName = `Test branch ${stamp}`;
  const province = PROVINCES.find((p) => p.name === "Batangas")!;
  const town = { province, ...province.municipalities.find((m) => m.name === "Batangas City")! };
  const branch = await must(svc.from("company_branches").insert({ company_id: SAMPLE_COMPANY_ID, name: branchName, province_code: town.province.code, province: town.province.name, municipality_code: town.code, municipality: town.name, zip_code: "4200" }).select("id").single());
  await must(svc.from("branch_routes").insert({ branch_id: branch.id, route_id: route.id }));
  const vessel = await must(svc.from("vessels").select("id").eq("company_id", SAMPLE_COMPANY_ID).limit(1).single());
  const departs = new Date(Date.now() + 60 * 86_400_000);
  const trip = await must(svc.from("trips").insert({ company_id: SAMPLE_COMPANY_ID, route_id: route.id, vessel_id: vessel.id, departs_at: departs.toISOString() }).select("id").single());
  const fullName = `Leaving Staff ${stamp}`;
  const staff = await svc.auth.admin.createUser({ email: `barkode-test-leaving-${stamp}@example.com`, password: E2E_PASSWORD, email_confirm: true, user_metadata: { full_name: fullName } });
  const staffId = staff.data.user!.id;
  await must(svc.from("profiles").update({ role: "staff", company_id: SAMPLE_COMPANY_ID }).eq("id", staffId));

  const gone = (table: "trips" | "routes" | "company_branches", id: string) =>
    expect.poll(async () => (await svc.from(table).select("id").eq("id", id)).data?.length).toBe(0);
  const confirm = (name = "Delete") => page.getByRole("button", { name, exact: true }).click();
  await signIn(page, users.admin);
  await expect(page).toHaveURL(/\/admin$/);

  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(departs);
  await page.goto(`/admin/trips?date=${day}`);
  await page.getByRole("button", { name: new RegExp(`^Delete the .*Test A ${stamp}.*trip$`) }).click();
  await confirm();
  await gone("trips", trip.id);

  await page.goto(`/admin/routes?route=${route.id}`);
  await page.getByRole("button", { name: `Delete ${rate}` }).click();
  await confirm();
  await expect.poll(async () => (await svc.from("service_rates").select("id").eq("route_id", route.id)).data?.length).toBe(0);
  await page.getByRole("button", { name: `Delete Test A ${stamp} → Test B ${stamp}` }).click();
  await confirm();
  await gone("routes", route.id);

  await page.goto("/admin/branches");
  await page.getByRole("button", { name: `Delete ${branchName}` }).click();
  await confirm();
  await gone("company_branches", branch.id);

  await page.goto("/admin/accounts");
  await page.getByRole("button", { name: `Remove ${fullName}` }).click();
  await confirm("Remove from staff");
  await expect.poll(async () => (await svc.from("profiles").select("role, company_id").eq("id", staffId).single()).data).toEqual({ role: "passenger", company_id: null });

  await svc.auth.admin.deleteUser(staffId);
  await svc.from("ports").delete().in("id", [origin, destination]);
});
