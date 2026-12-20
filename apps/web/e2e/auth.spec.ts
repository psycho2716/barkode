import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";
import { users } from "./env";

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/booth");
  await expect(page).toHaveURL(/\/login$/);
});

test("passengers can't use the dashboard", async ({ page }) => {
  await signIn(page, users.passenger);
  await expect(page.getByText("Passengers use the barKode Android app")).toBeVisible();
});

test("booth staff land on the booth and see no admin pages", async ({ page }) => {
  await signIn(page, users.staff);
  await expect(page).toHaveURL(/\/booth$/);
  await expect(page.getByRole("link", { name: "Analytics" })).toHaveCount(0);
  await page.goto("/admin/routes");
  await expect(page).toHaveURL(/\/booth$/);
});

test("admins land on analytics", async ({ page }) => {
  await signIn(page, users.admin);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { name: "Analytics" })).toBeVisible();
});
