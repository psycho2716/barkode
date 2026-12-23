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

test("forgot password sends the branded reset email", async ({ page, request }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await page.getByLabel("Email").fill(users.staff);
  await page.getByRole("button", { name: "Email me a reset link" }).click();
  await expect(page.getByRole("status")).toContainText("reset link is on its way");
  // The local stack's mail catcher (Mailpit) receives it.
  const mailpit = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324";
  await expect
    .poll(async () => {
      const res = await request.get(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${users.staff}`)}`);
      const body = await res.json();
      return body.messages?.[0]?.Subject ?? "";
    }, { timeout: 15_000 })
    .toBe("Reset your barKode password");
  const res = await request.get(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${users.staff}`)}`);
  const id = (await res.json()).messages[0].ID;
  const html = (await (await request.get(`${mailpit}/api/v1/message/${id}`)).json()).HTML as string;
  expect(html).toContain("Choose a new password");
  expect(html).toContain("/reset-password");

  // Following the link in the same browser must reach the form, not "invalid or expired".
  const link = html.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/)![1]!.replaceAll("&amp;", "&");
  await page.goto(link);
  await expect(page.getByLabel("New password", { exact: false }).first()).toBeVisible();
});
