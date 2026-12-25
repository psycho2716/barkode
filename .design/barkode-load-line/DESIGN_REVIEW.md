# Design review: dashboard in the Load line look

Reviewed against `DESIGN.md` (no separate brief). Date: 2026-12-25. Screenshots taken locally at 1280, 768 and
375 wide and in print media with `barkode-test-*` data; they hold test accounts only and are not committed.

## Fixed during the review

- Manifests scrolled sideways on tablets (screen-reader text escaping the table's scroll box).
- A manifest printed on wide paper was squeezed into the sidebar column and cut off.
- Departure times wrapped over two lines; sign-in had no sea on phones.
- Waves repeated inside every empty card; focus ring invisible on the blue header.

## Fixed in a second pass, with data on screen

- A revenue figure in the millions overflowed its tile on phones; figures are now sized to the tile
  (checked with ₱1,234,567.00 at 375, 1024 and 1280).
- A refused scan showed white instead of red (older bug); the active booth tab did not look bold.
- The manifest's Status column ran past the edge of an A4 page.
- Manifests drew a load line for departed trips, where no-shows would make it differ from Schedules.

## Checks against the guidelines

Not a line-by-line audit. Checked in the changed files: decorative SVGs are hidden from screen readers, focus
rings stay visible on blue, no new controls without names, headings balance. Contrast measured: white on
brand 5.15, muted-on-brand 4.6, ink on shallows 11.8, warning on sand 5.5; load line fills against their
track 3.1 or more.

## Could improve (not done)

- An untouched sailing shows an empty hull outline, which is quiet but easy to read as decoration.
- Buttons and row links are 40px high on phones, under the 44px guideline, as before this change.
- A full day of sailings makes a long list on phones.
