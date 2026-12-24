import { expect, test } from "@playwright/test";
import { serviceClient, users } from "./env";
import { signIn } from "./helpers";

test("the passenger and staff fill the same walk-in form on two screens", async ({ page, context }) => {
  await signIn(page, users.staff);
  await expect(page).toHaveURL(/\/booth$/);
  await page.getByRole("tab", { name: "Walk-in" }).click();

  const [screen] = await Promise.all([context.waitForEvent("page"), page.getByRole("button", { name: "Open customer screen" }).click()]);
  await expect(screen.getByRole("heading", { name: "Your details" })).toBeVisible();
  await expect(screen.getByRole("navigation")).toHaveCount(0);
  await expect(screen.getByRole("link")).toHaveCount(0);

  const name = `Screen Test ${Date.now()}`;
  // Key by key, as a person types: an echo from the booth must not eat characters.
  await screen.getByLabel("Full name").pressSequentially(name);
  await expect(screen.getByLabel("Full name")).toHaveValue(name);
  await expect(page.getByLabel("Full name")).toHaveValue(name);
  await screen.getByLabel("Age").fill("70");
  await expect(page.getByLabel("Age")).toHaveValue("70");

  await page.getByLabel("Address").fill("Romblon, Romblon");
  await expect(screen.getByLabel("Address")).toHaveValue("Romblon, Romblon");

  await screen.getByRole("button", { name: "Add another passenger" }).click();
  await expect(page.getByLabel("Full name")).toHaveCount(2);
  await page.getByRole("button", { name: "Remove" }).last().click();
  await expect(screen.getByLabel("Full name")).toHaveCount(1);

  await page.getByRole("button", { name: "Issue walk-in tickets" }).click();
  await expect(screen.getByRole("status")).toContainText("1 ticket issued");
  await expect(screen.getByLabel("Full name")).toHaveValue("");
  const { data } = await serviceClient().from("tickets").select("address, age").eq("full_name", name);
  expect(data).toEqual([{ address: "Romblon, Romblon", age: 70 }]);
});
