# INEMA BAKERY — Original Plan Implementation Guide

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **DATABASE WARNING — READ FIRST.** The running app uses Aiven via `DATABASE_URL`
> in `apps/api/.env`. Do **not** start Docker Postgres. `TEST_DATABASE_URL` is
> unset, so the `localhost:5433` fallback in `schema.test.ts` is stale. Never run
> migration or seed tests against the live Aiven database — they write data. If
> no separate test database URL is supplied, leave DB integration tests written,
> mark them blocked in `docs/AGENT_COORDINATION.md`, and continue with unit tests.

**Goal:** Replace the current single-PIN, g/ml/pc bakery skeleton with the owner's original plan: phone+PIN roles, gram/piece/fraction/flat inventory, four batch modes, bakery-to-shop workflow, and full profit/margin reporting.

**Architecture:** Keep the pnpm monorepo split — pure math in `packages/domain`, all DB access and business rules in `apps/api/src/services`, thin Zod-validated routes, and a Next.js UI that only calls the API. Add users/roles, per-batch line snapshots, requests, transfers, shop stock and audit tables through new Drizzle migrations; do not rewrite history in the existing ledger.

**Tech Stack:** TypeScript strict, Express + Drizzle + Postgres, Zod, decimal.js, Vitest + supertest, Next.js App Router + TanStack Query + Tailwind, lucide-react.

**Spec:** `docs/ORIGINAL_PLAN.md`. The read order is `docs/ORIGINAL_PLAN.md` → `docs/UI_OVERHAUL_GUIDE.md` → this file → `AGENTS.md` → `STATUS.md`. For every UI task, `docs/UI_OVERHAUL_GUIDE.md` is authoritative on layout, navigation, components and visual details. `docs/BUILD_GUIDE.md` is used **only** for token values (section 11.2) and historical context.

---

## Global Constraints

- Auth is phone + hashed PIN (`phone` normalized as `078...`/`+25078...`, `pin_hash`), per-account activation, roles `admin` / `worker` / `alimentation`.
- Never return ingredient cost sheets or profit/margin reports to non-`admin` roles. `worker` and `alimentation` can never modify `unit_cost_rwf`, `price_tiers`, or delete ledger/audit rows.
- All quantities are stored in base units: **gram, piece, fraction, flat**. `kg`, `g` packs, `0.10` shares and piece counts are purchase units converted on entry.
- Money and quantities use `decimal.js` in code and `NUMERIC` in Postgres. No JS float math on money or ingredient quantities.
- Every stock change goes through `stock_movements` inside one DB transaction. Ledger rows are immutable and `unit_cost_at_move_rwf` is frozen.
- Low or negative recorded stock produces warnings with shortfall details but never blocks batch logging.
- Prices are nullable: missing price is reported as `price missing`, never `0`.
- Batch cost is recomputed from actual ingredient lines plus overhead. One-off overrides never mutate the saved recipe unless explicitly saved.
- A `shop_transfer` is never revenue. Unsold value is never mixed into realized revenue. Zero revenue returns `0.0%` or `N/A`, never `NaN`/`Infinity`.
- API base path `/api/v1`; decimals are JSON strings; errors are `{ error: { code, message, details? } }`.
- Every route has supertest tests: happy path, validation error (400), unauthenticated (401), and forbidden-for-role (403) where relevant.
- TypeScript strict: no `any`, no unused code. Pure logic has failing tests written first.
- Run `pnpm lint && pnpm typecheck && pnpm test` before every commit. Commit as `feat|fix|test|chore(scope): message`. Tick this file and append one handoff line to `STATUS.md` per task. Stop and report if blocked.

## Review Focus

These are the inputs the spec does not spell out but that will break real use if guessed wrong. Each has a test pinned to its owning task.

1. **Recorded stock is low or negative** → batch still logs, with warnings listing shortfalls; never a 409. Tested in Task 7.
2. **Total revenue is zero** → margin and cost-to-revenue return `0.0%` or `N/A`, never `NaN`/`Infinity`. Tested in Task 10.
3. **A `worker` or `alimentation` user requests cost/margin data or tries to change a tier/unit cost** → 403 and no sensitive fields in the response. Tested in Task 4.
4. **A shop transfer is recorded before any sale** → revenue stays zero and shop stock increases. Tested in Task 9.
5. **A worker tweaks one ingredient weight for one batch** → saved recipe unchanged; the batch stores its own lines and cost. Tested in Task 7.

