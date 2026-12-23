# barKode project memory

Read this at the start of every session. Update it in the same commit as any change to the project or its Supabase/Vercel setup. **No secrets here, ever.**

## Current state (2026-12-23)

- **Live:** dashboard at https://barkode-ferry.vercel.app, database migrations through `20261223000600`, and preview APK `ba73aa4f` (fingerprint `8e1864dd…`, channel `preview`) plus the over-the-air update from commit `52fe812`.
- **Since the seven phases** (details in the Log, 2026-12-23): vehicles carry free passengers and each has a passenger as driver; booth staff check IDs by eye; the booth scans by phone camera and can edit a scanned reservation; companies have branches and the app shows only sailings from branches in the passenger's city or municipality.
- **Confirmed working by the owner on a phone:** the app after sign-in (earlier APK) and booth camera scanning. **Not yet confirmed:** anything new in APK `ba73aa4f`.

## Next session: start here

**Open bug: the passenger app can't detect the owner's location** (their phone, location on). The owner will continue mobile testing in a new session.

- **What happened:** APK `ba73aa4f` failed to get the location. An update (`52fe812`, workflow run `01a2a174-af10-7375-aab9-3017cc413bf9`, succeeded) added retries, a network-location prompt, full-address matching and a detailed reason. The owner says it is **still failing**.
- **Not yet known:** the exact message shown, phone model, Android version, or whether the phone actually downloaded the update. **Get a screenshot first** (close and reopen the app twice, tap the location under "Book a ferry", then "Use my location"). The new messages give the failing step, often with the error in brackets.
- **How to read it:** "isn't allowed" = permission; "Location is turned off" = phone setting; "didn't give a location (…)" = no position fix; "couldn't get the place name" = Android geocoder or internet; "couldn't match … Your phone says: …" = fix `matchPlace` in `packages/shared/src/places.ts` using those names (add a test). An older-style message without detail means the update did not arrive.
- **Untested suspect:** only approximate location is requested (`ACCESS_FINE_LOCATION` is blocked in `apps/mobile/app.json`). If no position arrives, unblocking fine location may help; that changes the fingerprint and **needs a new APK (ask first)**.
- **Code:** `apps/mobile/src/lib/location.ts`, `apps/mobile/src/app/location.tsx`. GPS can't be tested in the cloud web export; picking the place by hand works there and on the phone.

**Publishing to the phone:** JS-only changes go out with the Expo connector `workflow_run` (appId `d72fb560-494b-4d45-9ab6-d815916ddeb4`, `publish-preview-update.yml`, the pushed commit as `gitRef`); check the fingerprint is still `8e1864dd…` first. Native changes need `build_run` (profile `preview`, base directory `apps/mobile`).

**Also waiting on the owner:** add "Motorized Tricycle" (real price) in Routes & fares; confirm with ferry companies how many ride free per vehicle (now: motorcycle 1, car and truck 2, bicycle 0); add real branches and tick their routes; custom SMTP and `SUPABASE_SECRET_KEY` in Vercel.

**Care with test data:** the owner's two test accounts (a Sample Ferry Lines admin and a passenger) are theirs: keep them. One passenger account holds a real ID photo: never screenshot or repeat its details.

## Infrastructure

| Thing | Value |
| --- | --- |
| GitHub | `psycho2716/barkode`, branch `main` |
| Supabase project | `barKode`, ref `lydwdeksznektmfqhvbs`, region `ap-southeast-1` (Singapore), Postgres 17, org `csagnqqqdjwpymcovhnn` |
| Supabase URL | `https://lydwdeksznektmfqhvbs.supabase.co` |
| Publishable key | `sb_publishable_jLYelZ3l3cDrjt7rVaokeg_bL-fCTUL` (public, safe to commit) |
| DB password | Generated at creation, never stored or shown. Reset it in the Supabase dashboard if direct DB access is needed. |
| Vercel | Project `barkode` (`prj_kfTtLsAeQTtHHsz6y6lz9KAOy8Yg`), team "My Projects" (`team_Q9px3qP6lPfihARvSHw2WQTg`), Git-linked to `main` (every push to main deploys production), root `apps/web`, Node 22, functions in `sin1`. **Public URL: https://barkode-ferry.vercel.app** (`barkode.vercel.app` belongs to another account). The `*-psycho2716s-projects.vercel.app` aliases and previews stay behind Vercel Authentication. Env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (plain). `SUPABASE_SECRET_KEY` not set yet (user pastes it, Sensitive). |
| EAS / Expo | Project `@ejm/barkode`, ID `d72fb560-494b-4d45-9ab6-d815916ddeb4` (created by the user 2026-12-20); `app.json` has `owner` and `extra.eas.projectId`. The GitHub repo must be connected in the Expo project settings (base directory `apps/mobile`) for connector builds. APK builds run through the Expo connector (`build_run`, profile `preview`, base directory `apps/mobile`). |
| Unrelated project | BioSched `vqzamyghtjfhalwibetf` lives in the same Supabase org. **Do not touch it.** |

