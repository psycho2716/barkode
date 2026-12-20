# barKode

**barKode: An Android-Based Automation System for Ferry Ticketing and Passenger Boarding using QR Code Technology**

Passengers reserve ferry tickets in an Android app and get a signed QR code per reservation. At the booth, one scan fills in the trip manifest. The ferry company runs schedules, fares and analytics from a web dashboard, and an ESP32 LED counter shows walk-ins how many seats are left.

The full plan (scope, data model, flows, roles and phases) is the Notion page *barKode implementation plan*. Project state and the working log are in [`MEMORY.md`](MEMORY.md).

## Repository layout

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js 16 + Tailwind dashboard for the ferry company: admin screens, booth screen, manifests. Deployed on Vercel. |
| `apps/mobile` | Expo (React Native) passenger app, built to an APK with EAS Build. |
| `packages/shared` | Zod schemas, types, and the fare, discount, age, ID-matching and QR payload rules shared by both apps. `@barkode/shared/server` holds the HMAC-SHA256 QR signing (server only). |
| `supabase/migrations` | Postgres schema, applied in order. |
| `supabase/seed.sql` | Sample ports, routes, vessels, classes, fares, discounts, service rates and 14 days of trips. |
| `supabase/tests` | SQL tests (seat counts, no overbooking). |
| `scripts` | Helpers for applying migrations to the hosted project through the Supabase Management API. |
| `firmware` | ESP32 seat counter (Phase 6; not created yet). |

## Stack

TypeScript everywhere except the counter firmware (Arduino C++). Supabase (Postgres, Auth, Storage, Realtime) in Singapore (`ap-southeast-1`) is the only backend. Money is stored as integer centavos; times as UTC, shown in Asia/Manila.

## Getting started

Requirements: Node 22+, pnpm 10 (`corepack enable`).

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local     # then fill in the server secrets
pnpm dev:web                                       # http://localhost:3000
pnpm dev:mobile                                    # Expo dev server
```

Checks (the same ones CI runs):

```bash
pnpm typecheck
pnpm lint
pnpm test          # Vitest
pnpm build:web
```

### Database

Hosted project: `barKode` (`lydwdeksznektmfqhvbs`, Singapore).

- **Local:** `pnpm exec supabase db start && pnpm exec supabase db reset` (needs Docker) applies the migrations and seed. Then run `psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/tests/seat_counts.test.sql`.
- **Hosted:** add a migration file under `supabase/migrations/`, then run `scripts/apply-migration.sh supabase/migrations/<file>.sql`. It runs the file in a transaction and records it in `supabase_migrations.schema_migrations`. Use `scripts/sb-query.sh <file.sql>` for ad-hoc SQL. Both need `SUPABASE_ACCESS_TOKEN` (a personal access token). After any schema change, run the Supabase security and performance advisors.

### Environment variables

| Variable | Where | Secret? |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | web | No |
| `SUPABASE_SECRET_KEY` | web (server) | **Yes**: on Vercel, mark it Sensitive |
| `QR_SIGNING_KEY` | web (server) | **Yes**: generate with `openssl rand -base64 48`; on Vercel, mark it Sensitive |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | mobile (optional overrides) | No |

Never commit secrets. `.env*` files are git-ignored except `.env.example`.

## Phases

1. Setup: monorepo, Supabase project, schema and seed, tests, CI.
2. Accounts and shipping information: Auth, roles, RLS, admin screens.
3. Passenger app core: live schedules, travelers, reservations, signed QR.
4. Booth screen and manifest: scan, issue, board, walk-ins, print view (demo gate).
5. Discounts and re-reservation: ID upload, ML Kit reading, mismatch handling, staff review.
6. IoT ticket counter: ESP32 + MAX7219 firmware.
7. Analytics, Playwright tests, acceptance testing, APK release.