---

## Current state (verify before starting)

- `pnpm check` passes; Aiven migrations are applied.
- Auth: shared PIN `1234`, signed cookie. No users, roles, requests, transfers or shop tables.
- Domain: `BaseUnit = "g" | "ml" | "pc"`; `resolvePurchaseUnit`, `unitCost`, `toBase`, `fromBaseForDisplay`; `effectiveUnitCost`, `lineCost`, `batchCost`, `perUnitCost`, `tierUnitCosts`, `profit`, `weightedAverageCost`.
- Schema: `stock_movements` already has `unit_cost_at_move_rwf` and `total_cost_rwf`; `ingredients` has a `stock_non_negative` check that must be removed.
- Work by other agents may be in flight (seed files were edited on 2026-11-22). Re-read the files before editing them; never overwrite someone else's uncommitted work.

## Blocked questions

A task marked **BLOCKED ON Qn** references `docs/ORIGINAL_PLAN.md` section 7. The owner has delegated those decisions: apply the matching **Dn default** from "Approved defaults for autonomous execution" in that section, record the applied default in `STATUS.md`, and keep going. Do not stop for a covered question. Stop only for a case not covered by D1–D15.

---

## File structure

```
packages/domain/src/
  units.ts            # new base units, purchase conversion, toBase
  costing.ts          # add batch estimate helpers, safe percentage math
  schemas.ts          # shared Zod for auth, stock, batches, requests, sales
  types.ts            # shared DTO types
apps/api/src/
  db/schema.ts        # users, roles, requests, transfers, shop stock, audit, batch lines
  db/migrations/      # new Drizzle migration(s), never edit applied ones
  middleware/auth.ts  # session + role guard
  middleware/error.ts # NOT_FOUND, CONFLICT, FORBIDDEN, VALIDATION_ERROR
  routes/             # auth, users, ingredients, prices, stock, products,
                      # recipes, production, requests, transfers, shop, reports,
                      # settings, audit, health
  services/           # one service per route group; all DB access here
  config.ts           # APP_PIN retired; SESSION_SECRET, DB, WEB_ORIGIN
apps/web/src/
  app/(app)/...       # role-gated screens
  components/         # AppShell, role-aware nav, sheets
  lib/api.ts          # typed client, sends phone/PIN session cookie
  lib/copy.ts         # all strings
tests/                # colocated Vitest + supertest + TEST_DATABASE_URL
```

---

## Phase 1 — Domain and database foundation

### Task 1: Base units and conversion

**Files:** `packages/domain/src/units.ts`, `packages/domain/tests/units.test.ts`, `packages/domain/src/index.ts`

**Interfaces:**
- Consumes: `decimal.js`.
- Produces:
  - `type BaseUnit = "gram" | "piece" | "fraction" | "flat"`
  - `type InputUnit = BaseUnit | "kg" | "g" | "ml" | "l" | "pc"`
  - `resolvePurchaseUnit(type, opts?: { size?: Decimal.Value; packetBase?: BaseUnit; packetShare?: Decimal.Value }): { baseUnit: BaseUnit; baseQtyPerPurchaseUnit: Decimal }`
  - `unitCost(price: Decimal.Value | null, baseQtyPerPurchaseUnit: Decimal.Value): Decimal | null`
  - `toBase(qty: Decimal.Value, from: InputUnit, ingredientBase: BaseUnit): Decimal`
  - `fromBaseForDisplay(qtyBase: Decimal.Value, base: BaseUnit): { value: Decimal; unit: string }`

- [x] **Step 1: Write failing tests in `packages/domain/tests/units.test.ts`**
  Assert: `resolvePurchaseUnit("kg").baseQtyPerPurchaseUnit === 1000` with `baseUnit "gram"`; `resolvePurchaseUnit("packet", { size: 500, packetBase: "gram" }) === 500 gram`; `resolvePurchaseUnit("packet", { packetShare: "0.10", packetBase: "fraction" }) === 0.1 fraction`; `resolvePurchaseUnit("piece") === 1 piece`; `toBase("1.5","kg","gram") === 1500`; `toBase("2","pc","piece") === 2`; `toBase("1","kg","ml")` throws "unit family mismatch"; `unitCost(null,1000) === null`.
