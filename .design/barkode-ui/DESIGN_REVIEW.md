# Design Review: barKode staff dashboard and passenger app

Reviewed against: no `DESIGN_BRIEF.md` exists yet (the UI was built from the Notion implementation plan). Direction assumed from the plan and the brand:
**the staff dashboard is a calm, utilitarian operations tool** (fast scanning at a busy booth, dense admin data, print-ready manifests),
**the passenger app is a simple, mobile-first booking flow**, both in the sea-teal barKode brand (`#155e75`, logo in `branding/`).
Philosophy: functional / "quiet utility" (closest named direction: Swiss-style functional minimalism).
Date: 2026-12-20
Skills used: `design-review`, `web-design-guidelines` (Vercel Web Interface Guidelines, pinned snapshot).

## Screenshots Captured

53 screenshots in `.design/barkode-ui/screenshots/`, taken with Playwright against a local Supabase stack seeded with an
issued reservation, a reserved one, a walk-in and an ID waiting for staff review.

| Screenshots | Breakpoints | Description |
| --- | --- | --- |
| `review-web-login-*` | 375 / 768 / 1280, dark 1280 | Staff sign-in with logo |
| `review-web-forgot-password-*` | 375 / 768 / 1280 | Password reset request |
| `review-web-booth-scan-result-*` | 375 / 768 / 1280, dark 1280 | Valid QR scanned: passengers, ID photo, amount due, walk-in form |
| `review-web-booth-refused-*` | 375 / 768 / 1280 | Non-barKode code refused |
| `review-web-manifests-*`, `review-web-manifest-detail-*` | 375 / 768 / 1280 | Day list and one trip's manifest |
| `review-web-id-review-*` | 375 / 768 / 1280 | Staff review queue |
| `review-web-admin-analytics-*` | 375 / 768 / 1280, dark 1280 | KPIs, charts, trip table (empty period) |
| `review-web-admin-schedules-*`, `-routes-*`, `-fleet-*`, `-discounts-*`, `-accounts-*` | 375 / 768 / 1280 | Admin screens |
| `review-app-*-mobile-375` | 375 (phone) | Passenger app (web build of the Expo app): sign-in, schedule, reserve, reservation QR, My trips, travelers, traveler edit, verify ID, profile |
| `review-app-schedule-dark-mode-mobile-375`, `review-app-reservation-qr-dark-mode-mobile-375` | 375, dark | App dark theme |

Caveat: the app screenshots come from the web build. Native Android differs in a few places (the tab bar sits at the bottom, see Could Improve 9).

## Summary

The product reads as one coherent, trustworthy system. The sea-teal brand, the logo, the clear status colours and the plain language carry across
the dashboard, the app and the emails, and the most important moment (the booth scan) is the most prominent thing on its screen in light and dark mode.
**The biggest problem is the dashboard at phone and small-tablet widths:** several pages are wider than the screen and scroll sideways, and the nine-link
navigation wraps into four rows. Booth staff and admins on a phone or a small tablet would hit this at once. It has a single root cause and a small fix.
After that, the main gaps are confirmation for destructive actions, a few unlabelled controls, and empty and raw-data states.

## Must Fix

1. **Dashboard pages overflow sideways on phones.** The booth renders about 590 px wide at 375 px and Accounts about 730 px; the header stops at 375 px
   while the content keeps going. Cause: cards are grid children (`grid gap-6 lg:grid-cols-…`) whose default `min-width: auto` lets a wide `<table>`
   stretch the grid track, so the `overflow-x-auto` wrapper in `Table` never kicks in. Affects `booth/page.tsx:31`, `admin/accounts/page.tsx:25`,
   `admin/trips/page.tsx:42`, `admin/page.tsx:66`, `admin/routes/page.tsx:30,84`, `admin/fleet/page.tsx:23,41`.
   See `review-web-booth-scan-result-mobile-375.png` and `review-web-admin-accounts-mobile-375.png`.
   _Fix: add `min-w-0` to `Card` (`components/ui.tsx`) and to the grid wrappers' direct children. Add `overflow-x-hidden` on `<main>` as a backstop._
2. **The role menu collapses to an empty box on narrow screens**, a side effect of 1. The Accounts `Select` shrinks to about 45 px and hides the
   current role. See `review-web-admin-accounts-mobile-375.png`. _Fix: comes with fix 1; also give the control `min-w-32`._
3. **Destructive actions run on a single tap with no confirmation:** Cancel trip (`admin/trips/page.tsx:87`), Reject ID
   (`id-review/page.tsx:50`) and Suspend account (`admin/accounts/controls.tsx:30`). A mis-tap at a busy booth rejects a passenger's ID or cancels a
   sailing. _Fix: a small confirm step, such as a second "Confirm cancel" click, a `confirm()` dialog, or an undo toast for 5 s._
