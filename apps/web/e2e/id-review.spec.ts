import { expect, test } from "@playwright/test";
import { serviceClient, users } from "./env";
import { passengerReservation, signIn } from "./helpers";

// 1×1 JPEG
const JPEG = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDAREAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AKp//2Q==", "base64");

test("an ID the app couldn't read goes to staff review and can be approved", async ({ page }) => {
  const r = await passengerReservation(["Unreadable Id Test"]);
  const travelerId = r.travelerIds[0]!;
  const path = `${r.userId}/${travelerId}/id.jpg`;
  const { error } = await r.passenger.storage.from("id-photos").upload(path, JPEG, { contentType: "image/jpeg", upsert: true });
  expect(error).toBeNull();
  for (let i = 0; i < 2; i++) {
    const { data, error: e } = await r.passenger.rpc("submit_id_reading", {
      p_traveler_id: travelerId, p_id_type: "philsys", p_photo_path: path, p_name_on_id: null as unknown as string, p_birth_date_on_id: null as unknown as string,
    });
    expect(e).toBeNull();
    expect((data as { result: string }).result).toBe(i === 0 ? "retake" : "needs_review");
  }

  await signIn(page, users.staff);
  await page.getByRole("link", { name: "ID review" }).click();
  const card = page.locator("section", { hasText: "Unreadable Id Test" }).first();
  await expect(card.getByRole("img")).toBeVisible();
  await card.getByRole("button", { name: "Approve" }).click();
  await expect(page.locator("section", { hasText: "Unreadable Id Test" }).getByRole("button", { name: "Approve" })).toHaveCount(0);

  const { data: traveler } = await serviceClient().from("travelers").select("id_status").eq("id", travelerId).single();
  expect(traveler!.id_status).toBe("verified");
});
