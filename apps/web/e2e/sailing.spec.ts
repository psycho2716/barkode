import { SAMPLE_COMPANY_ID } from "@barkode/shared";
import { expect, test } from "@playwright/test";
import { serviceClient, users } from "./env";
import { passengerReservation, signIn, upcomingTrip } from "./helpers";

const manila = (at: Date, options: Intl.DateTimeFormatOptions, locale = "en-CA") => new Intl.DateTimeFormat(locale, { timeZone: "Asia/Manila", ...options }).format(at);

test("booth staff delay a sailing, then mark it departed, take that back, and mark it arrived", async ({ page }) => {
  const svc = serviceClient();
  const like = await upcomingTrip();
  const { data: vessel } = await svc.from("vessels").select("id").eq("company_id", SAMPLE_COMPANY_ID).eq("name", "MV Sample Pearl").single();
  // Leaving in 45 minutes, so it is already boarding. An off-minute keeps it clear of the seeded sailings.
  const departs = new Date(Math.floor(Date.now() / 60_000) * 60_000 + 45 * 60_000);
  const { data: trip, error } = await svc
    .from("trips")
    .insert({ company_id: SAMPLE_COMPANY_ID, route_id: like.route_id, vessel_id: vessel!.id, departs_at: departs.toISOString(), status: "boarding" })
    .select("id, route_id")
    .single();
  expect(error).toBeNull();
  const r = await passengerReservation(["Late Ferry Test", "Second Late Test"], "regular", trip!);

  await signIn(page, users.staff);
  await expect(page).toHaveURL(/\/booth$/);
  await page.goto("/manifests");
  const row = page.getByRole("listitem").filter({ has: page.locator(`a[href="/manifests/${trip!.id}"]`) });

  const later = new Date(departs.getTime() + 10 * 60_000);
  await row.getByText("Delay", { exact: true }).click();
  await row.getByLabel("New date").fill(manila(later, {}));
  await row.getByLabel("New time (PHT)").fill(manila(later, { hour: "2-digit", minute: "2-digit" }, "en-GB"));
  await row.getByRole("button", { name: "Save new time" }).click();
  await expect(row).toContainText("Delayed, was");

  // The QR code issued before the delay still checks in.
  await page.goto("/booth");
  await page.getByLabel("QR code").fill(r.token);
  await page.getByLabel("QR code").press("Enter");
  await page.getByRole("button", { name: "Payment received: issue tickets" }).first().click();
  await expect(page.getByText("Paid: tickets issued")).toBeVisible();

  await page.goto("/manifests");
  await row.getByRole("button", { name: "Departed" }).click();
  await row.getByRole("button", { name: "Confirm: 2 no-shows" }).click();
  await expect(row).toContainText("Left at");
  await row.getByRole("button", { name: "Undo departed" }).click();
  await expect(row.getByRole("button", { name: "Departed" })).toBeVisible();

  await page.goto("/booth");
  await page.getByLabel("QR code").fill(r.token);
  await page.getByLabel("QR code").press("Enter");
  await page.getByRole("button", { name: /^Board 2 passenger/ }).click();
  await expect(page.getByText("2 passengers boarded.")).toBeVisible();

  await page.goto(`/manifests/${trip!.id}`);
  await page.getByRole("button", { name: "Departed" }).click();
  await page.getByRole("button", { name: "Confirm departed" }).click();
  await page.getByRole("button", { name: "Arrived" }).click();
  await page.getByRole("button", { name: "Confirm arrived" }).click();
  await expect(page.getByText(/Arrived at/)).toBeVisible();
  const { data: reservation } = await svc.from("reservations").select("status").eq("id", r.reservationId).single();
  expect(reservation?.status).toBe("completed");
  // It has a reservation, so it can't be deleted: move it far back, clear of the next run's sailing.
  await svc.from("trips").update({ departs_at: new Date(departs.getTime() - 30 * 86_400_000).toISOString() }).eq("id", trip!.id);
});