4. **Date filters have no label.** `admin/trips/page.tsx:47` and `manifests/page.tsx:28` render a bare `<input type="date">`, which a screen
   reader announces only as "date". _Fix: `aria-label="Show trips from"` / `"Manifest date"`, or a visually hidden `<label>`._

## Should Fix

1. **The navigation wraps into four rows on phones and three on tablets** (nine links plus the user line take about 215 px before any content).
   See `review-web-booth-scan-result-mobile-375.png` and `review-web-booth-scan-result-tablet-768.png`. _Fix: below `lg`, show Booth / Manifests /
   ID review in a horizontally scrolling strip, or collapse everything into a "Menu" disclosure. Move the user name and Sign out into it as well._
2. **Two different actions share the label "Payment received: issue tickets"** on the booth: one for the scanned reservation, one for walk-ins
   (`booth/scanner.tsx`, `booth/walk-in.tsx`). On the side-by-side desktop layout, staff can press the wrong one.
   _Fix: "Issue walk-in tickets" for the walk-in form, and keep the scan button tied to the scanned card._
3. **The manifest table hides columns on a phone with no hint.** Class, fare, source and status are off to the right inside a scroll area.
   See `review-web-manifest-detail-mobile-375.png`. _Fix: a stacked card per passenger below `sm` (name, age, class, fare type, status), or a
   right-edge fade and a "scroll for more" cue. Keep the table for print and desktop._
4. **ID review shows an empty "Recent ID checks" card** (`id-review/page.tsx:58`). See `review-web-id-review-desktop-1280.png`.
   _Fix: render `<Empty>No ID checks yet.</Empty>` when `recent` is empty._
5. **Raw ISO birth date on ID review:** "Born 1990-01-15" (`id-review/page.tsx:38`). The rest of the UI formats dates with `Intl`.
   _Fix: `formatManila(\`${birth_date}T04:00:00Z\`, "date")`, which gives "Jan 15, 1990"._
6. **App: class lines are in random order** on the schedule and reserve screens (Business, then Tourist, then Economy), because
   `trip_availability` rows aren't sorted. See `review-app-schedule-mobile-375.png` and `review-app-reserve-mobile-375.png`.
   _Fix: sort seats by the class `sort_order` (Economy, Tourist, Business) in `(tabs)/index.tsx` and in `trip/[id].tsx` `classOptionsOf`._
7. **App: travelers are picked with text glyphs (☐ / ☑)** in `trip/[id].tsx`, which look like plain text, have a small visual target and no
   `accessibilityRole="checkbox"`. See `review-app-reserve-mobile-375.png`.
   _Fix: a real checkbox row (a bordered square with a tick icon), `accessibilityRole="checkbox"` and `accessibilityState={{ checked }}`._
8. **App: the birth date is typed as raw `YYYY-MM-DD` text** (`traveler/[id].tsx`). It's error-prone on a phone keyboard and fails silently on
   the wrong format until you save. See `review-app-traveler-edit-mobile-375.png`.
   _Fix: a native date picker (`@react-native-community/datetimepicker` or `@expo/ui` DateTimePicker), or at least auto-inserted dashes._
9. **Routes & fares is one very long page** (four routes × fares + services), and each service price input stretches across the column.
   See `review-web-admin-routes-desktop-1280.png`. _Fix: a route selector (tabs or a select) showing one route at a time, and cap price inputs at
   `w-32`._
10. **No `color-scheme` declaration:** native form controls and scrollbars follow the browser default in dark mode. `<meta name="theme-color">`
    is the brand teal, not the page background. _Fix: `:root { color-scheme: light dark; }` in `globals.css`, and theme colours
    `#f8fafc` / `#020617` per scheme._

## Could Improve

1. **Skip link:** add a "Skip to content" link before the header nav for keyboard users (`(staff)/layout.tsx`).
2. **`<img>` without `width`/`height`:** the logo and ID photo images (`(staff)/layout.tsx:15`, `login/page.tsx:14`, `welcome/page.tsx:11`,
   `reset-password/page.tsx:11`, `booth/scanner.tsx:114`, `id-review/page.tsx:42`) size only by class. _Add explicit dimensions to avoid layout shift._
3. **`touch-action: manipulation`** on buttons and links (in `globals.css`) removes the double-tap zoom delay on the booth tablet.
4. **Number columns:** use `tabular-nums` consistently. The manifest age and fare columns and the analytics KPI tiles already use it; the
   booth fare column doesn't.
