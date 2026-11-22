# Workflow and Users Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a visible batch lifecycle, alimentation request tracking, human-readable names across shop screens, working admin user management, and editable ingredient purchase units.

**Architecture:** Pure helpers in `packages/domain`; all DB access and rules in `apps/api/src/services`; thin Zod-validated routers; Next.js client screens that only call the API. Delivery status is derived from the existing `shop_transfers` rows — no new batch-status column, no schema migration.

**Tech Stack:** TypeScript strict, Express, Drizzle/Postgres, Zod, decimal.js, Next.js 15, Vitest, supertest.

**Spec:** `docs/superpowers/specs/2026-11-22-workflow-and-users-design.md`

## Global Constraints

- Owner approved autonomous execution and delegated option choice; no further approval gate is required. Record applied decisions in `STATUS.md`.
- All quantities stored in `gram`/`piece`/`fraction`/`flat`; money and ingredient math use decimal.js and `NUMERIC`. No JS float math on money.
- Ledger rows are immutable; frozen movement costs must not change. No ingredient mutation writes a stock movement.
- Never store or return plain-text PINs; `pin_hash` only. All `/users` and `/audit` routes require `admin`. No cost/margin data to `worker`/`alimentation`.
- Every user-facing string in `apps/web/src/lib/copy.ts`; lucide icons via `components/icons.ts`; 360px-first, 48px tap targets, design tokens only.
- TDD for pure/service code; supertest for every new route (happy, 400, 401, 403, 409 where relevant). No new skipped suites.
- Verify `pnpm lint && pnpm typecheck && pnpm test` before every commit. Commit as `feat|fix|test|chore(scope): message`.
- Append one handoff line per task to `STATUS.md` and `docs/AGENT_COORDINATION.md`; for UI tasks also `docs/UI_OVERHAUL_GUIDE.md`.

## Review Focus

- **Worker or alimentation sees the "Send to shop" control** → it is visible only to worker/admin, and the source test fails if the role gate is removed; covered in Task 4.
- **Alimentation reads another user's requests** → only its own rows are returned; covered in Task 5.
- **Worker calls "Mark fulfilled" without a batch** → API returns 400 and the UI always supplies a batch id; covered in Tasks 5 and 6.
- **Admin deletes self, the last active admin, or a user referenced by audit/actor rows** → 409 with a clear message and no history loss; covered in Task 8.
- **Admin switches an ingredient to litre after recipes and ledger rows exist** → stored base stays `gram`, frozen costs and old recipe lines remain valid, and unit cost recalculates from the stored price; covered in Tasks 2 and 10.

---

### Task 1: Pure delivery-status helper

**Files:**
- Create: `packages/domain/src/delivery.ts`
- Modify: `packages/domain/src/index.ts`
- Test: `packages/domain/tests/delivery.test.ts`

**Interfaces:**
- Produces: `TransferState = "pending" | "confirmed"`, `DeliveryStatus = "manufactured" | "pending_delivery" | "delivered"`, `deriveDeliveryStatus(states: TransferState[]): DeliveryStatus`.

- [ ] **Step 1: Write failing tests** in `packages/domain/tests/delivery.test.ts`: empty list → `"manufactured"`; `["pending"]` → `"pending_delivery"`; `["pending","confirmed"]` → `"delivered"`; `["confirmed"]` → `"delivered"`.
- [ ] **Step 2:** Run `pnpm --filter @inema/domain exec vitest run tests/delivery.test.ts`; confirm FAIL (module missing).
- [ ] **Step 3:** Implement `deriveDeliveryStatus` with no I/O and no dependencies; export it from `index.ts`.
- [ ] **Step 4:** Run the same command; confirm PASS.
- [ ] **Step 5:** Commit `test(domain): batch delivery status helper`.

### Task 2: Litre and ml purchase units

**Files:**
- Modify: `packages/domain/src/units.ts`, `packages/domain/tests/units.test.ts`

**Interfaces:**
- Consumes: `resolvePurchaseUnit(type, opts)` existing signature.
- Produces: `"litre"` → `{ baseUnit: "gram", baseQtyPerPurchaseUnit: Decimal(1000) }`; `"ml"` → gram/1.

