# Ingredient editor, two-path batches, frozen profit and CRUD design

Date: 2026-11-23

## Intent

The owner wants day-to-day work to be faster and less error-prone: one place to edit every ingredient field, only two clear ways to create a batch, a stable profit figure per batch, and create/read/update/delete coverage across the app. Login currently fails because no database is configured; that is deployment configuration, not an application change.

## Approaches considered

1. **Extend the existing four-mode batch engine.** Rejected: the owner explicitly asked for two choices, and the UI already exposed four modes that users could not complete (no line editor).
2. **Derive profit from live tier prices.** Rejected: the owner said past profit must not change.
3. **Chosen: two batch paths + snapshots.** "Use a previous batch" copies an existing batch's lines and outputs and allows adding/editing lines; "New batch from scratch" takes explicit lines, product, tier, units and price. The selected selling price, unit count and computed profit are snapshotted on the batch row, so later price edits cannot alter history. "Save as template" writes a reusable recipe. Full CRUD is added where safe; ledger, audit, sales, transfers and movement rows remain immutable by design.

## Decisions and constraints

- "All permissions" referred to OpenCode tooling, not application roles. Application roles stay `admin`, `worker`, `alimentation`, with the existing cost/margin restrictions.
- Money and quantities remain decimal strings in JSON, `NUMERIC` in Postgres, computed with `decimal.js`. No float math.
- All stored quantities stay in base units (`gram`, `piece`, `fraction`, `flat`). Purchase-unit conversion is derived on entry.
- New purchase unit `carton` maps to the `piece` base family with a required pack size. `tray` remains an alias with the same behavior. `packet` keeps size, contents unit and optional fraction share. `litre`/`ml` map to `gram`.
- Ingredient metadata edits recompute current unit cost but never rewrite past stock movements. Crossing base families is rejected.
- Profit: `profit = (sale price snapshot × units snapshot) − total production cost snapshot`, stored with the batch. Zero/missing price yields `null` or `0`, never `NaN`.
- Deletion is guarded: ingredients with stock movements/recipe lines, products with batches, tiers with sales/outputs/transfers, recipes with batches, and batches with transfers/requests cannot be deleted. Users cannot delete themselves or the last active admin.
- All UI strings go in `lib/copy.ts`; tokens come from BUILD_GUIDE §11.2; 360px-first, 48px targets, bottom nav, sticky action bar, lucide icons via `components/icons.ts`.
- Login needs `apps/api/.env` with `DATABASE_URL` (and seed admin variables). Without it the API intentionally returns `UNAUTHENTICATED`; the web should say so plainly instead of "Login failed. Try again."

## Scope

- Domain: shared ingredient write schema, unit resolution additions, frozen profit helper, tests.
- API: unified ingredient create/update/delete; two-path batch service with line editor, snapshots, guarded update/delete; product and tier CRUD; clearer unauthenticated login message; supertest coverage.
- DB: migration adding `carton` to the purchase-unit enum, nullable batch `recipe_id`, and batch sale/profit snapshot columns.
- UI: shared ingredient form, stock adjustment layout, two-path batch screen with line editor and profit, batch delete/edit, product/tier CRUD page, copy updates, responsive checks.
- Docs: handoff lines in `STATUS.md` and `docs/AGENT_COORDINATION.md`.

## Non-goals

- No hosted DB credentials are created or guessed; the owner must supply them locally.
- No rewrite of the immutable stock ledger, audit log, sales, transfers or reconciliations.
- No change to role boundaries or PWA/theme tokens.
- No merge, push or worktree cleanup.