5. **Placeholders:** "e.g. Van" → "e.g. Van…", "MV …" → "MV Sample Star…" (house rule from the guidelines: a pattern ending in "…").
6. **The booth scan field keeps the last token visible.** Selecting it on focus works, but clearing it after a successful issue or board makes the
   next scan obviously fresh.
7. **Analytics with no data** shows a row of "0 / ₱0.00 / —" tiles. That's fine, but a one-line hint ("Issue tickets at the booth to see revenue
   here") would help a first-time admin.
8. **Reserve screen title** shows only "6:00 AM". _"Reserve · 6:00 AM" or the route is clearer when coming back to the app._
9. **Web build only:** the floating tab bar overlaps the screen title (`review-app-schedule-mobile-375.png`). Native Android puts the tabs at the
   bottom, so this doesn't affect the APK. Worth a check on the device.
10. **Heading case:** the guidelines suggest Title Case for headings and buttons. barKode deliberately uses sentence case everywhere (app,
    dashboard, emails). It's consistent, so keep it, but record it in the design system when a `DESIGN.md` is written.

## What Works Well

- **The booth's hierarchy is right.** The scan result is a large green or red banner with a one-line verdict, then the passengers, ID photos
  and a bold amount due, then one primary action. It reads the same in light and dark mode (`review-web-booth-scan-result-dark-mode-desktop-1280.png`).
- **Status language and colour are consistent everywhere:** reserved (blue), issued (green), pending (amber), mismatch and cancelled (red),
  in both the dashboard badges and the app pills.
- **The brand is applied with restraint.** One teal for primary actions, the logo in the header, login, favicons, app icon and emails, and
  plenty of white space. It looks trustworthy for a ticketing product, not templated.
- **The app's QR screen is excellent.** A white card keeps the code scannable even in dark mode
  (`review-app-reservation-qr-dark-mode-mobile-375.png`), the payment deadline sits in a clear notice, and the total is unambiguous.
- **Touch targets in the app are generous** (48 px buttons and inputs, 40 px chips), and the copy is plain and specific ("Pay at the booth
  before 5:30 AM on Dec 23, 2026, or the reservation expires").
- **Forms explain themselves** with hints under fields ("As printed on the ID.", "Discounts: check the physical ID."). Errors and successes are
  announced (`role="alert"` / `role="status"`), and loading labels use "…" ("Checking…", "Saving…").
- **Print view:** the manifest hides the navigation in print and carries a privacy footer (RA 10173).

## Suggested next step

Create `.design/barkode-ui/DESIGN_BRIEF.md` (skill `design-brief`) and a `DESIGN.md` (skill `design-md`) to record the direction this review
assumed, so future reviews measure against a written brief.

## Fixes applied (2026-12-20)

All Must fix and Should fix items, plus Could improve 1–8, are done. Verified with the Playwright suite (12/12) and the `fixed-*` screenshots.

- **Overflow:** cards and every grid child can shrink (`min-w-0`, `grid-cols-1`); `<main>` has `overflow-x-hidden`. Every dashboard page measures 375 px at 375 px. See `fixed-web-booth-scan-result-mobile-375.png`, `fixed-web-admin-accounts-mobile-375.png`.
- **Confirmations:** `ConfirmButton` (first click arms it, a second click within 5 s acts) for Cancel trip, Reject ID and Suspend account.
- **Labels:** the date filters have `aria-label`s, and the account role menu has a minimum width.
- **Navigation:** below `lg`, a single Menu button opens a full-width panel grouped Operations / Admin, with the user and Sign out. Adds a skip link and `aria-current`. See `fixed-web-nav-menu-open-mobile-375.png`.
- **Booth:**
  - The walk-in button reads "Issue walk-in tickets".
  - Phones get one row per passenger, with the amount due in its own row.
  - The scan field clears after a successful issue or board, while the result stays usable.
- **Manifest:** stacked passenger cards on phones; the table stays for tablets, desktop and print. See `fixed-web-manifest-detail-mobile-375.png`.
- **ID review:** an empty state for recent checks, a formatted birth date, and photo dimensions.
- **Routes & fares:** a route picker shows one route at a time, and explicit input widths now win over the base `w-full`. See `fixed-web-admin-routes-desktop-1280.png`.
- **Theming:** `color-scheme: light dark`, per-scheme `theme-color`, `touch-action: manipulation`, image dimensions, "…" placeholders, and an analytics empty hint.
- **App:**
  - Classes in their configured order.
  - A real checkbox with checkbox accessibility semantics.
  - The birth date formats itself as you type (`formatDateTyping`, tested) on a number keypad.
  - The reserve title reads "Reserve · 6:00 AM".

Still open: Could improve 9 (check the tab bar on a real Android device) and 10 (record sentence case in a `DESIGN.md`).
