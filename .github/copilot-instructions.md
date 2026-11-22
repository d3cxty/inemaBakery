# Agent rules — inema-bakery
Read order: docs/ORIGINAL_PLAN.md -> docs/UI_OVERHAUL_GUIDE.md -> docs/GAP_CLOSURE_GUIDE.md -> AGENTS.md -> STATUS.md -> docs/AGENT_COORDINATION.md. Work the first unchecked task in docs/GAP_CLOSURE_GUIDE.md; for every UI task also follow docs/UI_OVERHAUL_GUIDE.md. Append one progress line per task to docs/AGENT_COORDINATION.md.

## Non-negotiables
- The owner's original plan in docs/ORIGINAL_PLAN.md is the source of truth. docs/BUILD_GUIDE.md is historical and loses wherever they conflict.
- Auth is phone + hashed PIN (`phone` normalized as `078...`/`+25078...`, `pin_hash`), with per-account activation and roles `admin`, `worker`, `alimentation`. Never store plain-text PINs.
- Enforce roles in every API route and UI route. Never return ingredient cost sheets or profit/margin reports to non-`admin` roles. `worker`/`alimentation` cannot modify `unit_cost_rwf`, `price_tiers`, or delete ledger/audit rows.
- All quantities stored in BASE units: gram, piece, fraction, flat. Never store kg/L/sack/packet/fraction-of-packet as the stored quantity; convert on entry.
- Money and quantities: decimal.js in code, NUMERIC in Postgres. Never JS float math on money or ingredient math.
- Every stock change goes through the stock_movements ledger inside a DB transaction. Ledger rows are immutable; `unit_cost_at_move_rwf` is frozen so past batch costs never shift.
- Low or negative recorded stock produces a warning with shortfall details but must NOT block a worker from logging a batch.
- Prices are nullable. Missing price => show "price missing", never 0.
- Architecture: Express API (apps/api) + Next.js UI (apps/web) + shared pure package (packages/domain). The web app never touches the DB and has no server actions/route handlers for business logic.
- Express routes are thin: validate with Zod (schemas in packages/domain) -> call a service, return JSON. All DB access and business rules live in apps/api/src/services. Pure logic lives in packages/domain with tests written FIRST (TDD). No business math in components.
- API conventions: base path /api/v1; decimals are JSON strings; errors are { error: { code, message, details? } }; low stock is a warning, not a 409 block; every route has a supertest test (happy path + validation error + unauthenticated + forbidden-for-role where relevant).
- Batch cost is always recomputed from actual ingredient lines plus overhead. One-off overrides never mutate the saved recipe unless explicitly saved.
- A shop transfer is never revenue; sales are recorded only when sold. Unsold value is never mixed into realized revenue. Zero revenue yields 0.0% or N/A, never NaN/Infinity.
- Path map: guide paths src/db, src/services, src/routes = apps/api/src/...; src/domain = packages/domain/src; src/app, src/components, src/lib = apps/web/src/...
- TypeScript strict. No `any`. No unused code.

## Workflow per task
1. Read the task in docs/GAP_CLOSURE_GUIDE.md and the matching section of docs/ORIGINAL_PLAN.md. For UI tokens/layout details only, use docs/BUILD_GUIDE.md section 11.
2. Write failing tests (where the task says so), then implement.
3. Run: pnpm lint && pnpm typecheck && pnpm test. All must pass.
4. Commit: `feat|fix|test|chore(scope): message`.
5. Tick the task in docs/GAP_CLOSURE_GUIDE.md and add ONE handoff line to STATUS.md (what changed, anything unfinished, any decision made).
6. Stop and report if blocked. Do not invent requirements. Questions listed in docs/ORIGINAL_PLAN.md section 7 must be asked, not guessed. Do not change the schema without noting it in STATUS.md.

## Skills / tooling (OpenCode)
- At the start of a session, list the available skills. If the superpowers skills are present, use them: brainstorming before new features, writing-plans for multi-step tasks, test-driven-development for domain/services code, verification before claiming done.
- If a frontend/design skill is present, load it before building or restyling any UI screen.
- If a skill is not installed, continue without it. Do not stall, and do not guess install commands: check the skill's own README.

## UI rules (design system: BUILD_GUIDE section 11 — follow it for every UI task; behavior: ORIGINAL_PLAN)
- App name is INEMA BAKERY everywhere (title, header, login, PWA manifest).
- Design at 360px width first; bottom tab bar on phones, sidebar from 768px up. Tap targets >= 48px.
- Icons: lucide-react only, imported via src/components/icons.ts. Never emoji as icons. Icon-only buttons need aria-label. Nav items always show icon + text label.
- Number inputs: inputMode="decimal"/"numeric"; use steppers for counts. Primary action sits in a sticky bar above the bottom nav.
- Show conversions live ("1 kg = 1,000 g"). All money via lib/format.ts ("RWF 127,500"); unit costs up to 4 decimals.
- Every screen has loading (skeleton), empty (invites an action) and error (says what happened + how to fix) states.
- All UI strings live in lib/copy.ts. Sentence case, active verbs ("Save batch", not "Submit").
- Hide staff-only cost/margin UI and data for roles that must not see it.
- Use tokens from BUILD_GUIDE section 11.2 only. No ad-hoc colors, no one-off radii, no gratuitous animation.
- OpenCode: load the design/frontend skill before any UI task.
