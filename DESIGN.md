# barKode design system: "Sea glass"

The visual language of the staff dashboard (`apps/web`), the passenger app (`apps/mobile`), the Auth emails
and the app icon. Read this before any UI work, together with the design-skills rule in `AGENTS.md`.
Supersedes "Harbour" (navy + orange, 2026-12-20).

## Direction

A travel-ticket feel, from the user's reference (2026-12-22): trips shown as boarding-pass tickets with big
port names, departure and arrival times, a dotted route line with the sailing time, a perforated stub with
the QR code, a segmented Upcoming/Past control, and a From/To search with a swap button. **Light only, no
dark colours** (user's instruction): white surfaces on a pale sea canvas, one bright ocean blue for the brand,
the primary action and the featured ticket. Primary buttons must stand out: solid blue, semibold, a soft blue
shadow; secondary buttons stay quiet (white, hairline border, ink-2 text).

Avoid: black or navy fills, gradients, glows, glassmorphism, emoji as icons, purple/teal "AI" palettes,
decorative illustrations, dark mode.

## Colour

Semantic tokens, defined once (`apps/web/src/app/globals.css`, `apps/mobile/src/lib/theme.ts`). Components use
the token names, never raw palette classes. There is no dark scheme: the app sets `userInterfaceStyle: "light"`.

| Token | Value | Use |
| --- | --- | --- |
| canvas | `#F4F8FB` | page background |
| surface / surface-2 | `#FFFFFF` / `#EDF3F8` | cards, inputs / hover, table header, segmented track |
| line / line-strong | `#E2EAF1` / `#C9D5E0` | dividers / input borders |
| ink / ink-2 / muted | `#142536` / `#44566A` / `#5E7085` | text levels (muted ≥ 4.5:1 on white) |
| brand | `#0A6CD1` | primary buttons, featured ticket, logo tile, splash (white text 5:1) |
| brand-hover / brand-ink / brand-soft | `#085CB3` / `#0A63C2` / `#E6F1FD` | hover, links and active nav, soft fills |
| signal | `#0B7A54` | live accents: countdowns, "boarding" progress (5:1 on canvas) |
| ok / warn / bad (+ -soft) | `#137A4B` / `#8A5300` / `#B42318` | status text on its soft background |

Status badges: soft fill, a 6px dot, sentence-case text. Charts: series 1 `#0A6CD1` (app), series 2 `#0E8A5F` (walk-ins, graphics only).

## Type

Big Shoulders 800 and Overpass 400–700, see "Load line" below (self-hosted via `@fontsource` on the web,
`@expo-google-fonts` in the app); IBM Plex Mono only for codes (QR token input, step numbers). Times, money and counts use tabular
figures (`.tnum`). Sizes: page title 22px/600, card title 15px/600, body 14–15px, labels 14px/500, captions
12px. Section labels are 11px uppercase with letter spacing.

## Shape and layout

- Radius 6–8px for controls, 10px for cards; 4px for badges. Borders 1px. No shadows except overlays.
- Dashboard: app shell with a 248px sidebar (company, grouped nav with icons, account) on ≥1024px; a top bar
  with a full-screen menu below that. Content max 1200px. Cards have a header bar and a body; tables bleed to
  the card edges. On phones, tables become lists.
- Auth pages: a pale-blue (brand-soft) product panel (how barKode works in three steps) beside the form; form only on phones.
- App: native bottom tabs (Book, My trips, Travelers, Profile), 16px screen padding, 52px buttons, ticket cards
  (16px radius) with the featured ticket in brand blue, and a boarding pass whose QR stays black on white.

## Icons and logo

Lucide icons, stroke 1.75 (dashboard: `lucide-react`; app: the same paths drawn with react-native-svg in
`apps/mobile/src/components/ticket.tsx`), `aria-hidden` next to a text label; icon-only buttons get a label.
The mark, "module hull" (user's pick, 2026-12-22), is a ferry ("barko") drawn in QR modules: a finder-square
cabin on a three-row stepped hull, white on a flat ocean-blue tile. Source: `branding/glyph.svg.part`; render
every asset with `node branding/render.mjs`; `apps/web/src/components/brand.tsx` holds the same rects inline.
Wordmark: "bar" in ink, "Kode" in brand-ink (both white on the sea), Big Shoulders 800 on the web.

## Emails

Source: `scripts/build-email-templates.py`. White card with a 4px brand top stripe; white header with the 48px logo
tile and the wordmark (never the tile on a blue band, where it disappears); a dashed "tear line" above the footer.

## Motion and access

Colour transitions only, 150ms. `prefers-reduced-motion` turns transitions off. Visible focus rings
(2px brand-ink outline, offset 2px). Skip link on the dashboard. Touch targets ≥ 36px on the dashboard and
≥ 44px in the app.

## Dashboard management pages
- Lead with what already exists. Add and edit forms sit behind a "disclosure" button (`components/disclosure.tsx`).
- Lists with controls are one markup that reflows, not a table plus a phone copy. Plain read-only tables may have a phone list.
- Deleting (`components/delete-button.tsx`): a trash button opens a question in place that names the item and says what goes with it. Refusals show there and name the alternative.
- Inputs are 16px below 640px (stops iOS zooming on focus) and 14px above; touch targets 44px on phones.

## Passenger app redesign: "Load line" (2026-12-25, in progress on `claude/app-redesign`)

Method: the `signature-ui` skill (`.claude/skills/`), from the owner's AniRomblon project. Supersedes the ticket-card
look for the app once approved. The dashboard follows it too (see "Dashboard in the Load line look" below).

**Passengers ask:** *When does it leave, and can I still book?* and *Is there room?*

**Signature:** the load line. A ferry hull fills from the stern as seats are taken, with a load mark (after a ship's
Plimsoll line) at 80%, and one plain sentence: "35 seats left". Departure times are the largest thing in a row.

**Colour follows the crossing** (`apps/mobile/src/lib/theme.ts`), contrast on white:

| Colour | From | Job | Ratio |
| --- | --- | --- | --- |
| `#0A6CD1` sea | the water crossed | act: buttons, links | 5.2 |
| `#0B7A54` starboard | the green navigation light | room to board (hull fill) | 5.4 |
| `#E2620E` lifebuoy | the lifebuoy | past the load mark (graphic only) | 3.5 |
| `#9A4A05` on `#FFF0E4` | lifebuoy, for words | booking closes soon | 5.6 |
| `#B42318` port light | the red navigation light | full, closed | 6.6 |
| `#142536` deep water | | text | 15.6 |

**Layout:** sailings are rows in a departure list, not cards. Reserve keeps total and `Reserve` pinned at the bottom.
Light only; type below.

**All app screens restyled** (2026-12-25).

**Texture (barKode's own):** `components/sea.tsx`: a sea-blue header with three layers of swell (lagoon `#1597B8`,
shallows `#BFE7EF`, then the page) and the sunrise at top right; the same water under the blue boarding pass, and a
sand (`#FBF0D9`) tear-off stub holding the QR code. Own tab bar (expo-router JS tabs) with the open tab in a
shallows pill. Confirmations are a bottom sheet (`components/confirm.tsx`), not the system dialog.

**Type** (2026-12-25, replaces IBM Plex in the app and the dashboard; IBM Plex Mono stays for codes): **Big Shoulders** ExtraBold for what is
read at a glance (titles, times, ports, prices, totals), tall and narrow like lettering on a hull; **Overpass**,
drawn from road signs, for everything else. Both have the peso sign (`₱`); check that before changing either.
Display text is set about 1.2 times larger than a regular face, never letter-spaced tighter. No middle-dot separators
(Overpass crowds them).

**Logo: "Code sunrise"** (owner's pick, 2026-12-25; made with the `story-logo` skill). The ticket's QR finder square
rises over the sea like the sun above a ferry hull and a wave. Blue `#0A6CD1`, white, sunrise amber `#FFC53D`
(mark and header sun only; 3.3:1 on the blue). Source `branding/glyph.svg.part`, assets `node branding/render.mjs`.
Replaces "module hull" above.

### Dashboard in the Load line look (2026-12-25)

Same palette, fonts and texture as the app; tokens in `apps/web/src/app/globals.css`, pieces in
`components/sea.tsx`, `components/load-line.tsx` and `components/ui.tsx`.

- **Sea band** (`PageHeader`): blue, sun top right, waves running down into the page. Short on the booth, with
  no description on phones, so the scan field stays high. Prints as plain ink on white.
- **Sand** marks money to be paid: amount due at the booth, walk-in total, customer screen total.
- **Load line** under the seat numbers on Schedules and Manifests; a picture only, the words carry the figure.
  The thresholds are `loadLine()` in `packages/shared`, used by the app too.
- **Shallows** pill for the current page in the menu (ink text: brand-ink on shallows is under AA).
- Display face for page titles, departure times and single figures. Table columns stay in Overpass, which has
  tabular figures; Big Shoulders has none.
- **Weekly timetable** (Schedules): one row per departure, then "Sailings by date". Days are seven pill
  toggles, filled when chosen.
- **At the pier now** (Manifests): one row per sailing that needs staff, with Departed, Arrived and Delay. A
  delay is warning-coloured text, "Delayed, was 12:00 PM", on the dashboard and in the app.
- Pill buttons, 16px cards. Waves appear in the band, the sidebar foot, the sign-in panel and empty states
  outside cards, never between the scan field and its result.