- [ ] **Step 1:** Add failing tests to `packages/domain/tests/units.test.ts` for `resolvePurchaseUnit("litre")` and `("ml")`, asserting the returned base unit and exact decimal strings.
- [ ] **Step 2:** Run `pnpm --filter @inema/domain exec vitest run tests/units.test.ts`; confirm FAIL on the "no supported stored base unit" error.
- [ ] **Step 3:** Replace the throw for `litre`/`ml` with the gram-equivalent mapping. Do not change any other unit.
- [ ] **Step 4:** Run the same command; confirm PASS.
- [ ] **Step 5:** Commit `feat(domain): support litre and ml purchase units`.

### Task 3: Batch outputs and delivery enrichment

**Files:**
- Modify: `apps/api/src/services/production.ts`, `apps/api/src/routes/production.ts`, `apps/api/tests/production.test.ts`

**Interfaces:**
- Consumes: `deriveDeliveryStatus` (Task 1), `recipeYields`, `shopTransfers`.
- Produces: `listProductionBatches(db): Promise<Array<BatchRow & { deliveryStatus: DeliveryStatus; transfers: Array<{ id: number; tierId: number; unitsSent: number; confirmedAt: string | null }> }>>`; `getProductionBatch` returns the same extra fields; `logBatch` writes outputs from `recipe_yields` scaled by the resolved scale when `input.outputs` is absent.

- [ ] **Step 1:** Add failing supertest tests in `apps/api/tests/production.test.ts`: `GET /production` and `/production/:id` include `deliveryStatus` with a stubbed pending/confirmed transfer; `logBatch` inserts outputs from `recipe_yields` when the body has no `outputs`, using `Decimal` scaling.
- [ ] **Step 2:** Run `pnpm --filter @inema/api exec vitest run tests/production.test.ts`; confirm FAIL.
- [ ] **Step 3:** Implement: a shared `withDeliveryInfo(db, batches)` helper querying `shopTransfers` by batch id; derive outputs via `recipeYields` and `Decimal` rounded to whole units; keep the existing transaction and warning behaviour.
- [ ] **Step 4:** Run the same command; confirm PASS.
- [ ] **Step 5:** Commit `feat(api): derive batch delivery status and outputs`.

### Task 4: Batch delivery UI

**Files:**
- Modify: `apps/web/src/app/production/page.tsx`, `apps/web/src/app/production/[id]/page.tsx`, `apps/web/src/lib/copy.ts`, `apps/web/tests/production-delivery.test.ts` (new)

**Interfaces:**
- Consumes: enriched batch responses from Task 3, `POST /shop-transfers`.
- Produces: `getDeliveryLabel(status: DeliveryStatus): string` in `apps/web/src/lib/delivery.ts` (new); role-gated "Send to shop" action on batch detail.

- [ ] **Step 1:** Add failing tests: `getDeliveryLabel` maps the three statuses to sentence-case copy; `production/[id]` source contains the `canSendTransfer(role)` gate and a `POST /shop-transfers` call carrying `batchId`, `tierId` and `unitsSent`.
- [ ] **Step 2:** Run `pnpm --filter @inema/web exec vitest run tests/production-delivery.test.ts`; confirm FAIL.
- [ ] **Step 3:** Add the helper and copy keys; render the status pill on list and detail; add a "Send to shop" sheet per output for worker/admin only, refetch detail after success, and keep transfer copy revenue-free.
- [ ] **Step 4:** Run web tests; confirm PASS.
- [ ] **Step 5:** Commit `feat(web): batch delivery status and send to shop`.

### Task 5: Request API enrichment and ownership

**Files:**
- Modify: `apps/api/src/services/requests.ts`, `apps/api/src/routes/requests.ts`, `apps/api/tests/requests-transfers.test.ts`

**Interfaces:**
- Consumes: `deriveDeliveryStatus` (Task 1).
- Produces: `listProductionRequests(db, actorUserId: number, role: Role)` and `getProductionRequest(db, id)` returning rows enriched with `productName`, `tierLabel`, `fulfilledBatchId`, `deliveryStatus`; fulfilment still requires `batchId`.

