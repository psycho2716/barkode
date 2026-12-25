# Agent rules for barKode

## Memory: read first, update with every change

1. **At the start of every session, read [`MEMORY.md`](MEMORY.md)** before doing anything else. It has the current state, what's done, what's left, the decisions taken and a dated log.
2. **Update `MEMORY.md` in the same commit** as any change to the project, or to its Supabase or Vercel setup (migrations applied, settings changed, env vars added, deployments). Update the state, the done and left lists, and add a dated log line (`YYYY-MM-DD`).
3. **Never put secrets in `MEMORY.md`** (or anywhere in the repo): no secret or service keys, signing keys, passwords or tokens. Publishable keys and project refs are fine.

## Source of truth

The Notion page *barKode implementation plan* defines the scope, stack, data model, flows, roles and phases. If the code must depart from it, record the decision and the reason in `MEMORY.md`.

## UI/UX work: always use the design skills

Whenever you create, design, redesign, review or conceptualize any UI/UX (web dashboard, passenger app, emails,
branding), use these skills, which are installed globally (`~/.claude/skills`):

1. **Plan:** `design-brief`, `information-architecture` (and `grill-me` / `design-flow` for bigger work) from
   julianoczkowski/designer-skills.
2. **Direction and system:** `frontend-design` (anthropics/skills), `ui-ux-pro-max` (plus `ui-styling`,
   `design-system`, `design`, `brand` where relevant), `design-tokens`, and `design-md` for the DESIGN.md.
3. **Build:** `shadcn-ui` (google-labs-code/stitch-skills) for dashboard components and patterns.
4. **Review before committing:** `design-review` and `web-design-guidelines` (vercel-labs/agent-skills).

If a skill is missing, install it with `npx skills add <repo> [--skill <name>] -g -y -a claude-code`
(repos: vercel-labs/agent-skills `web-design-guidelines`; google-labs-code/stitch-skills `shadcn-ui`, `design-md`;
julianoczkowski/designer-skills; nextlevelbuilder/ui-ux-pro-max-skill; anthropics/skills `frontend-design`).

## Wording on screens and emails

Applies to every surface: dashboard, passenger app, emails, and any new design. Check all of them when the owner asks for a wording change.

- A description says what the person can do or needs to know, in one short sentence. Cut explanations of how the system works.
- Public screens (sign-in, registration, password pages, emails) and their error messages never say which roles an account can have: no "admin", "staff" or "booth staff accounts". It tells intruders what the form accepts.

## Working rules

- Monorepo with pnpm workspaces: `apps/web` (Next.js), `apps/mobile` (Expo), `packages/shared`. Put business rules (fares, discounts, ages, QR payloads, validation) in `packages/shared` with Vitest tests, not in either app.
- Read `apps/web/AGENTS.md` before Next.js work and `apps/mobile/AGENTS.md` before Expo work; both frameworks have changed since most training data. In the app, add native packages with `EXPO_OFFLINE=1 pnpm exec expo install <pkg>` if api.expo.dev is unreachable.
- Money is integer centavos. Store times as UTC `timestamptz` and display them in `Asia/Manila`.
- Every table has Row Level Security. Seat counts change only through the ticket triggers, and the `trip_seat_counts_no_overbooking` check must never be loosened.
- Schema changes go in a new file in `supabase/migrations/` (never edit an applied one). Apply with `scripts/apply-migration.sh`, then run the Supabase security and performance advisors and fix or justify every finding in `MEMORY.md`.
- Secrets (the Supabase secret key, `QR_SIGNING_KEY`, SMTP passwords) are never printed, passed through tool calls or committed. Tell the user where to paste them, for example a Vercel env var marked Sensitive.
- Test against the hosted project only with clearly named test accounts (e.g. `barkode-test-*`), and delete them afterwards. Never weaken production auth settings without the user's explicit OK.
- Ask the user before deploying to Vercel (team "My Projects", region `sin1`, root directory `apps/web`) or building with EAS.
- Run `pnpm typecheck && pnpm lint && pnpm test` before committing.
- **Before opening a pull request that touches the app, shared package or database, test the Android app:** push the `claude/**` branch, wait for the *Android testers* workflow (`.github/workflows/android-testers.yml`), download `android-test-results` and look at the screenshots yourself; a green job alone is not proof. Extend `.github/android-testers/journey.py` to cover the screens you changed.

## Team roles (set by the project owner)

- **Lead developer: Sonnet.** The main session runs on Sonnet. It plans, does the hard parts, reviews all delegated work and is responsible for what is pushed.
- **Helpers: mainly Haiku.** Delegate easy and medium tasks with a clear spec to the `helper` agent. Check its results before relying on them.
- **Senior developer / advisor: Opus.** The built-in advisor tool runs on Opus (`advisorModel` in `.claude/settings.json`). Ask it, or the `senior-advisor` agent, before architecture, schema, security, auth or deployment decisions, when stuck after two attempts, and to review risky changes. It advises; the lead decides, and the user's instructions come first.

Definitions are in `.claude/agents/`.
