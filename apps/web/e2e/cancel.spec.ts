import { SAMPLE_COMPANY_ID } from "@barkode/shared";
import { expect, test } from "@playwright/test";
import { serviceClient, users } from "./env";
import { passengerReservation, signIn, upcomingTrip } from "./helpers";

test("cancelling a sailing refuses payment on an open booth screen and lists the refund", async ({ page, browser }) => {
  const svc = serviceClient();
  const like = await upcomingTrip();
  const { data: vessel } = await svc.from("vessels").select("id").eq("company_id", SAMPLE_COMPANY_ID).eq("name", "MV Sample Horizon").single();
  // Three weeks out, on an odd minute, clear of the seeded sailings and of earlier runs.
  const departs = new Date(Date.now() + 21 * 86_400_000 + Math.floor(Math.random() * 600) * 60_000);
  departs.setSeconds(0, 0);
  const { data: trip, error } = await svc.from("trips").insert({ company_id: SAMPLE_COMPANY_ID, route_id: like.route_id, vessel_id: vessel!.id, departs_at: departs.toISOString() }).select("id, route_id").single();
  expect(error).toBeNull();
  const paid = await passengerReservation(["Refund Due Test"], "regular", trip!);
  const unpaid = await passengerReservation(["Too Late Test"], "regular", trip!);

  // Staff take one payment, then have the unpaid passenger's code on screen.
  await signIn(page, users.staff);
  await expect(page).toHaveURL(/\/booth$/);
  const scan = async (token: string) => {
    await page.getByLabel("QR code").fill(token);
    await page.getByLabel("QR code").press("Enter");
  };
  const pay = page.getByRole("button", { name: "Payment received: issue tickets" }).first();
  await scan(paid.token);
  await pay.click();
  await expect(page.getByText("Paid: tickets issued")).toBeVisible();
  await page.getByRole("button", { name: "Next passenger" }).click();
  await scan(unpaid.token);
  await expect(pay).toBeVisible();

  // Meanwhile the admin cancels the sailing.
  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, users.admin);
  await expect(admin).toHaveURL(/\/admin$/);
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(departs);
  await admin.goto(`/admin/trips?date=${day}`);
  const row = admin.getByRole("listitem").filter({ has: admin.locator(`a[href="/manifests/${trip!.id}"]`) });
  await row.getByRole("button", { name: "Cancel trip" }).click();
  await row.getByRole("button", { name: "Confirm: 1 to refund, 1 unpaid to cancel" }).click();
  await expect(row).toContainText("1 refund to give");

  await pay.click();
  await expect(page.getByText(/Don.t take payment/)).toBeVisible();

  await page.goto("/manifests");
  const owed = page.getByRole("listitem").filter({ hasText: "Refund Due Test" }).filter({ hasText: paid.reservationId.slice(0, 8).toUpperCase() });
  await owed.getByRole("button", { name: "Refunded" }).click();
  await owed.getByRole("button", { name: /given back$/ }).click();
  await expect(owed).toHaveCount(0);
  const { data: r } = await svc.from("reservations").select("status, refunded_at").eq("id", paid.reservationId).single();
  expect(r?.status).toBe("cancelled");
  expect(r?.refunded_at).not.toBeNull();
  await admin.context().close();
});
