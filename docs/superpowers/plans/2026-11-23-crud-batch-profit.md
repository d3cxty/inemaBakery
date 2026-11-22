# CRUD, two-path batches, and frozen profit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the bakery one full ingredient editor, two usable batch paths with stable per-batch profit, CRUD coverage for master data, and optimized responsive forms.

**Architecture:** Pure calculation and validation stay in `packages/domain`. Express routes validate with Zod and call services; all DB work and guards stay in `apps/api/src/services`. Next.js screens call the API only. Past batch profit is frozen as snapshot columns written in the same transaction as the batch.

**Tech Stack:** TypeScript strict, Express 5, Drizzle/Postgres, Zod, decimal.js, Next.js 15, React 19, Tailwind 4, Vitest + supertest.

**Spec:** `docs/superpowers/specs/2026-11-23-crud-batch-profit-ingredient-editor-design.md`

## Global Constraints

- Follow `AGENTS.md`: original plan is source of truth; phone + hashed PIN; roles `admin|worker|alimentation`; NUMERIC + decimal.js; base units `gram|piece|fraction|flat`; ledger rows immutable; missing price means "price missing"; API base `/api/v1`; no `any`; no unused code.
- Run `pnpm lint && pnpm typecheck && pnpm test` before every commit; all must pass.
- Add one handoff line per task to `STATUS.md` and `docs/AGENT_COORDINATION.md`.
- UI: `INEMA BAKERY`, tokens from BUILD_GUIDE §11.2, 360px first, 48px targets, lucide via `components/icons.ts`, strings in `lib/copy.ts`, sticky primary action, loading/empty/error states.
- Do not commit `apps/web/tsconfig.tsbuildinfo`. Do not merge, push or clean up the worktree. Do not use JS float math for money or quantities.

## Review Focus

- Zero-revenue and missing-price batch profit must be `null`/`0` and never `NaN` or `Infinity` → `packages/domain/tests/profit.test.ts`.
- Editing an ingredient must never rewrite stock, ledger costs or past batch lines → `apps/api/tests/ingredients.test.ts`.
- Copying a previous batch must add lines without mutating the source batch or its history → `apps/api/tests/production-paths.test.ts`.
- Deletes must be refused when FKs or ledger history exist; users cannot delete themselves or the last active admin → `apps/api/tests/crud-guards.test.ts`.
- Unauthenticated login must return a message the UI can show, and role-restricted mutations must stay forbidden → `apps/api/tests/auth.test.ts` and `rbac.test.ts`.

---

### Task 1: Domain foundation and migration

**Files:**
- Modify: `packages/domain/src/units.ts`, `packages/domain/src/index.ts`, `packages/domain/src/schemas.ts`
- Create: `packages/domain/src/profit.ts`, `packages/domain/tests/profit.test.ts`
- Modify: `packages/domain/tests/units.test.ts`, `packages/domain/tests/schemas.test.ts`
- Modify: `apps/api/src/db/schema.ts`
- Create: `apps/api/src/db/migrations/0004_two_path_batches.sql`
- Modify: `apps/api/src/db/migrations/meta/_journal.json`

**Interfaces:**
- Produces: `batchProfit(input: { salePriceRwf: string | null; units: number | string; totalCostRwf: string }): Decimal | null`
- Produces: `ingredientWriteSchema` — Zod object with `name`, `purchaseUnitType` (`kg|g|sack|packet|carton|tray|litre|ml|piece`), `size?`, `packetBase?` (`g|ml|pc`), `packetShare?`, `purchasePriceRwf?`, `lowStockThreshold?`, `startingStock?`, with conditional requirements for sized units and packets.
- Produces: `resolvePurchaseUnit("carton", { size })` → `{ baseUnit: "piece", baseQtyPerPurchaseUnit: size }`; `packetBase: "ml"` → `gram`.

- [ ] **Step 1: Write failing domain tests** for carton, ml→gram, ingredient schema validation, and profit with positive/zero/missing price.
- [ ] **Step 2: Run `pnpm --filter @inema/domain test`; verify failures name the missing helpers.**
- [ ] **Step 3: Implement the domain helpers and schema, then add DB columns/enum migration and journal entry.**
- [ ] **Step 4: Run domain tests, `pnpm lint`, `pnpm typecheck`; all pass.**
- [ ] **Step 5: Commit `feat(domain): add carton units, ingredient schema, and frozen batch profit`.**

### Task 2: Ingredient full CRUD API

**Files:**
- Modify: `apps/api/src/routes/ingredients.ts`, `apps/api/src/services/ingredients.ts`, `apps/api/src/services/stock.ts` (delete guard helpers)
- Modify: `apps/api/tests/ingredients.test.ts`
- Create: `apps/api/tests/crud-guards.test.ts`

**Interfaces:**
- Consumes: `ingredientWriteSchema`, `resolvePurchaseUnit`, `unitCost` from `@inema/domain`.
- Produces: `createIngredient(db, input)`, `updateIngredient(db, id, input)`, `deleteIngredient(db, id)`; `PATCH /ingredients/:id` accepts the full write schema; `DELETE /ingredients/:id` is admin-only and guarded.

- [x] **Step 1: Write failing service tests** for full edit (name + unit + price + threshold in one call), price-only edit preserving unit cost history, and delete refusal when movement/recipe rows exist.
- [x] **Step 2: Run `pnpm --filter @inema/api test -- ingredients.test.ts crud-guards.test.ts`; verify failures.**
- [x] **Step 3: Implement unified service input, route schema and guarded delete; keep `PATCH /:id/price` for compatibility.**
- [x] **Step 4: Run API tests, lint, typecheck; all pass.**
- [x] **Step 5: Commit `feat(api): complete ingredient create, edit, and guarded delete`.**

