# barKode project memory

Read this at the start of every session. Update it in the same commit as any change to the project or its Supabase/Vercel setup. **No secrets here, ever.**

## Current state (2026-12-20)

- **Phase 1 (Setup): done**, except the Vercel project (deploying needs the user's OK) and EAS (needs the user's Expo account).
- **Phases 2–7, database side: done and applied to hosted** (migrations 200–600): roles, RLS, reservations, QR signing, booth, ID checks, counter view, analytics views. Covered by `supabase/tests/flows.test.sql`.
- **Web dashboard: done** (`apps/web`): staff sign-in, admin (analytics, schedules, routes & fares & services, vessels & classes & seats, discounts, accounts), booth (scan → issue → board, walk-ins), manifests with print view, ID review. 11 Playwright tests pass against a local stack (also in CI).
- **In progress:** passenger app screens, ESP32 firmware.

## Infrastructure

| Thing | Value |
| --- | --- |
| GitHub | `psycho2716/barkode`, branch `main` |
| Supabase project | `barKode`, ref `lydwdeksznektmfqhvbs`, region `ap-southeast-1` (Singapore), Postgres 17, org `csagnqqqdjwpymcovhnn` |
| Supabase URL | `https://lydwdeksznektmfqhvbs.supabase.co` |
| Publishable key | `sb_publishable_jLYelZ3l3cDrjt7rVaokeg_bL-fCTUL` (public, safe to commit) |
| DB password | Generated at creation, never stored or shown. Reset it in the Supabase dashboard if direct DB access is needed. |
| Vercel | Not created yet. Team "My Projects" (`team_Q9px3qP6lPfihARvSHw2WQTg`), region `sin1`, root `apps/web`. **Ask before deploying.** |
| EAS / Expo | Not set up. Needs the user's Expo account. |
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

## Done

