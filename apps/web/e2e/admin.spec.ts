import { SAMPLE_COMPANY_ID } from "@barkode/shared";
import { expect, test } from "@playwright/test";
import { serviceClient, users } from "./env";
import { signIn } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page, users.admin);
  await expect(page).toHaveURL(/\/admin$/);
});

test("schedule a trip", async ({ page }) => {
  await page.getByRole("link", { name: "Schedules" }).click();
  await page.getByText("Add a one-time sailing").click();
  const form = page.locator("section", { hasText: "One-time sailing" });
  const date = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  await form.getByLabel("Date").fill(date);
  await form.getByLabel("Departs (PHT)").fill("23:45");
  await form.getByRole("button", { name: "Add sailing" }).click();
  await expect(form.getByRole("status")).toContainText("Sailing added");
  const { data } = await serviceClient().from("trips").select("id, departs_at").eq("departs_at", new Date(`${date}T23:45:00+08:00`).toISOString());
  expect(data).toHaveLength(1);
  await serviceClient().from("trips").delete().eq("id", data![0]!.id);
});

test("a weekly departure makes its sailings, can be changed, skipped for a day and removed", async ({ page }) => {
  const svc = serviceClient();
  const coming = async (time: string) => {
    const { data } = await svc.from("trips").select("departs_at, schedule_id").not("schedule_id", "is", null).gt("departs_at", new Date().toISOString());
    return (data ?? []).filter((t) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Manila", timeStyle: "short" }).format(new Date(t.departs_at)) === time);
  };
  // A run that stopped half way leaves its row behind, which would clash with this one.
  const { data: left } = await svc.from("trip_schedules").select("id").eq("company_id", SAMPLE_COMPANY_ID).in("departs_time", ["21:35", "21:40"]);
  for (const { id } of left ?? []) {
    await svc.from("trips").delete().eq("schedule_id", id);
    await svc.from("trip_schedules").delete().eq("id", id);
  }
  await page.goto("/admin/trips");
  await page.getByText("Add a departure", { exact: true }).click();
  const form = page.locator("section", { hasText: "New weekly departure" });
  await form.getByLabel("Departs (PHT)").fill("21:35");
  await form.getByRole("button", { name: "Add to timetable" }).click();
  await expect(form.getByRole("status")).toContainText("Added to the timetable");
  expect((await coming("21:35")).length).toBeGreaterThanOrEqual(59);

  // A refused save keeps what was typed.
  await page.getByText("Add a departure", { exact: true }).click();
  if (!(await form.getByLabel("Departs (PHT)").isVisible())) await page.getByText("Add a departure", { exact: true }).click();
  await form.getByLabel("Departs (PHT)").fill("21:35");
  await form.getByText("Sun", { exact: true }).click();
  await form.getByRole("button", { name: "Add to timetable" }).click();
  await expect(form.getByRole("alert")).toContainText("already leaves");
  await expect(form.getByLabel("Departs (PHT)")).toHaveValue("21:35");
  await expect(form.getByRole("checkbox", { name: "Sun" })).not.toBeChecked();

  await page.getByText(/^Edit the 9:35 PM/).click();
  const row = page.getByRole("listitem").filter({ hasText: "9:35 PM" }).or(page.getByRole("listitem").filter({ hasText: "9:40 PM" }));
  await row.getByLabel("Departs (PHT)").fill("21:40");
  await row.getByLabel("Vessel").selectOption({ label: "MV Sample Pearl" });
  for (const day of ["Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]) await row.getByText(day, { exact: true }).click();
  await row.getByRole("button", { name: "Save changes" }).click();
  await expect(row.getByRole("status")).toContainText("Timetable updated");
  await expect.poll(async () => (await coming("21:35")).length).toBe(0);
  expect((await coming("21:40")).length).toBeLessThanOrEqual(9);
  // Saving again must not bring back the old vessel.
  await expect(row.getByLabel("Vessel")).toHaveValue(/.+/);
  await row.getByRole("button", { name: "Save changes" }).click();
  await expect(row).toContainText("Mon, MV Sample Pearl");

  // Skip one day: the sailing can be cancelled, not deleted.
  const [next] = (await coming("21:40")).sort((x, y) => x.departs_at.localeCompare(y.departs_at));
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(next!.departs_at));
  await page.goto(`/admin/trips?date=${date}`);
  const sailing = page.getByRole("listitem").filter({ hasText: "9:40 PM" }).filter({ hasText: "seats left" });
  await expect(sailing.getByRole("button", { name: /^Delete/ })).toHaveCount(0);
  await sailing.getByRole("button", { name: "Cancel trip" }).click();
  await sailing.getByRole("button", { name: "Confirm cancel?" }).click();
  await expect(sailing).toContainText("Cancelled");

  await page.getByRole("button", { name: /^Remove the 9:40 PM/ }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect.poll(async () => (await coming("21:40")).length).toBe(0);
  // The cancelled day stays on record; take it away so the next run starts clean.
  await svc.from("trips").delete().eq("departs_at", next!.departs_at).eq("status", "cancelled");
});

test("change a fare and a discount", async ({ page }) => {
  await page.getByRole("link", { name: "Routes & fares" }).click();
  await page.getByRole("navigation", { name: "Routes" }).getByRole("link", { name: "Matnog → Allen" }).click();
  const card = page.locator("section", { hasText: "Matnog Port → Allen Port" }).first();
  const economy = card.getByLabel("Economy (₱)");
  const before = await economy.inputValue();
  await economy.fill("251.50");
  await card.getByRole("button", { name: "Save fares" }).click();
  await expect(card.getByText("Fares saved.")).toBeVisible();
  await economy.fill(before);
  await card.getByRole("button", { name: "Save fares" }).click();

  await page.getByRole("link", { name: "Discounts" }).click();
  const student = page.locator("section", { hasText: "Student" }).first();
  await student.getByLabel("Percent off").fill("25");
  await student.getByRole("button", { name: "Save" }).click();
  await expect(student.getByRole("status")).toContainText("saved");
  await student.getByLabel("Percent off").fill("20");
  await student.getByRole("button", { name: "Save" }).click();
});

test("accounts list the test users and analytics render", async ({ page }) => {
  await page.getByRole("link", { name: "Accounts" }).click();
  await expect(page.getByText(users.staff)).toBeVisible();
  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(page.getByText("Passengers carried")).toBeVisible();
});