- [x] **Step 2: Run `pnpm --filter @inema/domain test` and confirm the new tests fail.**
- [x] **Step 3: Implement the signatures above in `units.ts`.** Keep all math in `Decimal`. Map `g/kg` to the `gram` family, `ml/l` to none of the new stored bases (throw), `pc` to `piece`, `fraction` and `flat` to themselves.
- [x] **Step 4: Run `pnpm --filter @inema/domain test`; all tests pass.**
- [x] **Step 5: Commit** `test(domain): gram piece fraction flat unit conversions`.

### Task 2: Schema migration for the new plan

**Files:** `apps/api/src/db/schema.ts`, new file in `apps/api/src/db/migrations/`, `apps/api/src/db/migrations/meta/`

**Interfaces:**
- Consumes: Task 1 `BaseUnit`.
- Produces: Drizzle tables `users`, `roles` enum, `productionRequests`, `shopTransfers`, `shopStock`, `auditLog`, `productionBatchItems`; `baseUnit` enum values `["gram","piece","fraction","flat"]`; `type Role = "admin" | "worker" | "alimentation"`.

**BLOCKED ON Q5, Q6, Q8, Q10, Q12** (base-unit migration, batch snapshots, request cardinality, leftover handling, audit scope). Do not start until answered. When unblocked:

- [x] **Step 1: Write a migration test** that applies all migrations to a fresh test database and asserts the new tables and enum values exist, and that `stock_movements` still rejects `UPDATE`/`DELETE` via the append-only trigger.
- [x] **Step 2: Run it and confirm it fails.**
- [x] **Step 3: Add the new tables and enums in `schema.ts` and generate a new Drizzle migration.** Never edit an already-applied migration. Remove the `stock_non_negative` check so negative stock can be recorded. Add `actorUserId` to mutating tables only if Q12 requires it.
- [ ] **Step 4: Run `pnpm db:migrate` against the test database and confirm the migration test passes.** (Blocked: TEST_DATABASE_URL is unset and Docker is unavailable; the test refuses to use live Aiven.)
- [x] **Step 5: Commit** `feat(db): add users, roles, workflow and audit tables`.

---

## Phase 2 — Authentication and authorization

### Task 3: Phone + PIN auth service and routes

**Files:** `apps/api/src/services/auth.ts`, `apps/api/src/routes/auth.ts`, `apps/api/src/config.ts`, `apps/api/tests/auth.test.ts`

**Interfaces:**
- Consumes: `users` table from Task 2.
- Produces:
  - `normalizePhone(phone: string): string` — `078...` and `+25078...` map to one canonical form.
  - `hashPin(pin: string): Promise<string>`, `verifyPin(pin: string, hash: string): Promise<boolean>`.
  - `login(phone: string, pin: string): Promise<{ token: string; user: PublicUser }>`.
  - `PublicUser = { id: number; phone: string; role: Role; active: boolean }`.
  - Routes: `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`.

**BLOCKED ON Q7** (how the first admin and later users are created). Unblocked steps:

- [x] **Step 1: Write failing supertest tests** in `apps/api/tests/auth.test.ts`: valid `078...` login returns 200 and a session; `+25078...` form returns 200 for the same user; wrong PIN returns 401; inactive user returns 403; malformed phone returns 400; no session on `GET /auth/me` returns 401. Assert no `pin_hash` in any response.
- [x] **Step 2: Run the auth tests; confirm they fail.**
- [x] **Step 3: Implement `normalizePhone`, `hashPin`, `verifyPin`, `login` with a hash from `node:crypto` `scrypt` (salted), and signed httpOnly session cookies.** Rate-limit by normalized phone. Retire `APP_PIN`.
- [x] **Step 4: Run the tests; all pass. Run `pnpm check`.**
- [x] **Step 5: Commit** `feat(api): phone and hashed PIN authentication`.

### Task 4: Role guards and response filtering

**Files:** `apps/api/src/middleware/auth.ts`, `apps/api/src/middleware/error.ts`, `apps/api/tests/rbac.test.ts`

