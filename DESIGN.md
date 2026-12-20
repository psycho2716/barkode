# barKode design system: "Harbour"

The visual language of the staff dashboard (`apps/web`), the passenger app (`apps/mobile`), the Auth emails
and the app icon. Read this before any UI work, together with the design-skills rule in `AGENTS.md`.

## Direction

An operations tool for ferry companies and a ticket wallet for their passengers. It should feel like
port signage and a printed boarding pass: calm, exact and readable at a busy booth, not like a marketing
site. Swiss-style minimalism: flat surfaces, 1px lines, one strong colour, type and numbers doing the work.

Avoid: gradients, glows, glassmorphism, big rounded "bubbly" cards, drop shadows on everything, emoji as
icons, purple/teal "AI" palettes, decorative illustrations, centred hero layouts inside the app.

## Colour

Semantic tokens, defined once (`apps/web/src/app/globals.css`, `apps/mobile/src/lib/theme.ts`). Components
use the token names, never raw palette classes, so dark mode switches in one place.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| canvas | `#F5F6F8` | `#0A1118` | page background |
| surface | `#FFFFFF` | `#101921` | cards, sidebar, inputs |
| surface-2 | `#EEF1F4` | `#17222D` | hover, table header, neutral badges |
| line / line-strong | `#E1E5EA` / `#C6CDD5` | `#1F2B37` / `#2D3B48` | dividers / input borders |
| ink / ink-2 / muted | `#0E1A26` / `#3B4855` / `#5B6875` | `#E6EBF0` / `#B6C1CC` / `#8A97A4` | text levels (muted ≥ 4.5:1 on surface) |
| brand | `#0B3B5C` | `#2B74B0` | primary buttons |
| brand-ink | `#0B5A8A` | `#7DB8E8` | links, active nav, focus ring |
| brand-soft | `#E4EEF6` | `#132A3D` | active nav background, info badges |
| navy | `#0A2F4A` | same | logo tile, auth panel, boarding-pass header |
| signal | `#E2701B` | `#F08A3C` | the waterline accent only: logo, active-nav marker, email rule |
| ok / warn / bad (+ -soft) | `#17663A` / `#8A4B08` / `#A3201B` | `#7FD3A0` / `#F3B66B` / `#F49B95` | status text on its soft background |

Status badges are a soft fill, a 6px dot and sentence-case text (`Issued`, `No-show`), so the state never
depends on colour alone. Charts: series 1 `#1F6FA8` (app), series 2 `#E2701B` (walk-ins).

## Type

IBM Plex Sans 400/500/600 everywhere (self-hosted via `@fontsource` on the web, `@expo-google-fonts` in the
app); IBM Plex Mono only for codes (QR token input, step numbers). Times, money and counts use tabular
figures (`.tnum`). Sizes: page title 22px/600, card title 15px/600, body 14–15px, labels 14px/500, captions
12px. Section labels are 11px uppercase with letter spacing.

## Shape and layout

- Radius 6–8px for controls, 10px for cards; 4px for badges. Borders 1px. No shadows except overlays.
- Dashboard: app shell with a 248px sidebar (company, grouped nav with icons, account) on ≥1024px; a top bar
  with a full-screen menu below that. Content max 1200px. Cards have a header bar and a body; tables bleed to
  the card edges. On phones, tables become lists.
- Auth pages: navy product panel (how barKode works in three steps) beside the form; form only on phones.
- App: native bottom tabs, 16px screen padding, 48px controls, chips at 44px, a boarding-pass QR card that
  stays light in dark mode so scanners read it.

## Icons and logo

Lucide icons, 16px, stroke 1.75, `aria-hidden` next to a text label; icon-only buttons get `aria-label`.
The mark is seven barcode bars cut into a ferry silhouette (superstructure in the middle, raked bow to the
right) over an orange waterline, white on a flat navy tile. Source: `branding/glyph.svg.part`; render every
asset with `node branding/render.mjs`. Wordmark: "bar" in ink, "Kode" in brand-ink, Plex Sans 600.

## Motion and access

Colour transitions only, 150ms. `prefers-reduced-motion` turns transitions off. Visible focus rings
(2px brand-ink outline, offset 2px). Skip link on the dashboard. Touch targets ≥ 36px on the dashboard and
≥ 44px in the app.
