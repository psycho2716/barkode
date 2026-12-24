import { expect, test } from "@playwright/test";
import { serviceClient, users } from "./env";
import { signIn } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signIn(page, users.admin);
  await expect(page).toHaveURL(/\/admin$/);
});

test("schedule a trip", async ({ page }) => {
  await page.getByRole("link", { name: "Schedules" }).click();
  await page.getByText("Add trips").first().click();
  const form = page.locator("section", { hasText: "Schedule trips" });
  const date = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  await form.getByLabel("Date").fill(date);
  await form.getByLabel("Departs (PHT)").fill("23:45");
  await form.getByRole("button", { name: "Add to schedule" }).click();
  await expect(form.getByRole("status")).toContainText("Scheduled 1 trip");
  const { data } = await serviceClient().from("trips").select("id, departs_at").eq("departs_at", new Date(`${date}T23:45:00+08:00`).toISOString());
  expect(data).toHaveLength(1);
  await serviceClient().from("trips").delete().eq("id", data![0]!.id);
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
