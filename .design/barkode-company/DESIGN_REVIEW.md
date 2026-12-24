# Design review: company dashboard pages and phone layouts (2026-12-24)

Reviewed the Sea glass pages at 360, 390, 820 and 1440 px against DESIGN.md and the Web Interface Guidelines.
Screenshots: `screenshots/phone-before.jpg`, `phone.jpg`, `desktop.jpg` (local sample data).

## Fixed
- Must: on phones, Schedules, Routes and Accounts hid controls inside sideways-scrolling tables. They're now reflowing lists.
- Must: no way to delete unused records. Added, with a named confirmation and a refusal where history exists.
- Should: every form was open at once (Branches was 4,475 px tall on a phone). Forms now open on request.
- Should: inputs under 16px made iOS zoom; touch targets were under 44px.
- Should: the temporary password field had no show/hide button.
- Could: Schedules is one day at a time; Analytics shows 8 trips with the rest on request.

## Left
- Dates use the browser's own picker, so its format follows the device.
- Not tried on a physical phone, only in Chromium at phone sizes.