Secret still to be set by the user when the web app is deployed: `SUPABASE_SECRET_KEY` (Vercel env var, Sensitive), needed only for "Create staff account". QR signing needs no key from anyone (Vault).

## Applied migrations (hosted)

| Version | Name | Applied |
| --- | --- | --- |
| 20261220000100 | initial_schema | 2026-12-20, via `scripts/apply-migration.sh` and recorded in `supabase_migrations.schema_migrations`; seed loaded (168 trips) |
| 20261220000200 | auth_roles_rls | 2026-12-20: profile-on-signup trigger, `private.is_staff/is_admin`, RLS policies, column grants, `id-photos` bucket + policies, admin RPCs |
| 20261220000300 | reservations_qr | 2026-12-20: fare rules in SQL, `quote_reservation`, `create_reservation`, `cancel_reservation`, `reservation_qr` (HMAC key in Vault), ticket refresh on traveler edits, pg_cron `barkode-maintenance` every 5 min |
| 20261220000400 | booth | 2026-12-20: `booth_scan`, `issue_reservation`, `board_reservation`, `create_walk_in` |
| 20261220000500 | id_verification | 2026-12-20: name matching, `submit_id_reading` (retake → staff review, mismatch → replace + count + suspend at 3), `review_id` |
| 20261220000600 | counter_analytics | 2026-12-20: `counter_board` with Manila time and only upcoming trips; `analytics_trips`, `analytics_daily`, `analytics_discounts` |
| 20261220000700 | multi_company | 2026-12-20: `companies` table (sample data backfilled to "Sample Ferry Lines" `5a3b1e00-…0001`); `company_id` on profiles and every operational table; `private.my_company()`; per-company RLS, unique keys and RPCs (`booth_scan` refuses `other_company`); signup with `company` metadata creates the company + admin + default fare types/classes; travelers pick a `discount_code`; `company_name_available()` |
| 20261220000800 | routes_origin_index | 2026-12-20: index on `routes.origin_port_id` (lost its covering index to the per-company unique key) |

| 20261223000100 | vehicle_free_passengers | 2026-12-23: `free_passengers` per service; free fare up to the cheapest class |
| 20261223000200 | bicycle_no_free_passenger | 2026-12-23 |
| 20261223000300 | id_checked_at_booth | 2026-12-23: discounts apply at booking; `set_ticket_discount_rejected`; `review_id` dropped |
| 20261223000400 | booth_edit_reservation | 2026-12-23: `staff_update_reservation`, `tickets.edited_at` |
| 20261223000500 | vehicle_drivers | 2026-12-23: `needs_driver`, `reservation_services.driver_ticket_id` |
| 20261223000600 | company_branches | 2026-12-23: `company_branches`, `branch_routes` (four sample branches added by hand on hosted) |

Advisors after 20261223000600: security 14 intentional definer-RPC WARNs (each checks ownership or staff and company) and `auth_leaked_password_protection`; performance only `unused_index`.

Advisors after 20261220000100: no WARN/ERROR. INFO only:
- `rls_enabled_no_policy` on profiles, travelers, id_verifications, reservations, reservation_services and tickets: intentional, locked until Phase 2 policies.
- `unused_index` on foreign-key indexes: the database is new and empty; keep them.

Advisors after 20261220000600 (2026-12-20): performance clean except `unused_index`. Security: 13 × WARN
`authenticated_security_definer_function_executable` on the public RPCs (admin_set_role, admin_set_suspended,
account_directory, quote_reservation, create_reservation, cancel_reservation, reservation_qr, booth_scan,
issue_reservation, board_reservation, create_walk_in, submit_id_reading, review_id). **Intentional:** they are the
app's only write path; each checks `auth.uid()` ownership or `private.is_staff()/is_admin()` first, `anon` has no
EXECUTE, and the flows test proves the refusals. `db lint` reports 5 harmless warnings (untyped `'[]'`/`'{}'`
initialisers) in already-applied functions; CI fails only on lint errors.

