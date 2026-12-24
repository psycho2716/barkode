# Design review: company dashboard pages, phone layouts and customer screen (2026-12-24)

Screenshots: `screenshots/phone-before.jpg`, `phone.jpg`, `desktop.jpg`, `customer-screen.jpg` (local sample data).
Checked in Chromium at 360, 390, 820 and 1440 px against DESIGN.md (design-review), then the changed files
against the Web Interface Guidelines.

## Design review: fixed
- Must: on phones, Schedules, Routes and Accounts hid controls inside sideways-scrolling tables. They're now reflowing lists.
- Must: no way to delete unused records. Added, with a named confirmation and a refusal where history exists.
- Should: every form was open at once (Branches was 4,475 px tall on a phone). Forms now open on request.
- Should: inputs under 16px made iOS zoom; touch targets were under 44px.
- Should: the temporary password field had no show/hide button.
- Should: the Discounts page described ID verification that no longer exists.
- Could: Schedules is one day at a time; Analytics shows 8 trips with the rest on request.

## Web Interface Guidelines: fixed
- `delete-button.tsx`: keyboard focus returns to the trash button when the question closes.
- `customer-form.tsx`: inputs have `name`; the mobile number is `type="tel"`.

## Web Interface Guidelines: left
- Open forms (disclosures) and the schedule's add form aren't kept in the URL.
- No unsaved-changes warning on the walk-in and edit forms.
- Brand and port names aren't marked `translate="no"`.
- `customer-form.tsx`: empty fields aren't flagged on the passenger's side; staff see the error when issuing.

## Not checked
- Not tried on a physical phone, tablet or second monitor. Full screen and the keyboard lock weren't exercised.
- Date fields use the browser's own picker, so their format follows the device.
