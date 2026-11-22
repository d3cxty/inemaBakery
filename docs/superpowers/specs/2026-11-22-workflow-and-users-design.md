# Design — batch delivery, request tracking, names, users, purchase units

Date: 2026-11-22
Status: APPROVED (owner pre-approved the next step and delegated option choice)

## Goal

Close four owner-reported gaps without inventing requirements:

1. A saved batch must have a visible lifecycle: **Manufactured → Pending delivery → Delivered**.
2. Alimentation must be able to track the requests it sends.
3. Shop/request/transfer screens must show human names, not raw numeric IDs.
4. The admin Users page must actually work: list, create, edit role, activate/deactivate, reset PIN, delete.
5. Admin must be able to change an ingredient's purchase unit between packets, litre, kg, etc.

## Source of truth and constraints

- `docs/ORIGINAL_PLAN.md` wins over the historical build guide. Approved defaults D5–D8, D11 and D12 apply.
- Quantities are stored only in `gram`, `piece`, `fraction`, `flat`; money and ingredient math use `decimal.js`/`NUMERIC`.
- Ledger rows are immutable and their costs stay frozen. Past batch costs must never shift because an admin edits an ingredient.
- No plain-text PIN is stored or returned; all user routes are `admin`-only; no cost/margin data to non-admin roles.
- All new UI strings go in `lib/copy.ts`; token-only styling; 360px-first; lucide icons via `components/icons.ts`.
- TDD for pure/domain and service logic; supertest for every new route; `pnpm lint && pnpm typecheck && pnpm test` before commit.

## Options considered and chosen

### Batch delivery status

- **A (chosen): derive status from the existing `shop_transfers` row.** No new enum/column/migration. A batch with no transfer is *Manufactured*; with an unconfirmed transfer it is *Pending delivery*; once the shop confirms receipt it is *Delivered*. Existing `POST /shop-transfers/:id/confirm` remains the single event that makes shop stock visible.
- B: add a `delivery_status` column plus a status-update endpoint. Rejected: duplicates the transfer's truth, needs a migration, and would let a batch be called "delivered" without shop confirmation.
- C: manual status toggled by workers. Rejected for the same reason and for audit ambiguity.

### Request tracking

- **A (chosen): make `/requests` the tracking screen.** Add product/tier names, plain-language status, the fulfilling batch and that batch's delivery status. Alimentation sees only its own requests; worker/admin see all and keep the status actions.
- B: a separate `/requests/tracking` tab. Rejected: duplicates the list and breaks the "one place per job" decision.
- C: put tracking in Home. Rejected: Home is a summary, not a workspace.

### Names instead of IDs

- **A (chosen): enrich API list/detail responses with the labels** (`productName`, `tierLabel`, batch/request references) and use `NameSelect` for all create/select controls. One API change per domain, no extra client fetch per row.
- B: client-side lookups from `/products` and `/products/tiers` on each screen. Rejected: three extra requests per screen and repeated mapping logic.

### User management

- **A (chosen): build the missing `admin`-only `/users` API first, then wire the existing page.** Create/list/update/activate/reset-PIN/delete with audit rows. Deactivate rather than hard-delete by default; hard delete is allowed only when no FK references exist, never for self or the last active admin.
- B: add only activation so the two stub buttons work. Rejected: the owner explicitly asked for create/delete/"everything".
- C: client-only state. Rejected: violates the no-business-logic-in-web rule.

### Ingredient purchase unit

- **A (chosen): extend the admin `PATCH /ingredients/:id` with `purchaseUnitType`, `size` and `packetBase`, and support litre/ml in the pure `resolvePurchaseUnit` helper as gram-equivalent volumes (1 L = 1,000 g, 1 ml = 1 g).** This keeps the stored base unit in `gram`, so existing recipe lines, stock quantities and frozen ledger costs remain valid while the admin can switch between kg, packet, sack, tray, piece, litre and ml. The UI shows the conversion live. The density=1 assumption is a documented decision, not a claim about the original plan.
- B: add a `millilitre` base unit. Rejected: forbidden by the base-unit rule and would require migrating recipes, stock and ledger snapshots.
- C: make litre a display-only alias for kg. Rejected: hides the conversion from the user.

## Detailed design

### 1. Batch delivery

**API**
- `packages/domain/src/delivery.ts`: pure `getDeliveryStatus(transferStates: Array<"pending"|"confirmed">)` → `"manufactured" | "pending_delivery" | "delivered"`; `deliveryStatusLabel` lives in `lib/copy.ts` on the web.
- `apps/api/src/services/production.ts`:
  - `logBatch` derives `production_batch_outputs` from `recipe_yields` when the caller sends no `outputs`, scaling by the resolved batch scale with `Decimal` and rounding to whole units. This makes "Send to shop" possible without changing the batch-create UI.
  - `listProductionBatches` and `getProductionBatch` attach `deliveryStatus` from `shop_transfers` (any confirmed → delivered; else any pending → pending_delivery; else manufactured) and `transfers` with `{ id, tierId, unitsSent, confirmedAt }`.