Advisors after 20261220000800 (2026-12-20): performance only `unused_index` (INFO; no traffic yet). Security: the same 13
intentional definer-RPC WARNs (each now also checks the caller's company) plus `auth_leaked_password_protection`
(a Supabase Auth setting, Pro plan; left for the user).

## Done

- **Cobalt rebrand (2026-12-21):** cool neutral surfaces, cobalt interaction states and a ferry mark with QR finder squares. Updated web, mobile and auth email assets.
- **Harbour UI refresh (2026-12-21):** refined staff sign-in, dashboard navigation and shared controls, plus passenger schedule cards and availability states.

- **Phase 1:** pnpm monorepo (`nodeLinker: hoisted` for Metro), Supabase project, schema and seed, Vitest, CI, README, AGENTS.md, MEMORY.md.
- **Phase 2:** profile-on-signup, roles (`private.is_staff/is_admin`), RLS on every table plus column grants, admin RPCs; web staff sign-in (Supabase SSR + `proxy.ts`), admin screens for schedules, routes & fares & services, vessels & classes & seats, discounts, accounts (roles, suspension, staff creation with the secret key).
- **Phase 3:** `quote_reservation` / `create_reservation` (trip row lock + seat check) / `cancel_reservation`, `reservation_qr` (Vault key), traveler edits flow to unpaid tickets; app with Expo Router: sign-up/in, live schedule (Realtime seats, fares, services), travelers, reserve with vehicles, QR screen, My trips, cancel.
- **Phase 4:** `booth_scan` / `issue_reservation` / `board_reservation` / `create_walk_in`; booth screen (USB-scanner field), walk-ins, manifests with print view.
- **Phase 5:** ID photo bucket, ML Kit reading in the app (`src/lib/id-scan.ts` + shared `readIdText`), `submit_id_reading` (retake → staff review; mismatch → replace details, drop unsupported discount, re-price, count, suspend at 3), staff ID review screen, Book again.
- **Phase 6:** `firmware/barkode-counter` sketch (Wi-Fi, 3 s poll of `counter_board`, MAX7219 via MD_Parola), wiring and enclosure notes. Hosted endpoint checked with the publishable key (2026-12-20). Not compiled here (no Arduino toolchain download access).
- **Phase 7:** analytics views + Recharts dashboard; Playwright suite (11 tests: auth, booth scan/issue/board, forged codes, walk-ins, admin schedules/fares/discounts/accounts/analytics, ID review); `eas.json` with APK profiles.
- **Verified 2026-12-20:** Vitest 45/45; SQL tests (`flows`, `seat_counts`) pass on a local stack; Playwright 11/11 against a local stack; web build; Android Metro bundle; a web export of the passenger app driven in Playwright against the local stack (sign-in, add traveler, ID upload → retake, reserve, QR shown, no page errors); a SQL-signed QR token verifies with the TypeScript verifier.

## Left

- User pastes `SUPABASE_SECRET_KEY` into Vercel (Sensitive, Production) and redeploys.
- See "Next session: start here" above.
- Supabase Auth for production: **custom SMTP** (user sets it in the Supabase dashboard; the password never goes through Claude). Then run `scripts/sb-auth-config.sh supabase/templates/auth-email-config.json` to apply the branded templates (refused until then: free tier + default mailer → `entitlement_required`). Consider leaked-password protection.
- Real companies register at `/register` and enter their own vessels, routes, seats and fares. Decide whether to delete "Sample Ferry Lines" (its trips show in the app) once a real company is live: `delete from public.companies where id = '5a3b1e00-0000-4000-8000-000000000001'` cascades to its data.
- OTA history: 2026-12-22 native changes (Sea glass icon, splash and adaptive colour `#0A6CD1`, `userInterfaceStyle: "light"` with `expo-system-ui`) went into a new preview build (fingerprint `47e6609c…`). Build 36362293 (`bee7fdca…`) stops receiving updates, so testers need the new APK. Any native change needs another build; ask the user first.
- **Not in the repo (described in 2f6519d's notes, 2026-12-21):** the `cancel_trip` RPC, migration `20261221000100_cancel_trip_reservations.sql`, its dashboard flow and the "Cobalt" web and email changes. They are not in any pushed commit (probably only on the user's computer). Ask the user to push them if they should be kept; they would need reconciling with Sea glass.
- Optional: admin cancel-trip flow (see above); a Playwright check of the passenger web build in CI.

## Decisions and deviations from the plan

- **Separate authentication pages (user, 2026-12-21):** Keep ferry company registration (`/register`) and ferry staff sign-in (`/login`) on the web dashboard. Keep passenger sign-up (`/sign-up`) and sign-in (`/sign-in`) on dedicated passenger pages in the app. Preserve separate routes and forms for the two audiences in future changes.
- **Money is integer centavos** (`*_centavos` columns), not decimal pesos.
- **Added a `trip_seat_counts` table** (16 tables, not 15), kept current by triggers on tickets, trips and vessel_seats. `trip_availability` is a security-invoker view over it. Why: under RLS a view over tickets would undercount for passengers, Realtime needs a table to stream, and the check `taken <= capacity` makes overbooking impossible even under races.
- **QR token** = `BK1.<base64url JSON>.<base64url HMAC-SHA256>`. Short keys, no ticket ids (the booth matches tickets by reservation id). A 10-passenger reservation with typical addresses fits the 2,953-byte limit but makes a dense code.
- **`counter_board` view** gives the ESP32 only trip id, origin port, departure and seats left.
- **Fare, discount, age and name-matching rules are authoritative in SQL** (they run inside the locked booking transaction and can't be bypassed); `packages/shared` mirrors them for previews, and both test suites use the same cases.
- **QR codes are signed in Postgres**, not a Next.js route: the HMAC-SHA256 key was generated inside the database and lives in Supabase Vault (`qr_signing_key`), so it is never seen, copied or set by anyone, and the app needs no web API. The token format is the one in `packages/shared/src/qr.ts`; a token signed in SQL verifies with `verifyQrToken` (checked 2026-12-20). **`QR_SIGNING_KEY` is therefore no longer needed.**
- **Superseded 2026-12-23 (staff check IDs by eye; see Log).** Discounts after an ID mismatch: the details were replaced from the ID, so discounts the ID supports still apply (`id_status` mismatch + `verified_id_type` set).
- **Superseded 2026-12-23.** Name matching: every full word typed must be on the ID; extra ID words are allowed only for middle initials typed.
- **Walk-ins** are issued at once (paid at the booth). Staff check the physical ID for discounts; the age rule is still enforced.
- **Maintenance job** (pg_cron, every 5 min): boarding opens 60 min before departure; unpaid reservations expire 30 min before; at departure issued-but-not-boarded tickets become no-shows; after arrival issued reservations complete.
- **UI components are hand-written in the shadcn/ui style** (`apps/web/src/components/ui.tsx`) rather than generated by the shadcn CLI, whose registry isn't reachable from the cloud session; same Tailwind approach, no Radix dependency needed so far.
- **`cacheComponents` is off** in `next.config.ts`: every dashboard page is per-user and dynamic.
- **Superseded 2026-12-23 (ML Kit removed).** Mobile ID reading falls back gracefully: where ML Kit isn't available (Expo Go, web) the reading is null, which the server treats as unreadable (retake, then staff review).
- **Supabase nested selects:** very long embedded select strings make supabase-js types collapse to `never`; split them into several queries (see `apps/mobile/src/app/reservation/[id].tsx`).
- **E2E tests refuse to run against a non-local Supabase** (`apps/web/e2e/env.ts`); they create and delete `barkode-test-*` accounts.
- **Branded emails: only the two barKode sends** (user's instruction 2026-12-20): sign-up confirmation (link → dashboard `/welcome`) and password reset (link → `/reset-password`, which handles both the app's implicit-flow hash and the dashboard's PKCE `?code=`). Source: `scripts/build-email-templates.py` → `supabase/templates/*.html` + `auth-email-config.json`; the local stack uses them via `config.jsonc`. Invite, magic link, email change, reauthentication and the security notices keep Supabase defaults because barKode never triggers them.
- **Superseded 2026-12-22 by "Sea glass" (below).** Brand "Harbour" (rebrand 2026-12-20, user: "professional, not AI slop"; made with ui-ux-pro-max and the design skills):** see `DESIGN.md`. Flat harbour navy `#0A2F4A` + signal orange waterline `#E2701B`, IBM Plex Sans/Mono, semantic colour tokens (web `globals.css`, app `theme.ts`), dashboard app shell with sidebar, auth pages with a navy product panel, boarding-pass QR card. Logo: barcode bars cut into a ferry silhouette over an orange waterline, `branding/glyph.svg.part`; `node branding/render.mjs` renders every asset (Android icon/adaptive/monochrome, splash on navy, app logo, web favicon/apple icon/logo.svg, email header PNG). Review: `.design/barkode-rebrand/DESIGN_REVIEW.md`.
- **Standing rule (user, 2026-12-20): use the UI/UX design skills for any UI/UX work** in this and every project (see AGENTS.md "UI/UX work"). Installed globally with the `skills` CLI; the "My Projects" cloud environment's setup script reinstalls them and appends the rule to `~/.claude/CLAUDE.md` in every fresh session. Name clash: designer-skills and anthropics/skills both ship `frontend-design`; Anthropic's is installed (the user listed it).
- **Multi-company (user, 2026-12-20):** the plan assumed one operator; barKode now serves many. Companies self-register (company name unique, case-insensitive); the registering user becomes its admin. Staff/admins have exactly one `company_id` (check constraint), passengers none. Catalog tables (vessels, classes, discount types, routes, trips) are publicly readable so the app lists every company's trips, but writes, tickets, reservations, travelers, ID checks, manifests and analytics are scoped to `private.my_company()`. **Ports are shared** across companies (any admin may add one; none may edit or delete). Travelers store a `discount_code` instead of a company-specific discount id; pricing resolves it against the trip's company. Staff see a passenger's travelers and ID checks only once they have a ticket with their company, so the ID review queue is per company. A company's standard fare types can only be deleted together with the company. The ESP32 counter filters by `COMPANY_ID` as well as port.
- **Model team (user, 2026-12-22):** Sonnet leads (`model`), the `helper` agent runs on Haiku, Opus advises (`advisorModel: "opus"` and the read-only `senior-advisor` agent). The user named "Opus 5.6", which doesn't exist yet; the `opus` alias follows the newest Opus. The "My Projects" environment's setup script writes the same into `~/.claude` (settings, agents, a CLAUDE.md rule) for every fresh cloud session.
- **Brand "Sea glass" (user, 2026-12-22):** passenger app restyled after the user's reference (ticket cards with big port names, route line with sailing time, boarding pass with perforated QR stub, Upcoming/Past, From/To search with swap); new "module hull" logo (ferry built from QR modules, user picked it over the finder-cabin concept); light only, no dark colours (ocean blue `#0A6CD1` on white/pale sea); primary buttons solid blue with a soft shadow. Dashboard and emails share the palette. Port codes (like airport codes) were not added: they would need a schema change; short port names are shown big instead. First app tab renamed "Book". See `DESIGN.md`, `.design/barkode-barko/`.
- **Open questions** were sent to the user on 2026-12-20. Until answered, these planned defaults apply: LED counter; pay at the booth; reservations expire 30 min before departure; Expo; USB keyboard-mode scanner; placeholder seed data; (mismatch suspension removed 2026-12-23); valid IDs PhilSys, driver's license, passport, UMID, postal, voter's, school, senior citizen and PWD IDs.

## Environment notes (Claude cloud sessions)

- The Supabase Management API is reachable (the proxy injects the token).
- api.expo.dev is blocked: use `EXPO_OFFLINE=1` with `expo install` / `expo export`. To exercise the passenger app here, `expo export --platform web` (react-native-web is installed) and drive it with Playwright; set `EXPO_PUBLIC_SUPABASE_*` in `apps/mobile/.env.local` (git-ignored) to the local stack.
- Docker works if you start it: `dockerd &`, then `pnpm exec supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta`. Test locally with `pnpm db:test`; never run `flows.test.sql` against hosted (it inserts auth users, though it rolls back).
- `lydwdeksznektmfqhvbs.supabase.co` was added to the "My Projects" cloud environment's allow-list on 2026-12-20.

## Log

- 2026-12-21: Configured Expo Update for Android internal builds on the `preview` channel. The fingerprint runtime matches updates to compatible native builds. From `apps/mobile`, publish compatible Android changes with `npx eas-cli@latest update --channel preview --environment preview --platform android --message "Describe the change"`. Rebuild through the Expo connector when the native runtime changes.
- 2026-12-21: Recorded the requirement to keep ferry company registration and staff sign-in separate from passenger registration and sign-in. The current routes already follow this split.
- 2026-12-21: Replaced the orange-accented palette and barcode ferry with the cobalt palette and QR ferry. Regenerated the local auth email templates.
- 2026-12-21: Refined the Harbour UI across the web dashboard and passenger schedule. Updated the design reference.

- 2026-12-21: Added an admin-only `cancel_trip` database RPC and dashboard flow. It locks a scheduled company trip and its active reservations, cancels reserved/issued tickets and reservations, and releases seats in one transaction. Passenger reservation updates arrive through the existing Realtime subscription and the reservation screen shows a cancellation notice with company contact details. Refunds for issued tickets remain an offline operator task. Migration `20261221000100_cancel_trip_reservations.sql` is prepared but not applied to hosted Supabase.
- 2026-12-20: Rebrand "Harbour" (ui-ux-pro-max design system + frontend-design/design-tokens/shadcn-ui/design-md, reviewed with design-review and web-design-guidelines): new logo and all rendered assets, `DESIGN.md`, token-based dashboard (sidebar shell, Lucide icons, IBM Plex via @fontsource, status badges, schedules grouped by day, phone list for manifests), restyled auth pages, passenger app theme/fonts/components and boarding-pass QR, rebranded email templates (hosted apply still waits on SMTP). Playwright 13/13 (status labels now sentence case).

- 2026-12-20: Multi-company support. Migrations 700 (multi_company) and 800 (routes origin index) applied to hosted and recorded; advisors re-run. Dashboard: `/register` company sign-up, Company profile page (with the counter's company id), company name in the header, every admin/booth/manifest query scoped to the company, accounts list shows members and passengers who booked. App: trips show the operating company, schedule filters by port pair, travelers use discount codes. Firmware: `COMPANY_ID`. Tests: SQL isolation checks, Playwright 13/13 (adds registration), Vitest 47.

- 2026-12-20: Applied the design review fixes (all Must/Should, most Could): no sideways scrolling at 375 px, confirm-before-destructive buttons, a mobile menu, phone layouts for the booth and manifest, a route picker, an app checkbox, class order and birth-date typing. Playwright 12/12; unit tests 46.
- 2026-12-20: Design review of the dashboard and app (skills `design-review` + `web-design-guidelines`): `.design/barkode-ui/DESIGN_REVIEW.md` with 53 screenshots. Top finding: dashboard pages overflow sideways on phones (cards in grids need `min-w-0`); also no confirmation on cancel trip / reject ID / suspend, unlabelled date filters, wrapping nav. Fixes not applied yet.
- 2026-12-20: Installed the UI/UX design skills globally (19 skills from vercel-labs/agent-skills, google-labs-code/stitch-skills, julianoczkowski/designer-skills, nextlevelbuilder/ui-ux-pro-max-skill, anthropics/skills); standing rule added to AGENTS.md, `~/.claude/CLAUDE.md` and the cloud environment's new setup script.
- 2026-12-20: First preview APK built on EAS through the Expo connector (build `24049265-fe05-4d8b-adcc-039c2dae41f1`, commit 393cbe6, v1.0.0 build 1): https://expo.dev/artifacts/eas/YdbGm1DuDHoof3beMUuY9z5O5CuAG5bJO4KGkv3BMuI.apk (EAS artifacts expire; the build page is under expo.dev → @ejm/barkode → Builds). Not yet installed on a phone.
- 2026-12-20: Branded the two Auth emails the app sends (confirmation, recovery); hosted apply blocked until custom SMTP. Added dashboard `/welcome`, `/reset-password`, `/forgot-password`, and "Forgot password?" in the app; local auth redirect URLs. New barKode logo used for the Android icon/adaptive icon/splash, app sign-in, dashboard header/login/favicons, email header and README. Playwright now 12 tests (adds reset-email check via Mailpit).
- 2026-12-20: Linked the app to the Expo project `@ejm/barkode` (owner in app.json) and started the first preview APK build.
- 2026-12-20: Deployed the web dashboard to Vercel (project `barkode`, `sin1`, public domain barkode-ferry.vercel.app, health check 200 from sin1). Supabase Auth Site URL set to https://barkode-ferry.vercel.app with redirect allow-list `https://barkode-ferry.vercel.app/**, barkode://**`.
- 2026-12-20: Passenger app (Expo Router, Realtime, reservations, QR, travelers, ML Kit ID check, Book again), ESP32 firmware, `eas.json`, README rewrite. All phases built; deploy/APK/hardware steps wait on the user.
- 2026-12-20: Web dashboard built (Next 16, hand-written shadcn-style components, Recharts); Playwright e2e suite (11 tests) passing locally; CI e2e job added; `QR_SIGNING_KEY` dropped from env.
- 2026-12-20: Phases 2–7 database work: migrations 200–600 applied to hosted and recorded; advisors run (see above); flows test added; shared ID-text parser and Manila time helpers; TS rules aligned with SQL.
- 2026-12-20: Phase 1. Created the Supabase project `lydwdeksznektmfqhvbs` (Singapore). Scaffolded the monorepo, shared package and tests, applied `20261220000100_initial_schema` and the seed, and ran the advisors (INFO only). Added CI, README, AGENTS.md and MEMORY.md. Sent the open questions to the user.
- 2026-12-22: User set the team roles for this project: Sonnet is the lead developer, Haiku helpers take easy/medium tasks, Opus is the senior advisor (`AGENTS.md`, `.claude/agents/`, `.claude/settings.json`).
- 2026-12-22: Added `advisorModel: "opus"` (the advisor tool) to `.claude/settings.json`; the environment setup script now installs the model team for every project.
- 2026-12-22: Rebrand "Sea glass": module-hull logo and all rendered assets, light-only ocean-blue palette (web, app, emails), standout primary buttons, app screens rebuilt as tickets (Book search, My trips home with next-trip ticket and next-step strip, boarding pass). Helper (Haiku) did the dashboard/email palette swap. Checks: typecheck, lint, Vitest 47, SQL tests, Playwright 13/13.
- 2026-12-22: Merged the user's OTA commit 2f6519d (expo-updates, fingerprint runtime, channel `preview`) into main, keeping its native config and icon images so the local Android fingerprint equals the build's (`bee7fdca…`, checked with `expo-updates fingerprint:generate`). Added `.eas/workflows/publish-preview-update.yml` (type `update`, channel `preview`, Android) to publish through the Expo connector.
- 2026-12-22: Published the first preview OTA update (group `cadd87f7-1157-4ecd-8d60-884b9f71b195`, runtime `bee7fdca…`, matching build 36362293) with the Sea glass screens. To publish again: Expo connector `workflow_run`, file `publish-preview-update.yml` (custom job in `.eas/workflows/`, image `sdk-58`, runs `eas update --channel preview` from `apps/mobile`). JS changes only; native changes need a new build.
- 2026-12-22: Restored what the merge had dropped from 2f6519d and the first OTA had removed from the phone: the passenger "trip cancelled" notice (now also hides the QR and pay-by note, and shows on My trips), the Button busy/label accessibility, and the schedule empty-state and closing-time text. That notice was in the pushed commit after all; only the cancel_trip RPC, its migration, the dashboard flow and the Cobalt web/email changes are missing from the repo. Republished to preview.
- 2026-12-22: User approved a new preview APK. Re-applied the native icon/splash/light-mode changes and added `expo-system-ui`; started the EAS preview build.
- 2026-12-22: Preview APK built: build `a892dd95-b911-46f4-8f9c-2ff95cfc8044` (commit 01f10d2, fingerprint `47e6609c…`, channel `preview`): https://expo.dev/artifacts/eas/JgZoNsr2fTEz7IB-8niPqEI4SZXR3Mpbu8phHFgktU0.apk (EAS links expire 2027-01-05). Not yet installed/verified on a phone.
- 2026-12-22: Test accounts on hosted, at the user's request (user-owned, keep them; not under the `barkode-test-*` delete rule): an admin of Sample Ferry Lines (existing Supabase invite; set a temporary password and name) and a new passenger (signed up through GoTrue, email confirmed by SQL). Loaded mock data with `scripts/mock-sample-company.sql` (14 days of past trips and paid walk-ins, 4 saved travelers, past and upcoming passenger bookings, walk-ins for today and tomorrow, one mock ID awaiting review); the script's cleanup block removes it. Passwords are not stored.
- 2026-12-23: The user saw a blank dark screen after signing in on their phone (cause found later, see next line). Added an app-wide error screen (`apps/mobile/src/components/error-screen.tsx`) so a render crash shows its message, and published it to `preview` (runtime `47e6609c…`).
- 2026-12-23: Cause: NativeTabs `md` icons need the optional `expo-symbols`, never installed, so the tab layout threw on Android (the web preview does not use it). Fixed in JS only with PNG `src` icons (`branding/render-tab-icons.mjs` → `apps/mobile/assets/tabs/`) and published to `preview`. Rule: check native-only screens on a device or emulator; a web export does not prove them.
- 2026-12-23: At the owner's suggestion, Android tab icons now use `@expo/vector-icons` (MaterialCommunityIcons) instead of the PNGs and their render script (both removed). Build fingerprint unchanged, so published over the air to `preview`. Not yet seen on a device.
- 2026-12-23: The owner still saw the old `expo-symbols` error after the update (runtime `47e6609c…` matched the build), so started a new preview APK at their request: EAS build `d427e6c8-2e2c-402f-b043-91e348260e11` from `066b6dd`, with the fix built in.
- 2026-12-23: Build `d427e6c8` finished and replaces `a892dd95` as the current preview APK: https://expo.dev/artifacts/eas/RVC3yNbcwrmtUHNVSBP4-zhaz6cqmMyHcx8CcrWiC0w.apk (EAS links expire 2027-01-05). Not yet verified on a phone.
- 2026-12-23: Owner's rule: vehicles carry free passengers (motorcycle: the driver; four wheels: driver and one more). `service_rates.free_passengers` is set per service by each company; the fare is waived up to the cheapest class on the trip and the first passengers listed get the places. **Provisional** until companies confirm: Bicycle, Motorcycle, Tricycle 1; Car, Truck 2. Migration `20261223000100` tested locally (flows + seat tests pass). Owner approved going live: applied to hosted, advisors unchanged (leaked-password protection, the intentional security-definer RPCs, unused indexes), pushed (dashboard auto-deploys) and published to `preview` (fingerprint unchanged). Motorized Tricycle is in `seed.sql` only, at a placeholder price; companies add it in the dashboard.
- 2026-12-23: Owner: **bicycles give no free passenger** (₱150 bicycle is cheaper than the ₱250–₱380 fare). Migration `20261223000200` applied to hosted and `seed.sql` updated; this replaces the Bicycle 1 default above.
- 2026-12-23: Owner confirmed preview APK `d427e6c8` works on their phone (gets past sign-in).
- 2026-12-23: Owner's rule (**departs from the Notion plan**): the system no longer verifies ID photos, because the booth is a fast lane. Discounts apply at booking (senior age rule stays); a photo is optional; staff look at the ID and tap "ID not valid: regular fare" before payment (undoable, that ticket only). OCR matching, mismatch suspensions and the ID review page are removed. Migration `20261223000300`, tested locally, **live** (owner approved): applied to hosted, pushed, published to `preview`. `@react-native-ml-kit/text-recognition` is now unused but kept so the fingerprint doesn't change: remove it at the next native build.
- 2026-12-23: Booth staff can scan QR codes with a phone camera (`Scan with camera`, `qr-scanner` library; the USB field stays). Browser test uses a fake camera; owner confirmed on 2026-12-23 that it works on a real phone. Also: `tickets.rejected_discount_type_id` has no foreign key on purpose (a second one to `discount_types` breaks the apps' embed). Live.
- 2026-12-23: Booth redesign (owner's request): tabs for Scan QR / Walk-in, full-width result with amount due and payment at the top, `Next passenger`, and **Edit details** (`staff_update_reservation`: vehicles, passengers, class, fare type, who rides free). Price changes only before payment; after payment only names, addresses, mobiles and plates (database allows it; the screen offers editing only before payment). Staff-edited tickets (`edited_at`) are no longer overwritten by traveler edits. Moving to another trip isn't included. Migration `20261223000400`, **live** (owner approved): applied to hosted and deployed.
- 2026-12-23: Owner: **each vehicle has its own passenger as driver** (one vehicle per line; driver takes its free place; older apps book without one and staff must choose before issuing). ID check at the booth is now a strip per discounted passenger with a red `ID not valid` button. Migration `20261223000500`, **live**.
- 2026-12-23: Owner: **company branches** with province, city/municipality and ZIP; the app shows only sailings handled by a branch in the passenger's own city or municipality, and nothing otherwise. Branches link to routes (`branch_routes`); registration creates the first; dashboard `/admin/branches`. Location from GPS (approximate only, `expo-location`) or picked by hand; barKode never receives or stores coordinates (Android's own geocoder names them). A detected place refreshes on launch and on return; a picked one stays. Places: generated `packages/shared/src/places-data.ts`. `@react-native-ml-kit/text-recognition` removed. Fingerprint now `8e1864dd…`: **needs a new APK**; the old build gets no more updates. Filtering is in the app only, so older apps still see every trip. Migration `20261223000600`, **live** (owner approved), with the four Sample Ferry Lines branches added on hosted (Batangas City, Calapan City, Matnog, Allen).
- 2026-12-23: Preview APK `ba73aa4f` (fingerprint `8e1864dd…`, channel `preview`) replaces `d427e6c8`: https://expo.dev/artifacts/eas/wOSh5G1GQm8Z0i8WMt29LMrlZeHsEoUphQfp_0NbFTc.apk (expires 2027-01-06). Dashboard deployed, CI green. GPS detection not yet tried on a phone.
- 2026-12-23: Owner: the app couldn't get their location. Cause not yet known. Published an update that retries, offers network location, reads the full address line, and shows the reason (including the names the phone returned).
- 2026-12-23: The location update did not fix detection. The owner paused mobile testing to continue in a new session; handoff written at the top of this file.