- [ ] **Step 1:** Add failing supertest tests: alimentation sees only its own requests; admin sees all; list rows carry `productName`, `tierLabel` and a delivery status; `PATCH fulfilled` without `batchId` → 400.
- [ ] **Step 2:** Run `pnpm --filter @inema/api exec vitest run tests/requests-transfers.test.ts`; confirm FAIL.
- [ ] **Step 3:** Implement enrichment with batched lookups (no per-row queries), pass `request.user` from the router, keep transition rules and audit rows unchanged.
- [ ] **Step 4:** Run the same command; confirm PASS.
- [ ] **Step 5:** Commit `feat(api): enrich and scope production requests`.

### Task 6: Request tracking UI

**Files:**
- Modify: `apps/web/src/app/requests/page.tsx`, `apps/web/src/lib/home-actions.ts`, `apps/web/src/lib/copy.ts`, `apps/web/tests/requests-ui.test.ts` (new)

**Interfaces:**
- Consumes: enriched request rows (Task 5), `/products`, `/products/tiers`, `/production`.
- Produces: `getRequestStatusLabel(status: string): string` in `apps/web/src/lib/requests.ts` (new).

- [ ] **Step 1:** Add failing tests: status label mapping for `pending|in_progress|fulfilled|cancelled`; source contains `NameSelect` for product and tier, a batch picker, and `batchId` in the fulfilment PATCH; worker home actions contain no `/requests` link.
- [ ] **Step 2:** Run `pnpm --filter @inema/web exec vitest run tests/requests-ui.test.ts`; confirm FAIL.
- [ ] **Step 3:** Rewrite the requests page with name pickers, readable card titles (`Product · Tier`), plain-language status, linked batch/delivery info, and Start/Cancel/Mark fulfilled actions that send the required `batchId`; remove the worker shortcut from `home-actions.ts`.
- [ ] **Step 4:** Run web tests; confirm PASS.
- [ ] **Step 5:** Commit `feat(web): request tracking with names and batch fulfilment`.

### Task 7: Transfers and shop stock names

**Files:**
- Modify: `apps/api/src/services/transfers.ts`, `apps/web/src/app/transfers/page.tsx`, `apps/web/src/app/shop/stock/page.tsx`, `apps/web/tests/transfer-labels.test.ts` (new), `apps/api/tests/requests-transfers.test.ts`

**Interfaces:**
- Produces: transfer rows enriched with `tierLabel`, `productName`, `batchId`, `productionRequestId`; shop stock balance UI uses `{ sent, sold, unsoldOrWasted, balance }`.

- [ ] **Step 1:** Add failing tests: transfer list rows include `tierLabel`; transfer page renders `row.tierLabel` and no `Tier ${row.tierId}`; shop stock page reads all four balance fields.
- [ ] **Step 2:** Run the focused API and web tests; confirm FAIL.
- [ ] **Step 3:** Enrich the transfer service, replace raw IDs in the UI, and fix the shop-stock type/shape mismatch. Keep the confirm-receipt gate and the no-revenue banner.
- [ ] **Step 4:** Run focused tests; confirm PASS.
- [ ] **Step 5:** Commit `feat(web): readable transfer and shop stock labels`.

### Task 8: Users API and audit

**Files:**
- Modify: `packages/domain/src/schemas.ts`, `packages/domain/tests/smoke.test.ts` (or new `schemas.test.ts`)
- Create: `apps/api/src/services/users.ts`, `apps/api/src/routes/users.ts`, `apps/api/src/routes/audit.ts`, `apps/api/tests/users.test.ts`
- Modify: `apps/api/src/app.ts`

**Interfaces:**
- Produces: `usersRouter` at `/api/v1/users` with `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id`, `POST /:id/pin`; `auditRouter` at `/api/v1/audit` with `GET /`; service functions `listUsers`, `createUser`, `updateUser`, `deleteUser`, `resetPin`, `listAudit`. Never return `pin_hash`.

