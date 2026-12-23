import { writeFileSync } from "node:fs";
import { chromium, expect, test } from "@playwright/test";
import QRCode from "qrcode";
import { users } from "./env";
import { passengerReservation, signIn } from "./helpers";

/** A still video of the QR code, which Chromium can play as its camera. */
function fakeCameraFile(path: string, text: string) {
  const [width, height] = [1280, 720];
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const scale = Math.floor(640 / modules.size);
  const left = (width - modules.size * scale) >> 1;
  const top = (height - modules.size * scale) >> 1;
  const luma = Buffer.alloc(width * height, 255);
  for (let row = 0; row < modules.size; row++)
    for (let col = 0; col < modules.size; col++)
      if (modules.get(row, col))
        for (let y = 0; y < scale; y++) luma.fill(0, (top + row * scale + y) * width + left + col * scale, (top + row * scale + y) * width + left + (col + 1) * scale);
  const frame = Buffer.concat([Buffer.from("FRAME\n"), luma, Buffer.alloc((width * height) / 2, 128)]);
  writeFileSync(path, Buffer.concat([Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`), frame, frame]));
}

test("staff on a phone scan a passenger's QR code with the camera", async ({ baseURL }, info) => {
  const r = await passengerReservation(Array.from({ length: 10 }, (_, i) => `Camera Passenger Number ${i + 1} Dela Cruz`));
  const video = info.outputPath("qr.y4m");
  fakeCameraFile(video, r.token);
  const browser = await chromium.launch({
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${video}`],
  });
  try {
    const page = await browser.newPage({ baseURL, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await signIn(page, users.staff);
    await page.getByRole("button", { name: "Scan with camera" }).click();
    await expect(page.getByRole("status").first()).toContainText("Valid reservation", { timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Scan with camera" })).toBeVisible();
    await page.screenshot({ path: info.outputPath("booth-phone.png"), fullPage: true });
  } finally {
    await browser.close();
  }
});
