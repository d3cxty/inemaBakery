# Agent rules — inema-bakery
Read order: docs/BUILD_GUIDE.md -> AGENTS.md -> STATUS.md. Work the first unchecked task in STATUS.md.

## Non-negotiables
- All quantities stored in BASE units: g, ml, pc. Never store kg/L/sack quantities.
- Money and quantities: decimal.js in code, NUMERIC in Postgres. Never JS float math on money.
- Every stock change goes through the stock_movements ledger inside a DB transaction. Ledger rows are never updated or deleted.
- Prices are nullable. Missing price => show "price missing", never 0.
- Architecture: Express API (apps/api) + Next.js UI (apps/web) + shared pure package (packages/domain). The web app never touches the DB and has no server actions/route handlers for business logic.
- Express routes are thin: validate with Zod (schemas in packages/domain) -> call a service, return JSON. All DB access and business rules live in apps/api/src/services. Pure logic lives in packages/domain with tests written FIRST (TDD). No business math in components.
- API conventions: base path /api/v1; decimals are JSON strings; errors are { error: { code, message, details? } }; 409 INSUFFICIENT_STOCK lists shortfalls; every route has a supertest test (happy path + validation error + auth required).
- Path map: guide paths src/db, src/services, src/routes = apps/api/src/...; src/domain = packages/domain/src; src/app, src/components, src/lib = apps/web/src/...
- TypeScript strict. No `any`. No unused code.

## Workflow per task
1. Read the task + the relevant section of docs/BUILD_GUIDE.md.
2. Write failing tests (where the task says so), then implement.
3. Run: pnpm lint && pnpm typecheck && pnpm test. All must pass.
4. Commit: `feat|fix|test|chore(scope): message`.
5. Tick the task in STATUS.md and add ONE handoff line (what changed, anything unfinished, any decision made).
6. Stop and report if blocked. Do not invent requirements; do not change the schema without noting it in STATUS.md.

## Skills / tooling (OpenCode)
- At the start of a session, list the available skills. If the superpowers skills are present, use them: brainstorming before new features, writing-plans for multi-step tasks, test-driven-development for domain/services code, verification before claiming done.
- If a frontend/design skill is present, load it before building or restyling any UI screen.
- If a skill is not installed, continue without it. Do not stall, and do not guess install commands: check the skill's own README.

## UI rules (full spec: BUILD_GUIDE section 11 — follow it for every UI task)
- App name is INEMA BAKERY everywhere (title, header, login, PWA manifest).
- Design at 360px width first; bottom tab bar on phones, sidebar from 768px up. Tap targets >= 48px.
- Icons: lucide-react only, imported via src/components/icons.ts. Never emoji as icons. Icon-only buttons need aria-label. Nav items always show icon + text label.
- Number inputs: inputMode="decimal"/"numeric"; use steppers for counts. Primary action sits in a sticky bar above the bottom nav.
- Show conversions live ("1 sack x 50 kg = 50,000 g"). All money via lib/format.ts ("RWF 127,500"); unit costs up to 4 decimals.
- Every screen has loading (skeleton), empty (invites an action) and error (says what happened + how to fix) states.
- All UI strings live in lib/copy.ts. Sentence case, active verbs ("Save batch", not "Submit").
- Use tokens from section 11.2 only. No ad-hoc colors, no one-off radii, no gratuitous animation.
- OpenCode: load the design/frontend skill before any UI task.
