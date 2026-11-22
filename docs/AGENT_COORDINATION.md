# AGENT_COORDINATION.md — implementer / reviewer handoff

This file is a **communication channel**, not a code file. The implementing
agent writes progress here; the reviewing agent (OpenCode) reads it and audits
the repo on request. The reviewer does **not** edit application code.

## For the implementing agent

Read this file before starting each task. After completing each task, append
exactly one line to the log below:

```text
YYYY-MM-DD | Task N | files changed | pnpm check: pass/fail | defaults applied (Dn) | notes
```

Rules:

- Also tick the task in `docs/GAP_CLOSURE_GUIDE.md` and add one handoff line to
  `STATUS.md`. This file is in addition to those, not a replacement.
- If you hit a case not covered by defaults D1–D15 in `docs/ORIGINAL_PLAN.md`,
  append `BLOCKED: <what and why>` here, leave the task unticked, and stop.
- Never modify this file to claim work you did not do. The reviewer checks the
  commits and tests.

## For the reviewer (OpenCode, read-only on code)

When the owner returns and asks for an audit, verify against this checklist and
report findings in chat; do not fix code unless explicitly asked:

### Scope

- [ ] Every task in `GAP_CLOSURE_GUIDE.md` is ticked and has a matching commit.
- [ ] No 3-day/MVP shortcuts; no shared PIN; no hardcoded golden totals.
- [ ] `BUILD_GUIDE.md` was used only for token values in section 11.2.

### Auth and roles

- [ ] Phone + hashed PIN; `078...` and `+25078...` both normalize to `078...`.
- [ ] No plain-text PIN anywhere; `pin_hash` never in any response.
- [ ] `active` flag, rate limit, signed httpOnly session cookie.
- [ ] `admin` / `worker` / `alimentation` enforced in every API route and UI route.
- [ ] No cost/margin fields returned to `worker` or `alimentation`.
- [ ] Only `admin` edits `unit_cost_rwf`, price tiers, users, settings.

### Stock and math

- [ ] Only `gram` / `piece` / `fraction` / `flat` stored; purchases converted on entry.
- [ ] All money/quantity math uses Decimal/NUMERIC, no JS float math.
- [ ] Every stock change is one ledger row in a transaction; ledger immutable.
- [ ] `unit_cost_at_move_rwf` frozen; past batch costs never shift.
- [ ] Low/negative stock warns with shortfalls but never returns 409 or blocks.

### Batch and workflow

- [ ] All four modes: default, inline override, custom, reverse calculator.
- [ ] Batch cost recomputed from actual lines + overhead; one-off overrides do not mutate recipes.
- [ ] Requests, transfers, shop stock balance, sales and end-of-day reconciliation work.
- [ ] Transfer never counted as revenue; unsold never counted as realized revenue.
- [ ] Zero revenue gives `0.0%`/`N/A`, never `NaN`/`Infinity`.

### UI

- [ ] Bottom nav at 360px, sidebar from 768px, 48px targets, safe-area padding.
- [ ] Card-based screens with stock-level indicators and status pills.
- [ ] Loading, empty and error states on every screen.
- [ ] All strings in `lib/copy.ts`; icons only via `components/icons.tsx`; tokens only.
- [ ] Screens checked at 360px and 1024px with no horizontal scroll.

### Verification

- [ ] `pnpm lint && pnpm typecheck && pnpm test` passes from a clean checkout.
- [ ] Supertest coverage includes happy path, 400, 401 and 403 per route.
- [ ] Each applied default D1–D15 is recorded in `STATUS.md`.

## Progress log

(date | task | files | pnpm check | defaults | notes)
