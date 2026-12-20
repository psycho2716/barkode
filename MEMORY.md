# barKode project memory

Read this at the start of every session. Update it in the same commit as any change to the project or its Supabase/Vercel setup. **No secrets here, ever.**

## Current state (2026-12-20)

- **Phase 1 (Setup): done**, except the Vercel project (deploying needs the user's OK) and EAS (needs the user's Expo account).
- **Next: Phase 2.** Auth, roles, RLS policies and the admin screens.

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

Secrets still to be set by the user (when the web app is deployed): `SUPABASE_SECRET_KEY` and `QR_SIGNING_KEY`, as Vercel env vars marked Sensitive. Not needed until Phase 3/4.

## Applied migrations (hosted)

| Version | Name | Applied |
| --- | --- | --- |
| 20261220000100 | initial_schema | 2026-12-20, via `scripts/apply-migration.sh` and recorded in `supabase_migrations.schema_migrations`; seed loaded (168 trips) |

Advisors after 20261220000100: no WARN/ERROR. INFO only:
- `rls_enabled_no_policy` on profiles, travelers, id_verifications, reservations, reservation_services and tickets: intentional, locked until Phase 2 policies.
- `unused_index` on foreign-key indexes: the database is new and empty; keep them.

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
- **Open questions** were sent to the user on 2026-12-20. Until answered, these planned defaults apply: LED counter; pay at the booth; reservations expire 30 min before departure; Expo; USB keyboard-mode scanner; placeholder seed data; suspension at 3 mismatches (a mismatch re-prices but doesn't cancel); valid IDs PhilSys, driver's license, passport, UMID, postal, voter's, school, senior citizen and PWD IDs.

## Environment notes (Claude cloud sessions)

- The Supabase Management API is reachable (the proxy injects the token). `<ref>.supabase.co` is **not** on the "biosched" environment's allow-list yet; propose adding it when the apps need to talk to the project from here.
- api.expo.dev is blocked: use `EXPO_OFFLINE=1` with `expo install` / `expo export`.
- No Docker daemon in the container. Test SQL on hosted inside `begin … rollback`, or rely on the CI database job.

## Log

- 2026-12-20: Phase 1. Created the Supabase project `lydwdeksznektmfqhvbs` (Singapore). Scaffolded the monorepo, shared package and tests, applied `20261220000100_initial_schema` and the seed, and ran the advisors (INFO only). Added CI, README, AGENTS.md and MEMORY.md. Sent the open questions to the user.
