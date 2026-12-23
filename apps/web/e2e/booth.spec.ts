import { expect, test } from "@playwright/test";
import { users } from "./env";
import { passengerReservation, signIn } from "./helpers";

test("reserve in the app, then scan, issue and board at the booth", async ({ page }) => {
  const r = await passengerReservation(["Juan Booth Test", "Maria Booth Test"]);
  await signIn(page, users.staff);
  await expect(page).toHaveURL(/\/booth$/);

  const field = page.getByLabel("QR code");
  // The USB scanner types the token and presses Enter.
  await field.fill(r.token);
  await field.press("Enter");
  await expect(page.getByRole("status").first()).toContainText("Valid reservation");
  await expect(page.getByRole("listitem").filter({ hasText: "Juan Booth Test" })).toBeVisible();
  await expect(page.getByText("Amount due")).toBeVisible();

  await page.getByRole("button", { name: "Payment received: issue tickets" }).first().click();
  await expect(page.getByText("Paid: tickets issued")).toBeVisible();
  await expect(page.getByRole("status").first()).toContainText("board the passengers");

  await page.getByRole("button", { name: /^Board 2 passenger/ }).click();
  await expect(page.getByText("2 passengers boarded.")).toBeVisible();
  await expect(page.getByRole("status").first()).toContainText("already used");

  // The trip manifest lists them as boarded.
  await page.goto(`/manifests/${r.trip.id}`);
  await expect(page.getByRole("row", { name: /Juan Booth Test/ })).toContainText("Boarded");
});

test("an ID that isn't valid is charged the regular fare in one tap", async ({ page }) => {
  const r = await passengerReservation(["Student Id Test"], "student");
  await signIn(page, users.staff);
  await page.getByLabel("QR code").fill(r.token);
  await page.getByLabel("QR code").press("Enter");
  const row = page.getByRole("listitem").filter({ hasText: "Student Id Test" });
  await row.getByRole("button", { name: /ID not valid/ }).click();
  await expect(page.getByText("Regular fare applied.")).toBeVisible();
  await expect(row).toContainText("Regular");
  await row.getByRole("button", { name: /Undo/ }).click();
  await expect(page.getByText("Discount restored.")).toBeVisible();
  await expect(row).toContainText("Student");
});

test("staff correct a changed vehicle before taking payment", async ({ page }) => {
  const r = await passengerReservation(["Vehicle Change Test", "Second Rider Test"]);
  await signIn(page, users.staff);
  await page.getByLabel("QR code").fill(r.token);
  await page.getByLabel("QR code").press("Enter");
  await page.getByRole("button", { name: "Edit details" }).click();
  await expect(page.getByRole("button", { name: "Payment received: issue tickets" })).toBeDisabled();
  await page.getByRole("button", { name: "Add vehicle or cargo" }).click();
  await page.getByLabel("Service").selectOption({ index: 1 });
  await page.getByLabel("Plate number").fill("abc 123");
  // Saving waits for a driver, who then takes the free place.
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
  await page.getByLabel("Driver").selectOption({ label: "Second Rider Test" });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Changes saved.")).toBeVisible();
  await expect(page.getByText(/plate ABC 123/)).toBeVisible();
  await expect(page.getByText("Driver: Second Rider Test")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Free with vehicle" })).toHaveCount(1);
  await page.getByRole("button", { name: "Payment received: issue tickets" }).click();
  await expect(page.getByText("Paid: tickets issued")).toBeVisible();
  await page.getByRole("button", { name: "Next passenger" }).click();
  await expect(page.getByText("Amount due")).toBeHidden();
});

test("the scan field is ready again after the walk-in tab", async ({ page }) => {
  await signIn(page, users.staff);
  await page.getByRole("tab", { name: "Walk-in" }).click();
  await page.getByRole("tab", { name: "Scan QR" }).click();
  await expect(page.getByLabel("QR code")).toBeFocused();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("next passenger clears the result without opening the keyboard", async ({ page }) => {
    const r = await passengerReservation(["Phone Next Test"]);
    await signIn(page, users.staff);
    await page.getByLabel("QR code").fill(r.token);
    await page.getByRole("button", { name: "Check" }).click();
    await page.getByRole("button", { name: "Next passenger" }).click();
    await expect(page.getByText("Amount due")).toBeHidden();
    await expect(page.getByLabel("QR code")).not.toBeFocused();
  });
});

test("an edited or foreign code is refused", async ({ page }) => {
  const r = await passengerReservation(["Edited Code Test"]);
  await signIn(page, users.staff);
  const [prefix, payload, signature] = r.token.split(".");
  const forged = `${prefix}.${payload!.slice(0, -2)}xx.${signature}`;
  await page.getByLabel("QR code").fill(forged);
  await page.getByLabel("QR code").press("Enter");
  await expect(page.getByRole("status").first()).toContainText(/edited|could not be read/);
  await page.getByLabel("QR code").fill("https://example.com/not-a-ticket");
  await page.getByLabel("QR code").press("Enter");
  await expect(page.getByRole("status").first()).toContainText("not a barKode QR code");
});

test("a walk-in is issued and appears on the manifest", async ({ page }) => {
  await signIn(page, users.staff);
  await page.getByRole("tab", { name: "Walk-in" }).click();
  const walkIn = page.locator("section", { hasText: "Walk-in passengers" });
  await walkIn.getByLabel("Full name").fill("Walkin Pedro Test");
  await walkIn.getByLabel("Address").fill("Batangas City");
  await walkIn.getByLabel("Age").fill("34");
  const tripLabel = await walkIn.getByLabel("Trip").locator("option:checked").textContent();
  await walkIn.getByRole("button", { name: "Issue walk-in tickets" }).click();
  await expect(walkIn.getByRole("status")).toContainText("Issued 1 ticket");
  expect(tripLabel).toBeTruthy();

  await page.goto("/manifests");
  await page.getByRole("link", { name: "Open" }).first().click();
  // The first trip of the day may not be the walk-in's trip; search all of today's manifests instead.
  const { serviceClient } = await import("./env");
  const { data } = await serviceClient().from("tickets").select("trip_id").eq("full_name", "Walkin Pedro Test").single();
  await page.goto(`/manifests/${data!.trip_id}`);
  await expect(page.getByRole("row", { name: /Walkin Pedro Test/ })).toContainText("Walk-in");
});
