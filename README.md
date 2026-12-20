<p align="center"><img src="branding/barkode-logo.svg" width="120" alt="barKode logo"></p>

# barKode

**barKode: An Android-Based Automation System for Ferry Ticketing and Passenger Boarding using QR Code Technology**

Passengers reserve ferry tickets in an Android app and get a signed QR code per reservation. At the booth, one scan fills in the trip manifest. The ferry company runs schedules, fares and analytics from a web dashboard, and an ESP32 LED counter shows walk-ins how many seats are left.

The full plan (scope, data model, flows, roles and phases) is the Notion page *barKode implementation plan*. Project state, decisions and the working log are in [`MEMORY.md`](MEMORY.md).

## What's in it

| Part | Path | Highlights |
| --- | --- | --- |
| Passenger app (Android) | `apps/mobile` | Expo SDK 58 + Expo Router. Sign-up and sign-in, live schedules with seats left (Realtime), fares and services, travelers, reservations of 1–10 tickets with vehicles, signed QR code, cancel, My trips, Book again, ID photo upload with on-device ML Kit reading. |
| Web dashboard | `apps/web` | Next.js 16 + Tailwind on Vercel. Booth screen (USB scanner → verify → issue → board, walk-ins), trip manifests with a print view, ID review list, and for admins: analytics (Recharts), schedules, routes and fares, services, vessels and seats, discounts, accounts. |
| Shared rules | `packages/shared` | Zod schemas, generated database types, fare/discount/age rules, ID name matching, ML Kit ID-text parser, QR payload codec and verifier, Manila time helpers. |
| Database | `supabase/` | Postgres schema, RLS on every table, booking and booth functions, QR signing with a Vault-held key, scheduled maintenance, analytics views, seed data, SQL tests. |
| Seat counter | `firmware/` | ESP32 + MAX7219 sketch reading the public `counter_board` view every 3 s. |

## How it works

- **Reservations** go through `create_reservation`, which locks the trip, checks the traveler belongs to the caller, prices each ticket with the fare rules (discounts only for verified IDs) and inserts tickets. Seat counts are kept by triggers, and a check constraint makes overbooking impossible.
- **QR codes** are `BK1.<base64url JSON>.<HMAC-SHA256>`, signed inside Postgres with a key generated into Supabase Vault (no one ever handles it). The booth's `booth_scan` checks the signature, then the reservation's current status, so edited, foreign, cancelled, expired and used codes are refused.
- **ID checks**: the app reads the name and birth date with ML Kit on the phone; `submit_id_reading` compares them. A match verifies the traveler. A mismatch replaces the details with the ID's, drops unsupported discounts, re-prices unpaid tickets, and counts toward suspension at 3. Unreadable twice goes to staff review.
- **Maintenance** (pg_cron, every 5 min): boarding opens an hour before departure, unpaid reservations expire 30 minutes before it, no-shows are marked at departure, and trips complete on arrival.
- **Companies and roles**: every vessel, route, trip and ticket belongs to a ferry company. Staff and admins belong to one company and see only its data; passengers belong to none and can book with any company. Enforced by Row Level Security and checked again in every function (a booth refuses another company's QR codes).

## Getting started

Requirements: Node 22+, pnpm 10 (`corepack enable`). Docker is needed only for the local Supabase stack.

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local     # hosted project's public values
pnpm dev:web                                       # http://localhost:3000
pnpm dev:mobile                                    # Expo dev server
```

The app's camera ID reading (ML Kit) is a native module, so test it in a development build or the APK, not Expo Go. In Expo Go, ID photos are treated as unreadable (retake, then staff review).

### Checks

```bash
pnpm typecheck && pnpm lint && pnpm test           # TypeScript, ESLint, Vitest (shared rules)
pnpm build:web
```

With a local Supabase stack (Docker):

```bash
pnpm exec supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta
pnpm db:test                                        # SQL tests: every flow as the real API roles
# point apps/web/.env.local at the local stack (see .github/workflows/ci.yml, job e2e), then:
pnpm build:web && pnpm --filter @barkode/web test:e2e   # Playwright: booth and admin flows
```

The Playwright suite creates and deletes `barkode-test-*` accounts and refuses to run against anything but a local stack. CI runs all of the above on every push and pull request.

### Database changes

Hosted project: `barKode` (`lydwdeksznektmfqhvbs`, Singapore). Add a new file under `supabase/migrations/` (never edit an applied one), test it locally with `supabase db reset` and `pnpm db:test`, then apply it with `scripts/apply-migration.sh supabase/migrations/<file>.sql` (needs `SUPABASE_ACCESS_TOKEN`), run the Supabase security and performance advisors, and regenerate types with `pnpm gen:types`.

### Ferry companies

barKode serves many ferry companies. A company registers itself at **/register** on the dashboard
(https://barkode-ferry.vercel.app/register): the form creates the company and its first admin account, and seeds the
standard fare types (regular, student, senior, PWD) and three accommodation classes. That admin then adds vessels,
routes, fares and schedules and creates booth staff accounts on the Accounts page. Each company's staff see only
their own trips, tickets, passengers and analytics; passengers see every company's trips in the app.

### Environment variables

| Variable | Where | Secret? |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | web | No |
| `SUPABASE_SECRET_KEY` | web (server), only for "Create staff account" | **Yes**: on Vercel, mark it Sensitive |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | mobile (defaults to the hosted project) | No |

Never commit secrets. `.env*` files and `firmware/**/config.h` are git-ignored.

### Releasing

- **Web**: live at **https://barkode-ferry.vercel.app** (Vercel project `barkode`, root `apps/web`, region `sin1`). Every push to `main` deploys production; previews sit behind Vercel Authentication.
- **Android APK**: `cd apps/mobile && npx eas-cli@latest build -p android --profile preview` (internal APK) or `--profile production`. Needs an Expo account (`eas login`, then `eas init` once).
- **Counter**: see [`firmware/README.md`](firmware/README.md).

## Privacy

Passenger names, birth dates and ID photos are personal information under the Data Privacy Act of 2012 (RA 10173). Passengers see only their own data. ID photos are in a private bucket that staff open through 10-minute signed links. QR codes carry only manifest fields (never ID numbers or photos), and every ticket records who entered, issued and boarded it, and when.