- [ ] **Step 1:** Write failing supertest tests in `apps/api/tests/users.test.ts`: create/list/update role/activate/reset PIN/delete happy paths; 400 on short PIN and bad phone; 401 unauthenticated; 403 for worker and alimentation; 409 on duplicate phone, self-delete, deleting the last active admin and FK-referenced delete; audit rows written for every mutation; `GET /audit` admin-only.
- [ ] **Step 2:** Run `pnpm --filter @inema/api exec vitest run tests/users.test.ts`; confirm FAIL.
- [ ] **Step 3:** Implement domain schemas, service (using `normalizePhone`/`hashPin`, `auditLog` inserts, FK error → 409), routers, and mounts. PINs are hashed with scrypt; responses contain only `{ id, phone, role, active, createdAt }`.
- [ ] **Step 4:** Run the same command; confirm PASS.
- [ ] **Step 5:** Commit `feat(api): admin user management and audit read`.

### Task 9: Users screen

**Files:**
- Modify: `apps/web/src/app/users/page.tsx`, `apps/web/src/lib/copy.ts`, `apps/web/tests/task13.test.ts`, `apps/web/tests/users-ui.test.ts` (new)

**Interfaces:**
- Consumes: `/users` and `/audit` from Task 8.
- Produces: working admin workspace with create, role edit, activation, PIN reset and delete-with-confirmation.

- [ ] **Step 1:** Add failing tests that assert the page calls all five `/users` verbs, renders a PIN field, a role select and a delete confirmation, and no longer contains the "unavailable" copy assertions in `task13.test.ts`.
- [ ] **Step 2:** Run `pnpm --filter @inema/web exec vitest run tests/users-ui.test.ts tests/task13.test.ts`; confirm FAIL.
- [ ] **Step 3:** Replace the stubs with the working screen: loading/empty/error states, sheets, refetch after each mutation, sentence-case copy, 48px controls. Update the stale `task13` assertions.
- [ ] **Step 4:** Run web tests; confirm PASS.
- [ ] **Step 5:** Commit `feat(web): usable admin user management`.

### Task 10: Ingredient purchase-unit edit

**Files:**
- Modify: `apps/api/src/routes/ingredients.ts`, `apps/api/src/services/ingredients.ts`, `apps/api/tests/ingredients.test.ts` (new or existing), `apps/web/src/app/stock/[id]/page.tsx`, `apps/web/src/lib/copy.ts`, `apps/web/tests/stock-workspace.test.ts`

**Interfaces:**
- Consumes: Task 2 `resolvePurchaseUnit`.
- Produces: `PATCH /ingredients/:id` accepts `{ name?, purchaseUnitType?, size?, packetBase? }`; admin-only; recomputes `baseUnit`, `baseQtyPerPurchaseUnit` and `unitCostRwf`; writes no movement.

- [ ] **Step 1:** Add failing tests: service updates the purchase unit and recomputes cost from the stored price; unchanged price/frozen ledger; route 400 on empty body and 403 for worker; web source contains the admin-only Unit sheet and live conversion.
- [ ] **Step 2:** Run focused API and web tests; confirm FAIL.
- [ ] **Step 3:** Extend the Zod schema and service, then add the Unit action to the stock detail workspace with a live `1 kg = 1,000 g` conversion line and a note that past costs stay unchanged.
- [ ] **Step 4:** Run focused tests; confirm PASS.
- [ ] **Step 5:** Commit `feat(web): editable ingredient purchase units`.

### Task 11: Verification and handoff

**Files:** Modify: `STATUS.md`, `docs/AGENT_COORDINATION.md`, `docs/UI_OVERHAUL_GUIDE.md`, `.superpowers/sdd/2026-11-22-ui-consolidation/progress.md`

- [ ] **Step 1:** Run `pnpm lint && pnpm typecheck && pnpm test`; require exit 0 and no new skipped suites.
- [ ] **Step 2:** Add one handoff line per completed task to the three docs and a ruling line to the SDD progress file, recording the litre=gram and delete/activation decisions.
- [ ] **Step 3:** Commit `chore: record workflow and users handoff`.
- [ ] **Step 4:** Dispatch one fresh whole-branch reviewer over this plan's commits; fix any Critical/Important findings with RED→GREEN tests before reporting done.
- [ ] **Step 5:** Report to the owner, keeping Task 16 unticked and the DB/Docker/browser blockers open.
