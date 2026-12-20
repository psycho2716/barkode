# Design review: barKode rebrand ("Harbour")

Reviewed against: `DESIGN.md` (the brief and tokens for this rebrand)
Philosophy: Swiss-style operational minimalism, generated with the ui-ux-pro-max design system
(`--design-system`, density 7, variance 4, motion 3 → "App shell + filterable table", "Minimalism & Swiss Style")
Date: 2026-12-20

## Process

1. ui-ux-pro-max design system for a transport ticketing operations dashboard; typography and colour searches
   ("corporate operational trustworthy dashboard" → IBM Plex Sans; "maritime navy trust" → authority navy).
   Rejected from the generated system: Fira Code/Fira Sans (too "developer"), a dark-by-default canvas
   (booths run in daylight) and the generic `#2563EB` accent.
2. Tokens (`globals.css`, `theme.ts`) and `DESIGN.md`; new logo (`branding/`).
3. Rebuilt the shared components (dashboard `ui.tsx`, `nav.tsx`, `brand.tsx`, `auth-shell.tsx`; app
   `components/ui.tsx`) and mapped every raw colour class on the pages to tokens.
4. Screenshots of every key page at 1280 and 375 px, light and dark; fixes applied in the same pass.

## Screenshots captured (`screenshots/`)

| Screens | Breakpoints / modes |
| --- | --- |
| login, register | desktop-1280, mobile-375 × light, dark |
| admin (analytics), booth, manifests, admin-routes, admin-trips, admin-accounts, admin-company | desktop-1280, mobile-375 × light, dark |
| app-signin, app-trips, app-reservation, app-travelers (web export of the passenger app, 390 px) | light, dark |
| email-confirmation | 640 px |

## Found and fixed during the pass

1. **Sidebar background stopped at the viewport** on long pages (`admin-routes`). The sticky sidebar now sits
   in a full-height column.
2. **Schedules table squeezed** beside the form at 1280 px (dates and routes wrapped onto 3–4 lines). Trips are
   now grouped by day with a day header, times only in the row, and the "Schedule trips" form sits above the
   table (beside it only at ≥1536 px).
3. **Manifest list unreadable at 375 px** (8-column table). Phones get a list with time, route, vessel, counts
   and status.
4. **Booth scanner floated without context.** It is now a card with the check-in/board explanation and a hint
   for the USB scanner; scan results use a left status rule instead of a heavy 2px border.
5. **Empty analytics table** showed headers with no rows. It now shows an empty state.
6. Sidebar text alignment (company, nav, account all on one 24px edge); table edges bleed to the card border.
7. Status badges were lowercase pills that relied on colour; now sentence case with a dot on a soft fill.

## Checked against the Web Interface Guidelines

- Focus: every control has a visible `focus-visible` ring; the skip link remains.
- Icon-only sign-out button has `aria-label`; nav icons are `aria-hidden` next to text.
- Forms: visible labels, `autocomplete`, `spellCheck={false}` on emails and codes, errors in `role="alert"`.
- Numbers: tabular figures for times, money and counts.
- Motion: colour transitions only, disabled under `prefers-reduced-motion`.
- Dark mode: `color-scheme` set per scheme, `theme-color` meta per scheme, tokens switch centrally.
- No horizontal page scroll at 375 px (tables scroll inside their card).

## Could improve later

1. A per-company logo upload (show it in the sidebar and on the passenger's reservation).
2. Native-device screenshots of the app (here: web export only; the Android tab bar is native and not shown).
3. An icon per vessel/route row in the app's trip list once real data exists.
