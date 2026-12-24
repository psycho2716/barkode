import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { signIn } from "./helpers";
import { E2E_PASSWORD, env, serviceClient, users } from "./env";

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

test("forgot password: the emailed link works in a browser that never asked for it", async ({ page, browser, request }) => {
  // Its own account: the password changes.
  const email = `barkode-test-reset-${Date.now()}@example.com`;
  const { error } = await serviceClient().auth.admin.createUser({ email, password: E2E_PASSWORD, email_confirm: true });
  expect(error).toBeNull();

  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a reset link" }).click();
  await expect(page.getByRole("status")).toContainText("reset link is on its way");

  // The local stack's mail catcher (Mailpit) receives it.
  const mailpit = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:54324";
  const search = async () => (await (await request.get(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json()).messages?.[0];
  await expect.poll(async () => (await search())?.Subject ?? "", { timeout: 15_000 }).toBe("Reset your barKode password");
  const id = (await search()).ID;
  const html = (await (await request.get(`${mailpit}/api/v1/message/${id}`)).json()).HTML as string;
  expect(html).toContain("Choose a new password");
  const link = html.match(/href="([^"]*\/auth\/v1\/verify[^"]*)"/)![1]!.replaceAll("&amp;", "&");

  // A fresh context has none of the requesting browser's cookies, like a mail app or another device.
  const other = await browser.newContext();
  const fresh = await other.newPage();
  await fresh.goto(link);
  const password = `${E2E_PASSWORD}-new`;
  await fresh.getByLabel("New password", { exact: true }).fill(password);
  await fresh.getByLabel("Confirm new password", { exact: true }).fill(password);
  // Show/hide reveals only its own field.
  await fresh.getByRole("button", { name: "Show new password" }).click();
  await expect(fresh.getByLabel("New password", { exact: true })).toHaveAttribute("type", "text");
  await expect(fresh.getByLabel("Confirm new password", { exact: true })).toHaveAttribute("type", "password");
  await fresh.getByRole("button", { name: "Show new password" }).click();
  await expect(fresh.getByLabel("New password", { exact: true })).toHaveAttribute("type", "password");
  await fresh.getByRole("button", { name: "Save new password" }).click();
  await expect(fresh.getByRole("status")).toContainText("Your password is updated");
  await other.close();

  const { url, publishable } = env();
  const signedIn = await createClient(url, publishable, { auth: { persistSession: false } }).auth.signInWithPassword({ email, password });
  expect(signedIn.error).toBeNull();
});