- Monorepo: pnpm workspaces (`nodeLinker: hoisted` for Metro), `apps/web` (Next.js 16.5, Tailwind 4, React 19.3), `apps/mobile` (Expo SDK 58, RN 0.88, TS 6), `packages/shared`.
- `packages/shared`: constants, Zod schemas (traveler, reservation, walk-in, ID reading), fares (Manila-date age, discount eligibility, centavo rounding, totals), ID name matching, QR payload codec (base64url, no Buffer) and `@barkode/shared/server` HMAC-SHA256 signing/verification. 36 Vitest tests.
- Supabase schema: the plan's 15 tables + `trip_seat_counts`, the views `trip_availability` and `counter_board`, triggers that keep seat counts, RLS on every table with public read access to reference data, schedules and seat counts. Realtime publication on trips, trip_seat_counts, fares and service_rates.
- Seed: 4 ports, 4 routes (Batangas–Calapan, Matnog–Allen, both ways), 3 vessels, 3 classes, fares, 4 discount types, 4 service rates per route, 14 days of trips relative to the seed date.
- SQL test `supabase/tests/seat_counts.test.sql` (passes on hosted, rolled back).
- Web: Supabase SSR clients (`src/lib/supabase`), env helpers, `/api/health`, placeholder home page. Builds.
- Mobile: Supabase client with AsyncStorage, placeholder screen importing `@barkode/shared`. Android bundle exports.
- CI (`.github/workflows/ci.yml`): typecheck, lint, test and web build; plus a database job (Supabase CLI `db start` + `db reset`, SQL tests, `db lint` on the public schema only, because Supabase's own `extensions` schema fails the linter).
- README, AGENTS.md (with CLAUDE.md importing it) and this file.

## Left (by phase)

- **Phase 2:** profile-on-signup trigger; `is_staff()`/`is_admin()` helpers; RLS policies for all personal tables; re-grant insert/update/delete to `authenticated` where policies allow (Phase 1 revoked all writes from anon/authenticated); staff sign-in on web + `proxy.ts` session refresh; shadcn/ui init; admin CRUD screens; app sign-up/sign-in. Custom SMTP is needed before real passengers can sign up (the built-in mailer only reaches org members).
- **Phase 3:** Expo Router; `create_reservation` function (lock the trip, check seats, insert tickets and services, compute totals with shared rules); QR signing route on web; schedule screens with Realtime; reservation expiry (default 30 min before departure).
- **Phase 4:** booth screen (scan field, verify, issue, board), walk-ins, manifest print view. **Check real-phone scanning of a dense 10-passenger QR.** If it scans poorly, cap passengers lower or add a compact mode (reservation id + signature only, details loaded from the DB).
- **Phase 5:** ID upload (private bucket), ML Kit, mismatch flow and suspension, staff review list, Book again.
- **Phase 6:** ESP32 firmware reading `counter_board` (anon, publishable key) every 3 s.
- **Phase 7:** Recharts analytics views, Playwright, APK release.
- Mobile lint (`expo lint`) is not set up yet.

## Decisions and deviations from the plan

- **Money is integer centavos** (`*_centavos` columns), not decimal pesos.
- **Added a `trip_seat_counts` table** (16 tables, not 15), kept current by triggers on tickets, trips and vessel_seats. `trip_availability` is a security-invoker view over it. Why: under RLS a view over tickets would undercount for passengers, Realtime needs a table to stream, and the check `taken <= capacity` makes overbooking impossible even under races.
- **QR token** = `BK1.<base64url JSON>.<base64url HMAC-SHA256>`. Short keys, no ticket ids (the booth matches tickets by reservation id). A 10-passenger reservation with typical addresses fits the 2,953-byte limit but makes a dense code.
- **`counter_board` view** gives the ESP32 only trip id, origin port, departure and seats left.
- **Fare, discount, age and name-matching rules are authoritative in SQL** (they run inside the locked booking transaction and can't be bypassed); `packages/shared` mirrors them for previews, and both test suites use the same cases.
- **QR codes are signed in Postgres**, not a Next.js route: the HMAC-SHA256 key was generated inside the database and lives in Supabase Vault (`qr_signing_key`), so it is never seen, copied or set by anyone, and the app needs no web API. The token format is the one in `packages/shared/src/qr.ts`; a token signed in SQL verifies with `verifyQrToken` (checked 2026-12-20). **`QR_SIGNING_KEY` is therefore no longer needed.**
- **Discounts after an ID mismatch:** the details were replaced from the ID, so discounts the ID supports still apply (`id_status` mismatch + `verified_id_type` set).
- **Name matching:** every full word typed must be on the ID; extra ID words are allowed only for middle initials typed.
- **Walk-ins** are issued at once (paid at the booth). Staff check the physical ID for discounts; the age rule is still enforced.
- **Maintenance job** (pg_cron, every 5 min): boarding opens 60 min before departure; unpaid reservations expire 30 min before; at departure issued-but-not-boarded tickets become no-shows; after arrival issued reservations complete.
- **UI components are hand-written in the shadcn/ui style** (`apps/web/src/components/ui.tsx`) rather than generated by the shadcn CLI, whose registry isn't reachable from the cloud session; same Tailwind approach, no Radix dependency needed so far.
- **`cacheComponents` is off** in `next.config.ts`: every dashboard page is per-user and dynamic.
- **E2E tests refuse to run against a non-local Supabase** (`apps/web/e2e/env.ts`); they create and delete `barkode-test-*` accounts.
- **Open questions** were sent to the user on 2026-12-20. Until answered, these planned defaults apply: LED counter; pay at the booth; reservations expire 30 min before departure; Expo; USB keyboard-mode scanner; placeholder seed data; suspension at 3 mismatches (a mismatch re-prices but doesn't cancel); valid IDs PhilSys, driver's license, passport, UMID, postal, voter's, school, senior citizen and PWD IDs.

## Environment notes (Claude cloud sessions)

- The Supabase Management API is reachable (the proxy injects the token). `<ref>.supabase.co` is **not** on the "biosched" environment's allow-list yet; propose adding it when the apps need to talk to the project from here.
- api.expo.dev is blocked: use `EXPO_OFFLINE=1` with `expo install` / `expo export`.
- Docker works if you start it: `dockerd &`, then `pnpm exec supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta`. Test locally with `pnpm db:test`; never run `flows.test.sql` against hosted (it inserts auth users, though it rolls back).
- `lydwdeksznektmfqhvbs.supabase.co` was added to the "My Projects" cloud environment's allow-list on 2026-12-20.

## Log

- 2026-12-20: Web dashboard built (Next 16, hand-written shadcn-style components, Recharts); Playwright e2e suite (11 tests) passing locally; CI e2e job added; `QR_SIGNING_KEY` dropped from env.
- 2026-12-20: Phases 2–7 database work: migrations 200–600 applied to hosted and recorded; advisors run (see above); flows test added; shared ID-text parser and Manila time helpers; TS rules aligned with SQL.
- 2026-12-20: Phase 1. Created the Supabase project `lydwdeksznektmfqhvbs` (Singapore). Scaffolded the monorepo, shared package and tests, applied `20261220000100_initial_schema` and the seed, and ran the advisors (INFO only). Added CI, README, AGENTS.md and MEMORY.md. Sent the open questions to the user.