- No schema change.

**Web**
- `/production`: status pill beside the cost pill.
- `/production/[id]`: delivery status pill; an "Outputs and delivery" list showing tier name, units, and per-output "Send to shop" (worker/admin) opening a sheet with units and an optional linked request; `POST /shop-transfers` with `{ batchId, tierId, unitsSent, productionRequestId? }`; after success refetch detail. No revenue shown.
- `/transfers`: use `tierLabel`/`productName` from the enriched response and keep "Confirm receipt" for admin/alimentation.

### 2. Request tracking

**API**
- `services/requests.ts`: `listProductionRequests(db, actorUserId, role)` filters to `requestedByUserId === actorUserId` for `alimentation`; enriches each row with `productName`, `tierLabel`, `fulfilledBatchId`, and `deliveryStatus` for the linked batch. `getProductionRequest` gets the same enrichment.
- Keep the existing transition rules (`pending → in_progress|cancelled`, `in_progress → fulfilled|cancelled`) and the requirement that `fulfilled` carries a `batchId`.

**Web**
- `/requests`: name pickers from `/products` and `/products/tiers`, filtered tiers per product; cards show `Product · Tier`, quantity, plain-language status, notes, linked batch and its delivery status; worker/admin get Start, Cancel and Mark fulfilled with a batch picker so the API gets a real `batchId`.
- Remove the worker "Send request" shortcut from `home-actions.ts` because the API forbids it.

### 3. Shop stock and sales

- Fix `/shop/stock` to read the actual balance shape `{ sent, sold, unsoldOrWasted, balance }` and render tier labels.
- Sales screen already displays `tier.label`; no change.

### 4. Users

**Domain/API**
- `packages/domain/src/schemas.ts`: phone (normalized 10-digit local or `+25078…`), PIN `^\d{4,6}$`, role enum, create/update/reset schemas.
- `apps/api/src/services/users.ts`: list/create/update/delete/resetPin using `normalizePhone` and `hashPin` from `services/auth.ts`; never select or return `pin_hash`; duplicate phone → 409; FK-restricted delete → 409 with a clear message; guard self-delete and last-active-admin deactivation/downgrade/deletion; write `audit_log` rows for every mutation with `actor_user_id`.
- `apps/api/src/routes/users.ts` mounted at `/api/v1/users`, every route behind `requireAuth, requireRole("admin")`: `GET /`, `POST /`, `PATCH /:id`, `DELETE /:id`, `POST /:id/pin`. Supertest: happy path, 400 validation, 401 unauthenticated, 403 for worker/alimentation, 409 duplicate/last-admin.
- `GET /api/v1/audit` (admin-only) so the existing Audit screen has a data source and the new user changes are visible there.

**Web**
- Replace the stub `/users` page with a working workspace: list with role/active pills; Add user sheet (phone, PIN, role); per-row role select, Activate/Deactivate, Reset PIN, Delete with confirmation sheet; loading/empty/error states; all strings in `copy.ts`.
- Update `task13.test.ts`, which currently locks in the stub strings.

### 5. Ingredient purchase unit

- `packages/domain/src/units.ts`: `resolvePurchaseUnit("litre")` → `{ baseUnit: "gram", baseQtyPerPurchaseUnit: 1000 }`; `"ml"` → gram/1. Update pure tests.
- `PATCH /ingredients/:id`: accept `{ name?, purchaseUnitType?, size?, packetBase? }` (at least one), admin-only; service resolves the unit, updates `baseUnit`, `purchaseUnitType`, `baseQtyPerPurchaseUnit` and recomputes `unitCostRwf` from the stored `purchasePriceRwf`. No movement row, no change to existing costs/history.
- `/stock/[id]`: add an admin "Unit" action sheet with the purchase-unit select, size/packet-base fields and a live `1 kg = 1,000 g` style conversion line; show the same conversion on the top card.

## Tests

- Domain: delivery status from transfer states; litre/ml resolution; user schema normalization.
- API: production outputs derived from recipe yields; enriched batch/request/transfer responses; user routes (happy/400/401/403/409/audit); ingredient unit update and cost recomputation.
- Web: pure helpers for labels and status visibility; source/rendering-safe assertions for name pickers and role-gated actions; updated users-page tests.
- Full gate: `pnpm lint && pnpm typecheck && pnpm test`; no new skipped suites.

## Decisions, risks, out of scope

- Litre and ml are treated as gram-equivalent for costing; document in `STATUS.md`. No density table is introduced.
- Deactivation takes effect at next login; existing signed sessions are not re-checked against the DB per request. Recorded as a follow-up, not silently assumed.
- Hard delete is best-effort against FK references; blocked with 409 rather than cascading history.
- DB integration suites remain skipped (`TEST_DATABASE_URL` unset); migration `0002_legal_shard.sql`, Docker/headless-browser visual checks and Task 16 stay open.
- Audit writes for login success/failure and batch creation remain a separate follow-up; this change adds user-management audit rows and an audit read endpoint only.
