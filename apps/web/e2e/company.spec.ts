import { expect, test } from "@playwright/test";
import { E2E_PASSWORD } from "./env";

test("a ferry company registers itself and sees only its own data", async ({ page }) => {
  const stamp = Date.now();
  const name = `Test Ferry ${stamp}`;
  await page.goto("/login");
  await page.getByRole("link", { name: "Register your company" }).click();
  await expect(page.getByRole("heading", { name: "Register your ferry company" })).toBeVisible();
  await page.getByLabel("Company name").fill(name);
  await page.getByLabel("Office address").fill("Pier 2, Batangas City");
  await page.locator('select[name="province_code"]').selectOption({ label: "Batangas" });
  await page.locator('select[name="municipality_code"]').selectOption({ label: "Batangas City" });
  await page.getByLabel("ZIP code").fill("4200");
  await page.getByLabel("Your full name").fill("Test Owner");
  await page.getByLabel("Work email").fill(`barkode-test-company-${stamp}@example.com`);
  await page.locator('input[name="password"]').fill(E2E_PASSWORD);
  await page.getByLabel("Confirm password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Register company" }).click();

  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText(name).filter({ visible: true }).first()).toBeVisible();

  // The sample company's routes and trips are not visible to the new company.
  await page.goto("/admin/routes");
  await expect(page.getByText("Matnog → Allen")).toHaveCount(0);
  await page.goto("/admin/discounts");
  await expect(page.locator('input[name="name"]')).toHaveCount(4);

  // The registration's location became the first branch; a second one can be added.
  await page.goto("/admin/branches");
  await expect(page.getByRole("heading", { name: "Main office" })).toBeVisible();
  const add = page.locator("section", { hasText: "Add a branch" });
  await add.locator("summary").click();
  await add.getByLabel("Branch name").fill("Calapan branch");
  await add.locator('select[name="province_code"]').selectOption({ label: "Oriental Mindoro" });
  await add.locator('select[name="municipality_code"]').selectOption({ label: "Calapan City" });
  await add.getByLabel("ZIP code").fill("5200");
  await add.getByRole("button", { name: "Add branch" }).click();
  await expect(page.getByRole("heading", { name: "Calapan branch" })).toBeVisible();

  // A second registration with the same name is refused.
  await page.context().clearCookies();
  await page.goto("/register");
  await page.getByLabel("Company name").fill(name.toUpperCase());
  await page.getByLabel("Office address").fill("Pier 3, Batangas City");
  await page.locator('select[name="province_code"]').selectOption({ label: "Batangas" });
  await page.locator('select[name="municipality_code"]').selectOption({ label: "Batangas City" });
  await page.getByLabel("ZIP code").fill("4200");
  await page.getByLabel("Your full name").fill("Someone Else");
  await page.getByLabel("Work email").fill(`barkode-test-company2-${stamp}@example.com`);
  await page.locator('input[name="password"]').fill(E2E_PASSWORD);
  await page.getByLabel("Confirm password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Register company" }).click();
  await expect(page.getByText("is already registered")).toBeVisible();
});
