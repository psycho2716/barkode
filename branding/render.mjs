// Renders the barKode logo into every asset the apps, dashboard and emails use.
// Usage: node branding/render.mjs   (uses the pre-installed Playwright Chromium)
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const glyph = readFileSync(path.join(here, "glyph.svg.part"), "utf8");

const GRADIENT = `<defs><linearGradient id="sea" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#0891b2"/><stop offset="1" stop-color="#164e63"/></linearGradient></defs>`;

/** A full 1024×1024 SVG. bg: "rounded" | "square" | "none"; scale shrinks the glyph around the centre. */
function svg({ bg, color = "#ffffff", cut = "#0e7490", wave = "#a5f3fc", scale = 1 }) {
  const background =
    bg === "rounded" ? `<rect width="1024" height="1024" rx="232" fill="url(#sea)"/>`
    : bg === "square" ? `<rect width="1024" height="1024" fill="url(#sea)"/>`
    : "";
  const t = (1 - scale) * 512;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
${GRADIENT}${background}
<g style="color:${color};--cut:${cut};--wave:${wave}" transform="translate(${t} ${t}) scale(${scale})">
${glyph}
</g></svg>`;
}

const out = (p) => path.join(root, p);
const assets = [
  // Master logo (rounded app-icon style), used by the dashboard and README.
  { file: "branding/barkode-logo.svg", svg: svg({ bg: "rounded" }) },
  { file: "apps/web/public/logo.svg", svg: svg({ bg: "rounded" }) },
  { file: "branding/barkode-logo.png", svg: svg({ bg: "rounded" }), size: 1024, transparent: true },
  // Android launcher icon (the launcher applies its own mask) and adaptive layers (glyph in the 66% safe zone).
  { file: "apps/mobile/assets/icon.png", svg: svg({ bg: "square", scale: 0.8 }), size: 1024 },
  { file: "apps/mobile/assets/android-icon-background.png", svg: svg({ bg: "square", color: "transparent", cut: "transparent", wave: "transparent" }), size: 1024 },
  { file: "apps/mobile/assets/android-icon-foreground.png", svg: svg({ bg: "none", scale: 0.6 }), size: 1024, transparent: true },
  { file: "apps/mobile/assets/android-icon-monochrome.png", svg: svg({ bg: "none", scale: 0.6, cut: "transparent", wave: "#ffffff" }), size: 1024, transparent: true },
  // Splash (on a sea-teal background set in app.json) and in-app logo.
  { file: "apps/mobile/assets/splash-icon.png", svg: svg({ bg: "none", scale: 0.9 }), size: 1024, transparent: true },
  { file: "apps/mobile/assets/logo.png", svg: svg({ bg: "rounded" }), size: 512, transparent: true },
  { file: "apps/mobile/assets/favicon.png", svg: svg({ bg: "rounded" }), size: 96, transparent: true },
  // Dashboard favicon / touch icon (Next.js file conventions) and the email header logo.
  { file: "apps/web/src/app/icon.png", svg: svg({ bg: "rounded" }), size: 512, transparent: true },
  { file: "apps/web/src/app/apple-icon.png", svg: svg({ bg: "square", scale: 0.8 }), size: 180 },
  { file: "apps/web/public/email-logo.png", svg: svg({ bg: "rounded" }), size: 96, transparent: true },
];

const browser = await chromium.launch();
const page = await browser.newPage();
for (const a of assets) {
  if (!a.size) {
    writeFileSync(out(a.file), a.svg);
    continue;
  }
  await page.setViewportSize({ width: a.size, height: a.size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${a.svg.replace('width="1024" height="1024"', `width="${a.size}" height="${a.size}"`)}</body></html>`);
  await page.locator("svg").screenshot({ path: out(a.file), omitBackground: !!a.transparent });
}
await browser.close();
console.log(`rendered ${assets.length} assets`);