### Task 3: Two-path batch API with frozen profit

**Files:**
- Modify: `apps/api/src/routes/production.ts`, `apps/api/src/services/production.ts`
- Modify: `apps/api/tests/production.test.ts`
- Create: `apps/api/tests/production-paths.test.ts`

**Interfaces:**
- Consumes: `batchProfit`, `ingredientWriteSchema` types where useful.
- Produces: `logBatch(db, input)` accepts `sourceBatchId?`, `productId?`, `overheadCostRwf?`, `saleTierId?`, `salePriceRwf?`, `lines?`, `outputs?`, `saveAsTemplate?`; `previewBatch` accepts the same; batch detail returns `profitRwf`, `salePriceRwf`, `saleUnits`, `saleTierLabel`. New `PATCH /production/:id` edits only `batchDate`; `DELETE /production/:id` is guarded.

- [x] **Step 1: Write failing tests** for copying a batch with extra lines, scratch batch with template, frozen profit after tier price change, preview warnings on low stock, and guarded delete.
- [x] **Step 2: Run `pnpm --filter @inema/api test -- production*.test.ts`; verify failures.**
- [x] **Step 3: Implement source-batch line copy, scratch path, nullable recipe, template creation, profit snapshots and guarded update/delete.**
- [x] **Step 4: Run API tests, lint, typecheck; all pass.**
- [x] **Step 5: Commit `feat(api): add two-path batches with frozen profit and guarded CRUD`.**

### Task 4: Product/tier CRUD and authentication message

**Files:**
- Create: `apps/api/src/services/products-admin.ts`, `apps/api/src/routes/products-admin.ts`, `apps/api/tests/products-admin.test.ts`
- Modify: `apps/api/src/routes/auth.ts`, `apps/api/tests/auth.test.ts`, `apps/api/tests/rbac.test.ts`, `apps/api/src/app.ts`

**Interfaces:**
- Produces: product `create/update/delete` and tier `delete` services; admin-only `POST/PATCH/DELETE /products`, `DELETE /products/tiers/:id`; login error message `Set up the database and seed an admin before signing in.`

- [ ] **Step 1: Write failing tests** for product create/update/delete, tier delete guard, admin-only role checks, and the new unauthenticated message.
- [ ] **Step 2: Run the targeted API tests; verify failures.**
- [ ] **Step 3: Implement services, routes and auth message without changing password hashing or role rules.**
- [ ] **Step 4: Run API tests, lint, typecheck; all pass.**
- [ ] **Step 5: Commit `feat(api): complete product and tier CRUD with clear auth errors`.**

### Task 5: Ingredient and stock UI optimization

**Files:**
- Create: `apps/web/src/components/ingredient-form.tsx`, `apps/web/src/lib/ingredient-form.test.ts`
- Modify: `apps/web/src/app/stock/new/page.tsx`, `apps/web/src/app/stock/[id]/page.tsx`, `apps/web/src/app/stock/page.tsx`, `apps/web/src/lib/copy.ts`, `apps/web/src/lib/stock-actions.ts`
- Test: `apps/web/src/lib/ingredient-form.test.ts`

**Interfaces:**
- Consumes: `ingredientWriteSchema` from `@inema/domain`; `apiFetch`; `copy`.
- Produces: shared `IngredientForm` with `mode: "create" | "edit"`, `initial?`, `onSubmit(values)`, `submitLabel`; pure `ingredientFormPreview(values)` helper returning conversion text and derived cost string.

- [ ] **Step 1: Write failing pure-helper tests** for carton, packet share, and price-per-base-unit conversion.
- [ ] **Step 2: Run `pnpm --filter @inema/web test`; verify failures.**
- [ ] **Step 3: Implement the shared form and replace add/edit screens; move all strings to `copy.ts`; make stock adjustment fields stack at 360px with 48px controls and sticky save.**
- [ ] **Step 4: Run web tests, lint, typecheck; all pass.**
- [ ] **Step 5: Commit `feat(web): one responsive ingredient editor with live conversions`.**

### Task 6: Batch UI, profit, products UI and handoff

**Files:**
- Modify: `apps/web/src/app/production/new/page.tsx`, `apps/web/src/app/production/[id]/page.tsx`, `apps/web/src/app/production/page.tsx`, `apps/web/src/lib/copy.ts`
- Create: `apps/web/src/app/products/page.tsx`, `apps/web/src/app/products/new/page.tsx`, `apps/web/src/components/product-form.tsx`
- Modify: `apps/web/src/components/app-shell.tsx` (nav link)
- Modify: `STATUS.md`, `docs/AGENT_COORDINATION.md`

**Interfaces:**
- Consumes: batch API from Task 3, product API from Task 4, `IngredientForm` patterns from Task 5.
- Produces: two-option batch screen, line editor, frozen profit card (admin only), batch delete/edit, product/tier CRUD screens.

- [ ] **Step 1: Write failing web tests** for batch profit formatting and two-path payload construction.
- [ ] **Step 2: Run `pnpm --filter @inema/web test`; verify failures.**
- [ ] **Step 3: Implement batch screen, profit display, guarded actions, product/tier CRUD screens and copy.**
- [ ] **Step 4: Run `pnpm lint && pnpm typecheck && pnpm test`; all pass.**
- [ ] **Step 5: Add handoff lines and commit `feat(web): two-path batches, frozen profit, and product CRUD`.**

### Final gate

- [ ] Run a fresh whole-branch reviewer with the spec, plan and Review Focus; fix any Critical/Important findings RED→GREEN; record minors in the ledger.
- [ ] Run `pnpm lint && pnpm typecheck && pnpm test` one last time and report exact results.