**Interfaces:**
- Consumes: session token from Task 3.
- Produces: `requireAuth`, `requireRole(...roles: Role[])`, `stripCostFields(payload, role)`; error codes `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `VALIDATION_ERROR`.

- [x] **Step 1: Write failing supertest tests** covering: every route group returns 401 without a token; a `worker` hitting an admin-only route returns 403; an `alimentation` user receives no `unitCostRwf`, `unit_cost_at_move_rwf`, `totalCostRwf`, `marginPct` or `grossProfit` fields in list/detail/reports responses; duplicates map to 409 `CONFLICT`; unknown ids map to 404 `NOT_FOUND`.
- [x] **Step 2: Run the tests; confirm they fail.**
- [x] **Step 3: Implement `requireRole` and attach it to admin-only routes; implement `stripCostFields` as a response guard in the services layer (never in routes); extend the central error handler.**
- [x] **Step 4: Run the tests and `pnpm check`; all pass.**
- [x] **Step 5: Commit** `feat(api): role guards and cost-field filtering`.

---

## Phase 3 — Inventory and cost engine

### Task 5: Restock, valuation, frozen movement cost and low-stock warnings

**Files:** `apps/api/src/services/stock.ts`, `apps/api/src/services/ingredients.ts`, `apps/api/src/routes/stock.ts`, `apps/api/tests/stock.test.ts`

**Interfaces:**
- Consumes: `resolvePurchaseUnit`, `unitCost`, `weightedAverageCost` from Tasks 1; `stock_movements` from Task 2.
- Produces:
  - `restock(input: { ingredientId; qty; purchaseUnit; unitPriceRwf; valuationMode; actorUserId }): Promise<{ movementId; newUnitCost }>`
  - `adjustStock`, `logWastage`, `listMovements`.
  - Routes: `POST /stock/restock`, `POST /stock/adjust`, `POST /stock/wastage`, `GET /stock/movements`.

**BLOCKED ON Q3** (default valuation mode). Unblocked steps:

- [x] **Step 1: Write failing tests** with `TEST_DATABASE_URL`: restock `1 kg` at `2,000 RWF` stores `1,000 gram` and `unitCost "2"`; a second restock applies the chosen valuation mode; changing `unit_cost_rwf` leaves old `unit_cost_at_move_rwf` values unchanged; `logWastage` below zero returns warnings and still writes the ledger row; every stock change writes exactly one movement inside a transaction.
- [x] **Step 2: Run them; confirm they fail.**
- [x] **Step 3: Implement the services and routes.** Use `Decimal` throughout. Never use `409` for low stock.
- [x] **Step 4: Run unit tests and `pnpm check`; DB integration remains explicitly blocked without `TEST_DATABASE_URL`.**
- [x] **Step 5: Commit** `feat(api): inventory valuation and frozen movement costs`.

### Task 6: Products, tiers with history, recipes and cost preview

**Files:** `apps/api/src/services/products.ts`, `apps/api/src/services/recipes.ts`, `apps/api/src/routes/products.ts`, `apps/api/src/routes/recipes.ts`, `apps/api/tests/recipes.test.ts`

**Interfaces:**
- Consumes: pricing and recipe tables from Task 2, `batchCost`, `effectiveUnitCost`.
- Produces:
  - `GET /products`, `GET /prices/tiers`, `POST /prices/tiers`, `PATCH /prices/tiers/:id`
  - `GET /recipes`, `GET /recipes/:id`, `POST /recipes`, `PUT /recipes/:id`, `DELETE /recipes/:id`, `GET /recipes/:id/cost?scale=`
  - `getRecipeCostPreview(recipeId, scale): { lines; ingredientCost; overhead; totalCost; perUnit; perTier; complete; missingIngredientIds }`

**BLOCKED ON Q5, Q6** (tier labels/history model, batch snapshots). Section 3 prices are already resolved as authoritative. Unblocked steps:

- [x] **Step 1: Write failing supertest tests** for the 6 products and their tiers from `ORIGINAL_PLAN.md` section 3; recipe items posted in `kg`/`g`/`pc` stored as gram/piece; a `worker` getting 403 on tier updates; a missing price producing `complete:false` and `missingIngredientIds`, never cost `0`; `scale=2` doubling quantities but not overhead.
- [x] **Step 2: Run them; confirm they fail.**
- [x] **Step 3: Implement services and thin routes; convert item input units with `toBase`; recompute all costs from lines and overhead.**
- [x] **Step 4: Run unit tests and `pnpm check`; DB integration remains blocked without `TEST_DATABASE_URL`.**
- [x] **Step 5: Commit** `feat(api): products tiers and live recipe cost preview`.

---

## Phase 4 — Four batch modes

### Task 7: Batch service with four modes and warning-based shortfalls

**Files:** `apps/api/src/services/production.ts`, `apps/api/src/routes/production.ts`, `apps/api/tests/production.test.ts`

**Interfaces:**
- Consumes: Tasks 5 and 6.
- Produces:
  - `previewBatch(mode, payload): BatchEstimate`
  - `logBatch(mode, payload): { batchId; warnings: Shortfall[] }`
  - `BatchEstimate = { lines: Array<{ ingredientId; qtyBase: Decimal; unitCost: Decimal | null; lineCost: Decimal | null }>; ingredientCost: Decimal; overhead: Decimal; totalCost: Decimal; complete: boolean; missingIngredientIds: number[]; warnings: Shortfall[] }`
  - `Shortfall = { ingredientId; name; need; have }`
  - Routes: `POST /production/preview`, `POST /production`, `GET /production`, `GET /production/:id`
  - Modes: `default`, `inline_override`, `custom`, `reverse_calculator`.

**BLOCKED ON Q6, Q9** (persistence of overrides, multi-tier scale definition). Unblocked steps:

- [x] **Step 1: Write failing tests:** `default` uses the saved recipe unchanged; `inline_override` changes one line and leaves `recipe_items` untouched; `custom` accepts arbitrary lines; `reverse_calculator` with target 26 units against a 13-unit recipe scales 2x; low/negative stock returns `warnings` and still writes batch + ledger rows; cost is recomputed from snapshot lines + overhead; two concurrent batches do not lose updates.
- [x] **Step 2: Run them; confirm they fail.**
- [x] **Step 3: Implement with `SELECT ... FOR UPDATE ORDER BY id` on affected ingredients; write per-batch line snapshots and movements with frozen costs; remove the all-or-nothing shortfall throw.**
- [x] **Step 4: Run unit tests and `pnpm check`; DB integration remains blocked without `TEST_DATABASE_URL`.**
- [x] **Step 5: Commit** `feat(api): four batch creation modes with warnings`.

---

## Phase 5 — Bakery to shop

### Task 8: Production requests and shop transfers

**Files:** `apps/api/src/services/requests.ts`, `apps/api/src/services/transfers.ts`, routes and tests

**Interfaces:**
- Consumes: Tasks 2, 4, 7.
- Produces:
  - `GET /production-requests`, `POST /production-requests`, `PATCH /production-requests/:id`
  - `GET /shop-transfers`, `POST /shop-transfers`, `POST /shop-transfers/:id/confirm`
  - statuses `pending | in_progress | fulfilling | fulfilled | cancelled`

**BLOCKED ON Q8** (split/merge cardinality, who creates a transfer, confirmation gate). Unblocked steps:

- [x] **Step 1: Write failing tests** for create → in_progress → fulfilled, links to a batch, shop stock increasing only on confirm, `alimentation` can create requests but cannot create batches, `worker` can fulfil but cannot confirm receipt.
- [x] **Step 2: Run them; confirm they fail.**
- [x] **Step 3: Implement services and routes with role guards and append-only status transitions.**
- [x] **Step 4: Run unit tests and `pnpm check`; DB integration remains blocked without `TEST_DATABASE_URL`.**
- [x] **Step 5: Commit** `feat(api): production requests and shop transfers`.

### Task 9: Shop sales, leftovers and reconciliation

**Files:** `apps/api/src/services/shop.ts`, `apps/api/src/routes/shop.ts`, `apps/api/tests/shop.test.ts`

**Interfaces:**
- Consumes: Task 8, `sales` table, `paymentMethod` enum.
- Produces:
  - `GET /shop/sales?date=`, `PUT /shop/sales/day/:date`, `POST /shop/end-of-day`
  - `getShopBalance(productTierId): { sent; sold; unsoldOrWasted; balance }`
  - `reconcile(date): { expected; counted; variance }`

**BLOCKED ON Q10, Q11** (leftover/wastage semantics, reconciliation fields). Unblocked steps:

- [x] **Step 1: Write failing tests:** a transfer alone leaves revenue at `0`; recording `unitsSold` creates revenue via `Decimal`; balance = `sent - sold - unsold_or_wasted`; cash/MoMo variance is computed and stored; `alimentation` cannot read ingredient costs; zero revenue reports `0.0%`/`N/A`.
- [x] **Step 2: Run them; confirm they fail.**
- [x] **Step 3: Implement the service and routes; price snapshots are taken from the tier at sale time; all math uses `Decimal`.**
- [x] **Step 4: Run unit tests and `pnpm check`; DB integration remains blocked without `TEST_DATABASE_URL`.**
- [x] **Step 5: Commit** `feat(api): shop sales stock balance and reconciliation`.

---

## Phase 6 — Reporting

### Task 10: Profit, margin, breakdowns and exports

**Files:** `apps/api/src/services/reports.ts`, `apps/api/src/routes/reports.ts`, `apps/api/tests/reports.test.ts`, `packages/domain/src/costing.ts`

**Interfaces:**
- Consumes: Tasks 7 and 9.
- Produces:
  - `GET /reports/summary?from=&to=` → `{ revenue; productionCost; wastageImpact; grossProfit; marginPct; costToRevenuePct }`
  - `GET /reports/by-product`, `GET /reports/by-tier`, `GET /reports/ingredient-cost-share`, `GET /reports/export?format=csv|json`
  - `safePercent(numerator, denominator): Decimal | null` — returns `null` for zero denominator.

- [x] **Step 1: Write failing tests** with seeded batches and sales: expected revenue is computed from the seeded section 3 tier prices (never the obsolete constant `127500`), production cost from seeded batch lines, gross profit = revenue − cost, margin = profit / revenue × 100, cost-to-revenue = cost / revenue × 100; zero revenue returns `0.0%`/`N/A`, never `NaN`; an unsold batch contributes to wastage impact but never revenue; `alimentation` gets 403 on this whole group; CSV/JSON exports include product, tier and ingredient-share rows.
- [x] **Step 2: Run them; confirm they fail.**
- [x] **Step 3: Implement the domain helper and move all SQL into `services/reports.ts`; use Kigali local dates for day/week/month presets.**
- [x] **Step 4: Run unit tests and `pnpm check`; DB integration remains blocked without `TEST_DATABASE_URL`.**
- [x] **Step 5: Commit** `feat(api): profit margin breakdowns and exports`.

### Task 11: Seed data and golden fixtures

**Files:** `apps/api/src/db/seedData.ts`, `apps/api/src/db/seed.ts`, `apps/api/tests/seed.test.ts`

**Interfaces:**
- Consumes: Task 2 tables, `ORIGINAL_PLAN.md` section 3 values.
- Produces: idempotent seed of 15 ingredients, 6 products, their tiers, base recipes, overheads and overrides, plus the first admin user from Q7.

**BLOCKED ON Q7** (first admin onboarding). Section 3 prices are already resolved as authoritative. Unblocked steps:

- [x] **Step 1: Write a failing test** that runs the seed twice against a clean test DB, then asserts exact row counts, each product's tiers from `ORIGINAL_PLAN.md` section 3, each base yield, and costs derived from seeded lines — not hardcoded totals.
- [x] **Step 2: Run it; confirm it fails.**
- [x] **Step 3: Implement idempotent upserts by natural key.**
- [x] **Step 4: Run unit tests and `pnpm check`; DB seed integration remains blocked without `TEST_DATABASE_URL`.**
- [x] **Step 5: Commit** `feat(db): seed owner plan ingredients tiers and recipes`.

---

## Phase 7 — Web UI

### Task 12: Phone/PIN login and role-aware shell

**Files:** `apps/web/src/app/login/page.tsx`, `apps/web/src/components/app-shell.tsx`, `apps/web/src/middleware.ts`, `apps/web/src/lib/copy.ts`, `apps/web/tests/`

**Interfaces:**
- Consumes: Task 3 API.
- Produces: login form with phone + PIN, role-gated nav, `PublicUser` from `/auth/me`.

- [x] **Step 1: Write failing component tests:** login submits normalized phone and PIN; an `alimentation` user never sees cost/profit nav items; a `worker` sees batch modes but not price tiers; icon-only buttons have aria-labels.
- [x] **Step 2: Run them; confirm they fail.**
- [x] **Step 3: Implement login, role-aware shell and a `role` guard in middleware; add all strings to `copy.ts`; add `Sales | INEMA BAKERY` style metadata.**
- [x] **Step 4: Run tests and `pnpm check`; all pass.**
- [x] **Step 5: Commit** `feat(web): phone PIN login and role-aware navigation`.

### Task 13: Core screens for each role

**Files:** screens under `apps/web/src/app/` for inventory, prices, recipes, production (4 modes), requests, transfers, shop sales, reports, settings, audit, and admin user management with the activation toggle.

**Interfaces:**
- Consumes: Tasks 5–11 API routes.

- [x] **Step 1: Write failing component tests** for: 1-tap batch, inline override does not change saved recipe, reverse calculator preview shows scaled qty and cost, low-stock warning still allows save, transfer does not show as revenue, reports show all six metrics with zero-revenue `N/A`, and sensitive fields are absent for `worker`/`alimentation`.
- [x] **Step 2: Run them; confirm they fail.**
- [x] **Step 3: Implement screens with bottom sheets, sticky action bars, `inputMode`, loading/empty/error states, `Money`/`Qty` formatting and token-only styling. Load `frontend-design` skill first.**
- [x] **Step 4: Run tests and `pnpm check`; verify at 360px and 1024px with no horizontal scroll.**
- [x] **Step 5: Commit** `feat(web): role-specific bakery and shop screens`.

### Task 14: PWA and page metadata

**Files:** `apps/web/src/app/manifest.ts`, `apps/web/src/app/layout.tsx`, `apps/web/public/`, client registration

- [x] **Step 1: Write a failing test** asserting manifest `name=INEMA BAKERY`, `short_name=INEMA`, 192px and 512px maskable PNG icons, and a registered service worker that caches only the app shell.
- [x] **Step 2: Run it; confirm it fails.**
- [x] **Step 3: Add icons, metadata, viewport/theme tokens, service worker and registration.**
- [x] **Step 4: Run test and `pnpm check`; confirm all asset URLs return 200.**
- [x] **Step 5: Commit** `feat(web): installable PWA metadata and icons`.

---

## Phase 8 — Ops and final audit

### Task 15: Deployment and hygiene

**Files:** `apps/api/Dockerfile`, `apps/api/tsconfig.json`, `packages/domain/tsconfig.json`, `apps/api/src/index.ts`, `apps/api/src/app.ts`, `apps/api/src/middleware/requestId.ts`, `docs/RESTORE.md`

- [x] **Step 1: Write a failing check** that `docker build -f apps/api/Dockerfile .` succeeds and the container serves `/health`, and that `pnpm db:generate` reports no drift.
- [x] **Step 2: Run it; confirm it fails.**
- [x] **Step 3: Fix domain emit path, API dist path, DB pool shutdown, request-id in pino logs, CSV size limit, missing migration snapshot, and document a tested restore sequence.**
- [ ] **Step 4: Docker build remains environment-blocked because Docker CLI is unavailable; non-Docker `pnpm check` and `pnpm db:generate` pass.**
- [x] **Step 5: Commit** `fix(ops): build shutdown logging and migration hygiene`.

### Task 16: Final original-plan audit

Do not stop until every box in `docs/ORIGINAL_PLAN.md` section 8 is ticked and verified, every Qn above is answered, every task here is ticked with a handoff line, and a fresh reviewer confirms the five Review Focus behaviors with real tests.

---

## Handoff log

Append one line per task: `date | tool | task | notes`.

2026-11-22 | OpenCode | docs | Replaced BUILD_GUIDE-derived gap guide with the owner's original plan as source of truth; updated AGENTS.md and copilot instructions; recorded Q1–Q12 as blockers instead of guessing. First unblocked task is Task 1.
