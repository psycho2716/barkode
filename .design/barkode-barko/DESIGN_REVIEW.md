# Design review: "Sea glass" rebrand

Reviewed against: the user's reference (travel ticket app) and `DESIGN.md`
Date: 2026-12-22

## Decisions from the user
- Logo: concept B, "module hull" (concepts in `concepts/`).
- Colour: "find a better color scheme that will match the app, just make sure not to use dark colors" → light-only ocean blue.
- "Make sure to make primary buttons stand out" → solid blue, semibold, soft blue shadow; secondary buttons quieter.

## Screenshots (`screenshots/`)
app-signin, app-book, app-mytrips, app-reservation, app-travelers (web export of the app, 390 px); login, admin,
booth, admin-trips (dashboard, 1280 and 375 px).

## Found and fixed
1. Boarding pass details truncated with four columns ("Fri, Dec…", "Sample …"): now Date, Class, Passengers; vessel moved under the QR.
2. Active nav marker was green (signal): now brand blue.
4. Status bar forced dark icons (white headers in system dark mode).
5. Greeting computed with a Manila-hour helper in `packages/shared` instead of parsing Intl output.
3. Next-step strip used a touch handler on a View: now a Pressable with an accessible label.

## Checked
- QR stays black on white with its quiet zone at full width (dense 10-passenger codes).
- White on `#0A6CD1` 5.15:1; muted text 4.76:1 on canvas. Fixed after review: countdown green was `#0E8A5F` (4.08:1 on canvas) → `#0B7A54` (5.01:1); ticket labels were `#D6E8FC` on blue (4.12:1) → `#EAF3FE` (4.6:1).
- Touch targets ≥ 44 px in the app (segmented 40 px tall inside a 48 px track), swap button 44 px with a label.
- No horizontal scroll at 375 px on the dashboard; light only, `theme-color` set.

## Known limits
- The web export shows the tab bar at the top; on Android the native tabs sit at the bottom (not visible here).
- No port codes (would need a schema change).
