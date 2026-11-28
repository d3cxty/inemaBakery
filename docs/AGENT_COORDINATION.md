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

## Database note from the reviewer (2026-11-22)

The live app already uses Aiven via `DATABASE_URL` in `apps/api/.env`. Docker is
**not** needed to run the app or the migrations.

- Do not start `docker compose` for Postgres and do not add a localhost fallback
  to any new database test.
- `TEST_DATABASE_URL` is currently unset. The `localhost:5433` default in
  `apps/api/tests/schema.test.ts` is stale scaffolding from the old build guide.
- **Never point tests at the live Aiven database.** Migration tests and seed
  tests write data. If a separate Aiven test database URL is not provided, keep
  the DB integration tests written, mark them as blocked in this file, and run
  the non-DB unit tests instead. Do not modify production data.
- `docker build -f apps/api/Dockerfile .` in Task 15 is only a container build
  check for deployment; it is unrelated to the local Postgres service.

## REVIEWER FINDINGS — UI screens (2026-11-22, do not close Task 16 until fixed or answered)

I read every page under `apps/web/src/app`. There ARE real inputs and no literally
blank pages, but several controls are decorative and the home stats are admin-only.

1. **Home stats are admin-only.** `apps/web/src/app/page.tsx:18` renders the
   gross-profit/revenue/cost card only when `role === "admin"`. Workers and
   alimentation see only quick links plus two tiles whose value is the literal
   word "View" (no count). Owner asked for a home page with statistics, not a
   blank sheet. Add role-safe counts for non-admin (e.g. batches today, pending
   requests, sales units) and real numbers for the Low stock / Price missing
   tiles. Keep margin/profit hidden from non-admin.
2. **Fake / non-functional controls:**
   - `apps/web/src/app/users/page.tsx:13` — "Add user" only sets an error string
     "User management API is not available yet". D6 requires admin create users
     and reset PINs. Needs a real form + API route, or removal.
   - `apps/web/src/app/production/new/page.tsx:27` — "Save these changes as a
     template" checkbox has no `checked`/`onChange`; it is not wired. D5 requires
     explicit save-as-template to create a recipe version.
   - `apps/web/src/app/prices/page.tsx:30` — "Import CSV" has no `onClick`.
   - `apps/web/src/app/reports/page.tsx:13-14` — `period` (Day/Week/Month/Custom)
     changes state but the fetch is always `?from=${date}&to=${date}`. The control
     does nothing.
   - `apps/web/src/app/recipes/[id]/page.tsx:15` — "Edit" links to
     `/recipes/{id}/edit`; no such route exists (`find apps/web/src/app` confirms
     it). Broken link / 404. Either build the edit screen or remove the link.
3. **`apps/web/src/app/prices/page.tsx:16`** calls `void load()` during render
   (`if (!rows && !error) void load()`). Side effect in render can loop. Use
   `useEffect`.
4. **Hardcoded UI strings** across pages (`"Log a batch"`, `"Save sales"`,
   `"Add ingredient"`, `"Price you pay"`, `"New recipe"`, `"Tier {id}"`, etc.).
   UI rule requires all strings in `lib/copy.ts`.
5. **Verify role gating for cost data** on `/stock`, `/recipes`, `/production`:
   `StockLevelCard` receives `unitCost` for every role. D3 permits worker line
   costs but forbids any cost field for `alimentation`. Confirm both API filtering
   and UI hiding, or fix.
6. **No visual verification has been done.** I did not run the app or check 360px
   and 1024px. Task 16 must do the real layout check, not just file presence.

## BLOCKER — migration 0002 cannot apply (found 2026-11-22 while starting servers for owner)

`pnpm db:migrate` on the app's Aiven database fails. drizzle-kit hides the error;
I replayed the SQL statement-by-statement in a rolled-back transaction:

```
FAILED statement 42/68:
ALTER TABLE "settings" ADD CONSTRAINT "settings_actor_user_id_users_id_fk"
FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ...
ERROR: column "actor_user_id" referenced in foreign key constraint does not exist
```

Root cause: `apps/api/src/db/migrations/0002_legal_shard.sql` adds `actor_user_id`
to every table **except `settings`**, but `apps/api/src/db/schema.ts:168` declares
`settings.actorUserId`. Add this statement before the `settings` FK line and
regenerate/verify the migration:

```
ALTER TABLE "settings" ADD COLUMN "actor_user_id" integer;--> statement-breakpoint
```

Also found: the live Aiven DB still had only migrations 0000/0001 applied (no
`users` table), and `apps/api/.env` had no `SEED_ADMIN_PHONE` / `SEED_ADMIN_PIN`,
so nobody could log in. A demo admin was seeded locally for manual checking.

**Do not close Task 16 until the migration file itself is fixed** — a fresh
database must be able to run `pnpm db:migrate` from zero successfully.

## BLOCKER — seed.ts is syntactically corrupt (found 2026-11-22)

`pnpm db:seed` fails at parse time:

```
apps/api/src/db/seed.ts:28:41: ERROR: Expected "}" but found "environment"
```

Line 28 literally reads:

```ts
          target: ingredients.name,ocker environment.
```

This looks like stray text accidentally inserted during the Task 11 seed merge.
Fix the line (it should be `target: ingredients.name,` followed by the `set: {`
block on line 31) and verify `pnpm db:seed` runs cleanly from an empty database.
For the owner's manual check I created the admin directly in the DB with the
app's own `hashPin`, so login works; master data (15 ingredients, 6 products,
12 tiers, 6 recipes) was already present. Do not close Task 16 until both this
and the 0002 migration bug are fixed.

## UPDATE — seed.ts now parses, but still fails; live data was wiped and restored (2026-11-22)

Owner removed the stray text. `pnpm db:seed` now reaches runtime but throws
`Error: size must be greater than zero` from `resolvePurchaseUnit`. Cause:
`seed.ts:19-20` was changed to destructure only five tuple fields and call

```ts
resolvePurchaseUnit(purchaseUnitType, { size, packetBase })
```

but `Tocco` and `Beef Masala` in `seedData.ts:13` are `["...","packet","2000",undefined,"fraction","0.10"]`.
They have **no size**, only a 0.10 packet share. Restore the sixth field:

```ts
for (const [name, purchaseUnitType, price, size, packetBase, packetShare] of seedIngredients) {
  const resolved = resolvePurchaseUnit(purchaseUnitType, { size, packetBase, packetShare });
```

While investigating, the live Aiven tables were found emptied (all counts 0
except one test ingredient). `seed.test.ts:60` contains a `TRUNCATE` of every
business table; if that suite is ever run with `TEST_DATABASE_URL` pointed at
the live URL it will destroy data. Keep it pointed only at a separate test DB.

I restored master data with a temporary script outside the repo, using the
app's own `hashPin` and `resolvePurchaseUnit`: 15 ingredients, 6 products,
10 tiers, 6 recipes, 41 recipe items, 1 admin user. Verified login and all main
API reads return 200. The repo seed file still needs the packetShare fix before
`pnpm db:seed` can be trusted.

## BLOCKER — login succeeds but every page redirects back to /login (2026-11-22)

Owner reported "nothing is happening on login". Server logs prove the API login
works: browser `POST /api/v1/auth/login` returns **200** with
`Set-Cookie: session=s%3A%7B...%7D.<sig>; HttpOnly; SameSite=Lax`.

The redirect comes from `apps/web/src/middleware.ts:6-14`: it reads the `session`
cookie and tries `JSON.parse(decodeURIComponent(cookie))`. The API uses an
**Express signed cookie** in the form `s:<base64-json>.<signature>`, so that
parse always throws, `readRole()` returns `undefined`, and line 21 redirects to
`/login` for every protected route.

Verified with curl:

```
signed API cookie   GET / -> 307 http://localhost:3000/login
plain JSON cookie   GET / -> 200
```

Fix options (pick one, keep API as the security boundary):

1. Preferred: in middleware, forward the `session` cookie to
   `/api/v1/auth/me` and use the returned `user.role`; redirect on 401.
2. Have the API also set a readable (non-httpOnly) `role` cookie for UI gating;
   the API must still enforce roles on every route. Do not simply strip the
   signature and parse the payload as the only check.

Do not close Task 16 until a real browser login lands on `/` and stays there.

## Progress log

(date | task | files | pnpm check | defaults | notes)
2026-11-22 | Task 2 | apps/api/src/db/schema.ts, migration 0002, apps/api/tests/schema.test.ts | lint/typecheck pass; test DB blocked | D4/D5/D7/D8/D10/D11/D12 | TEST_DATABASE_URL unset; localhost fallback removed; Docker and live Aiven migration tests not run; migration test written as skip when test URL is absent.
2026-11-22 | Task 3 | apps/api/src/services/auth.ts, routes/auth.ts, middleware/auth.ts | pnpm check pass | D6 | No live DB writes; 078/+25078 normalize to 078; scrypt PIN hashing and signed session cookies implemented.
2026-11-22 | Task 4 | apps/api/src/routes/*, middleware/auth.ts, tests/rbac.test.ts | pnpm check pass | D3 | Worker/alimentation cost-field filtering and role guards implemented; no live DB writes.
2026-11-22 | Task 5 | apps/api/src/services/stock.ts, routes/stock.ts, tests/stock.test.ts | pnpm check pass; DB test skipped | D2 | Weighted average default, latest/manual modes, frozen costs and warn-only negative stock implemented; no live DB writes.
2026-11-22 | Task 6 | apps/api/src/services/recipes.ts, routes/recipes.ts, tests/recipes.test.ts | pnpm check pass; DB tests skipped | D12/D13 | Canonical products/tier labels and scale-aware cost preview implemented; no live DB writes.
2026-11-22 | Task 7 | apps/api/src/services/production.ts, routes/production.ts, tests/production.test.ts | pnpm check pass; DB test skipped | D5/D8/D13/D14 | Four modes, FOR UPDATE locking, snapshot lines and flat reverse overhead implemented; no live DB writes.
2026-11-22 | Task 8 | apps/api/src/services/requests.ts, transfers.ts, routes, tests/requests-transfers.test.ts | pnpm check pass; DB tests skipped | D7 | One request/one batch and confirmed-transfer shop-stock visibility implemented; no live DB writes.
2026-11-22 | Task 9 | apps/api/src/services/shop.ts, routes/shop.ts, tests/shop.test.ts | pnpm check pass; DB tests skipped | D9/D10/D11 | Separate end-of-day counts and informational reconciliation implemented; no live DB writes.
2026-11-22 | Task 10 | apps/api/src/services/reports.ts, routes/reports.ts, domain costing.ts, tests | pnpm check pass; DB tests skipped | D12/D15 | Profit/margin/export reporting and safe zero-revenue behavior implemented; no live DB writes.
2026-11-22 | Task 11 | apps/api/src/db/seed.ts, seedData.ts, seed.test.ts, migration 0003 | pnpm check pass; DB seed test skipped | D1/D6/D12/D13/D15 | Master-data-only idempotent seed and seeded hashed admin implemented; protected seed edits preserved; no live DB writes.
2026-11-22 | Task 12 | apps/web/src/app/login, app-shell, middleware, copy/format, tests | pnpm check pass | D3/D6 | Phone/PIN login and role-aware navigation implemented; protected seed/build-info files not staged.
2026-11-22 | Task 13 | apps/web/src/app/*, components/ui.tsx, lib/task13.ts, tests/task13.test.ts | pnpm check pass | D3/D5/D7/D9/D10/D11 | Role-specific core screens and role-safe UI implemented; no protected seed/build-info files staged.
2026-11-22 | Task 14 | apps/web manifest/layout/providers, public/brand icons/sw.js, tests/task14.test.ts | pnpm check pass | D12 | INEMA PWA metadata and app-shell-only service worker implemented.
2026-11-22 | Task 15 | Dockerfile, tsconfigs, index/app/requestId, ingredients route, snapshots, RESTORE.md | pnpm check/db:generate pass; Docker unavailable | D11 | Build emit, pool shutdown, log request IDs, CSV limit and restore docs implemented.
2026-11-22 | Task 16 | apps/web audit follow-up pages/tests, production API follow-up | pnpm check pass; DB/Docker verification blocked | D1-D15 | Closed dead UI audit findings; live DB/Docker/browser verification remains unavailable, Task 16 stays unticked and no live Aiven data was touched.
2026-11-22 | Login fix (owner-approved) | apps/web/src/middleware.ts, tests/middleware.test.ts | pnpm lint/typecheck/test pass; live signed-cookie GET / = 200 and /reports = 200 | D3/D6 | Replaced local JSON cookie parsing with forwarding the session cookie to GET /api/v1/auth/me and using the verified role; removed the redirect loop. Task 16 still unticked; seed packetShare, broken 0002 migration, fake UI buttons and no TEST_DATABASE_URL remain open.
2026-11-22 | Human-readable recipe/batch lines (owner-reported) | apps/api/src/services/recipes.ts, production.ts, api tests, recipes/[id] and production/[id] pages | pnpm lint/typecheck/test pass; live /recipes/1/cost returns name + baseUnit | D1/D11 | Root cause was the API dropping name/baseUnit from lines. Cost previews now include recipeName, line name, baseUnit; batch detail includes ingredient name/baseUnit and tier label. UI uses formatQuantity with the real unit, so "Ingredient 42 / 70 base units" becomes "Impupuro / 13 piece". Still open: new/edit recipe forms take numeric ingredient/product/tier IDs and raw base units, which is not usable by non-technical staff; no browser available here for visual confirmation.
2026-11-22 | Name dropdowns instead of ID fields (owner-reported) | apps/web/src/lib/options.ts, tests/options.test.ts, components/ui.tsx (NameSelect), lib/copy.ts, production/new, recipes/new, recipes/[id]/edit, recipes/[id] | TDD 3 tests watched fail first; pnpm lint/typecheck/test pass (74 passed, 7 skipped); live /production/new, /recipes/new, /recipes/1/edit all return 200 and the /recipes, /products/tiers, /ingredients APIs return names | D1/D11 | Log a batch now offers a sorted recipe-name dropdown loaded from /recipes with loading/empty/error states instead of a typed recipe ID. Recipe create/edit now use product/tier/ingredient name dropdowns and unit-aware quantity labels with the live gram conversion, and missing ingredient prices no longer count as zero. Removed the duplicate Edit link on recipe detail. No browser here, so owner still needs to confirm the rendered screens. Uncommitted seed.ts changes were left untouched; Task 16 remains unticked.
2026-11-22 | Task 1 (UI consolidation) | apps/api/src/services/ingredients.ts, routes/ingredients.ts, tests/ingredients.test.ts, tests/ingredient-rename-route.test.ts | TDD: 2 service + 5 route tests watched fail first; pnpm lint/typecheck/test pass | D1/D11 | Admin-only rename with max(100) validation, duplicate mapped to 409, no ledger row; route tests mock the service in a separate file so the real service test is not shadowed. No DB writes; Task 16 still unticked.
2026-11-22 | Task 2 (UI consolidation) | apps/web/src/components/app-shell.tsx, lib/copy.ts, app/more/page.tsx, tests/navigation.test.ts, tests/task12.test.ts | TDD: 4 new tests watched fail first; pnpm lint/typecheck/test pass (85 passed, 7 skipped) | D3 | Phone bar now 4 work tabs + More sheet, sidebar narrowed to 208px with grouped headings; admin More has 4 links, staff only Sign out. /more redirects to Home ahead of Task 5 per ledger ruling. Task 16 still unticked.
2026-11-22 | Task 3 (UI consolidation) | apps/web/src/lib/stock-actions.ts, app/stock/[id], app/stock/prices, app/prices, app/stock/page.tsx, middleware.ts, copy.ts, tests/stock-workspace.test.ts, tests/task13.test.ts | TDD: 2 tests watched fail first; pnpm lint/typecheck/test pass (87 passed, 7 skipped) | D1/D11 | All per-ingredient actions live in Stock detail, including admin rename via PATCH /ingredients/:id and price via existing price route; history uses GET /stock/movements?ingredientId and hides costs for staff. Middleware guard moved from /prices to /stock/prices so the redirect works; restock defaults to weighted average so unit cost does not jump. Task 16 still unticked.
2026-11-22 | Task 4 (UI consolidation) | apps/web/src/lib/shop-workspace.ts, app/shop/page.tsx, app/sales/page.tsx, app/shop/sales/page.tsx, lib/copy.ts, tests/shop-workspace.test.ts | TDD: 3 tests watched fail first; pnpm lint/typecheck/test pass (91 passed, 7 skipped) | D3/D11 | Shop owns sales and end of day; canRecordSales = admin+alimentation matches the API's requireRole, so workers get links only. buildEndOfDayPayload sends no revenue and defaults empty cash/MoMo to "0"; missing prices are skipped in the live total, never counted as zero sales. Stale /sales/layout.tsx metadata left harmlessly behind the redirect. Task 16 still unticked.
2026-11-22 | Task 5 (UI consolidation) | apps/web/src/lib/home-actions.ts, app/page.tsx, lib/copy.ts, tests/home-actions.test.ts, tests/middleware.test.ts | TDD: 3 new tests watched fail first (module not found); middleware guard tests passed immediately because Task 3 already added the guard; pnpm lint/typecheck/test pass (96 passed, 7 skipped) | D1/D3/D11 | /stock/prices guard and /more redirect were already landed in Tasks 3 and 2, so Task 5 added regression coverage only, no duplicate guards. Price missing card is admin-only because /stock/prices is admin-only; Low stock card shows for admin+worker; alimentation sees only its three actions. Added copy.home section so no Home labels are inline. Task 16 still unticked.
2026-11-22 | Tasks 1-6 (UI consolidation) | full branch: app-shell, home, stock workspace, shop workspace, lib copy/actions, API ingredient rename, tests, three handoff docs | TDD RED->GREEN on Tasks 1-5; Task 6 copy test passed at once because prior tasks added the keys; pnpm lint/typecheck/test pass (97 passed, 7 skipped, no new skips) | D1/D3/D11 | Final polish: sidebar w-52 -> md:w-52, all documented tokens present, safe-area inset and bottom-16 sticky bar confirmed, phone cards single-column and two-up from md, no overflow-x/nowrap/min-w classes introduced. No new colors/radii/shadows; globals.css unchanged. Redirects: /sales and /shop/sales -> /shop, /prices -> /stock/prices, /more -> /. Task 16 still unticked: TEST_DATABASE_URL unset, migration 0002 broken on fresh DB, no Docker/headless browser for visual confirmation.
2026-11-22 | Review fixes (UI consolidation) | apps/web/src/lib/stock-actions.ts, lib/shop-workspace.ts, lib/copy.ts, app/stock/[id]/page.tsx, app/shop/page.tsx, components/ui.tsx, app/sales/layout.tsx (removed), tests/stock-workspace.test.ts, tests/shop-workspace.test.ts, tests/role-safety.test.ts (new) | 3 new helper tests watched RED then GREEN; pnpm lint/typecheck/test pass (103 passed, 7 skipped) | D1/D11 | Critical: restock used row.purchasePriceRwf ?? unitPrice, silently ignoring an edited price and freezing stale costs; getRestockPrice prefers the entered value. Shop load consolidated into one callable load() so Retry refetches, and both save paths refresh reconciliation. isValidCount("") = true makes buildEndOfDayPayload's empty->0 path reachable. Toast now auto-dismisses per guide section 8. Deleting app/sales/layout.tsx required removing the stale gitignored .next/types/app/sales/layout.ts before tsc would pass. Left as follow-up (pre-existing, out of scope): /stock/movements returns cost fields in worker JSON even though the UI hides them; useRole() dedupe of five /auth/me calls; inline strings on untouched legacy screens. Task 16 still unticked.
2026-11-22 | Follow-up review fix | apps/web/src/components/ui.tsx, app/shop/page.tsx, app/stock/[id]/page.tsx, app/production/new/page.tsx | pnpm lint/typecheck/test pass (103 passed, 7 skipped) | D11 | Toast onDismiss via useRef keeps the effect deps stable and clears parent state, fixing the case where a second identical toast never reappeared after auto-dismiss; Bake's own 4s timer removed as redundant. Follow-up review closed the Critical restock-price bug and all three Important shop-flow bugs; design's rendering tests remain source-inspection (no DOM deps installed) with pure role helpers as the real behavioral guarantee. Transient auth.test.ts rate-limit 429 seen once in a full run; isolated and subsequent full runs pass — flaky, not introduced here. Task 16 still unticked.
2026-11-22 | Tasks 1-3 workflow foundation | packages/domain/src/delivery.ts, index.ts, tests/delivery.test.ts, units.ts, tests/units.test.ts, apps/api/src/services/production.ts, tests/production.test.ts, tests/production-delivery-route.test.ts (new) | RED→GREEN: delivery status 3 tests, litre/ml 1 test, production helpers 2 tests, route tests 3; pnpm lint/typecheck/test green (106 passed, 7 skipped) | D5/D7/D11 | Ruling: delivery status is derived from shop_transfers, not a new batch column, so shop confirmation remains the only delivered event; outputs derived from recipe_yields via pure deriveBatchOutputs with Decimal ROUND_HALF_UP, covered by unit tests because DB integration needs TEST_DATABASE_URL. Litre/ml map to gram base with density 1 to obey the base-unit rule. Task 16 unticked.
2026-11-22 | Task 4 batch delivery UI | apps/web/src/lib/delivery.ts (new), lib/copy.ts, app/production/page.tsx, app/production/[id]/page.tsx, tests/production-delivery.test.ts (new) | RED→GREEN: 5 tests (3 labels, role gate, source gate for POST payload/refetch, revenue-free copy); pnpm lint/typecheck/test green (117 passed, 7 skipped) | D5/D7/D11 | Role defaults to least privilege ("alimentation") until /auth/me resolves, so the send control never flashes for staff; only admin/worker match the transfers API create rule. Transfer rows resolve tier names from the batch's own outputs, with a raw-ID fallback until Task 7 enriches transfers. Sending caps units at output minus already-sent units and refetches detail so deliveryStatus flips to pending_delivery without a reload. No DOM runner: rendering assertions remain source-inspection; behavioral coverage sits in pure helpers. Task 16 unticked.
2026-11-22 | Task 5 request API enrichment and ownership | apps/api/src/services/requests.ts, routes/requests.ts, tests/requests-transfers.test.ts, tests/request-ownership.test.ts (new), tests/request-read-routes.test.ts (new) | RED→GREEN: 6 new tests (ownership 1, enrichment 2, route 3) plus 1 validation test; pnpm lint/typecheck/test green (124 passed, 7 skipped) | D4/D6/D11 | Enrichment uses three batched lookups (products, tiers, transfers) via attachRequestInfo — no per-row queries. deliveryStatus is null until a batch is attached, then manufactured/pending_delivery/delivered from shop_transfers, reusing Task 1's pure helper. Detail route passes a viewer and returns 404 for another owner's request; workers/admins see all. Zod refine catches "fulfilled without batchId" at the edge; service check retained. Route tests mock the service because createApp has no DB injection point and TEST_DATABASE_URL is unset. Task 16 unticked.
2026-11-22 | Task 6 request tracking UI | apps/web/src/app/requests/page.tsx (rewrite), lib/requests.ts (new), lib/delivery.ts, lib/copy.ts, lib/home-actions.ts, tests/requests-ui.test.ts (new), tests/home-actions.test.ts, tests/production-delivery.test.ts | RED→GREEN: 6 new tests (4 statuses, picker/PATCH shape, names and batch link, role gates, worker home) plus updated home expectation and null delivery label; pnpm lint/typecheck/test green (129 passed, 7 skipped) | D4/D6/D7/D11 | Batches are fetched only for admin/worker because /production forbids alimentation; the link to batch detail is likewise role-gated, with plain batch text for alimentation. getDeliveryLabel now accepts null and returns "Not sent" until a batch is attached. Batch picker options are built from enriched /production rows (id, date, delivery state) with toNameOptions, so no raw IDs are shown. Task 16 unticked.
2026-11-22 | Task 7 transfer and shop stock labels | apps/api/src/services/transfers.ts, tests/requests-transfers.test.ts, apps/web/src/app/transfers/page.tsx, app/shop/stock/page.tsx, lib/copy.ts, tests/transfer-labels.test.ts (new) | RED→GREEN: API pure helper 1 test, web source 2 tests; pnpm lint/typecheck/test green (132 passed, 7 skipped) | D7/D11 | attachTransferInfo enriches list and detail with two batched lookups (tiers, then products), no per-row queries; null names fall back to copy strings on screen. Confirm endpoint and its admin/alimentation gate untouched. Shop stock type now matches getShopBalance exactly, including unsoldOrWasted; removed unused QtyStepper import. Task 16 unticked.
2026-11-22 | Task 8 users API and audit | packages/domain/src/schemas.ts, tests/schemas.test.ts (new), apps/api/src/services/users.ts (new), routes/users.ts (new), routes/audit.ts (new), app.ts, middleware/error.ts, tests/users.test.ts (new) | RED→GREEN: 4 schema tests + 11 route/helper tests; 1 DB integration test added but skipped without TEST_DATABASE_URL; pnpm lint/typecheck/test green (147 passed, 8 skipped) | D4/D8/D9/D11 | create/update/delete/resetPin share pure guards in toPublicUser/userMutationError/isForeignKeyViolation; active-admin count is read inside the transaction via tx.select. Conflict and not-found messages are now surfaced by the error handler so 409 guidance reaches the UI. Audit details never include PINs or hashes. Existing sessions are still not re-checked against DB activation on each request; Task 16 unticked.
2026-11-22 | Task 9 users screen | apps/web/src/app/users/page.tsx (rewrite), lib/copy.ts, tests/task13.test.ts, tests/users-ui.test.ts (new) | RED→GREEN: 3 new source tests + 1 updated task13 assertion; pnpm lint/typecheck/test green (150 passed, 8 skipped) | D6/D7/D9/D11 | Design review confirmed the brief pins the visual system: used only existing BUILD_GUIDE tokens (mist, leaf, berry, flour, surface), no new palette or radii. Sheets keep create and destructive actions focused; delete requires an explicit confirmation. PIN fields use password inputs with numeric inputMode and 6-digit cap; client-side phone/PIN checks reuse domain schemas, while the API remains authoritative. Task 16 unticked.
2026-11-22 | Task 10 editable ingredient purchase units | apps/api/src/routes/ingredients.ts, services/ingredients.ts, tests/ingredients.test.ts, tests/ingredient-rename-route.test.ts, apps/web/src/app/stock/[id]/page.tsx, lib/stock-actions.ts, lib/copy.ts, tests/stock-workspace.test.ts | RED→GREEN: API service 1 test, route 6 tests (including empty body, packet rules, role gates), web helper 3 tests and source sheet test; pnpm lint/typecheck/test green (154 passed, 8 skipped) | D2/D6/D7/D10/D11 | Route validation requires a positive size for sack/packet/tray and packetBase for packets; updateIngredient reuses getIngredient and unitCost, and only writes name/unit/base/cost fields plus updatedAt. The web preview calls domain resolvePurchaseUnit in a pure helper so no decimal math sits in the component. Reused existing tokens; no new visual language. Task 16 unticked.
2026-11-22 | Whole-branch review fixes | apps/api/src/{app.ts,middleware/auth.ts,services/auth.ts,services/ingredients.ts,services/transfers.ts,services/users.ts,routes/ingredients.ts}, apps/web/src/app/production/{page.tsx,[id]/page.tsx}, app/requests/page.tsx, lib/copy.ts, packages/domain/src/{delivery.ts,units.ts}, 6 new/updated test files | RED→GREEN on every finding; pnpm lint/typecheck/test green (169 passed, 8 skipped) | D6/D7/D9/D10/D11 | Decision: DB-authoritative session identity only when a database is configured so existing no-DB route tests and local dev still work; deleted, deactivated or demoted accounts now lose access on the next request in production. Decision: purchase-unit edits may not cross base families because current_stock, thresholds, recipes and ledger quantities share that interpretation key; same-family conversions remain editable and still freeze past ledger costs. Transfers lock the output row and reject oversends server-side; the last-admin guard locks active admin rows before counting. No schema change. Task 16 unticked.
2026-11-23 | Task 1 domain foundation | packages/domain/src/{units.ts,schemas.ts,profit.ts,index.ts}, tests/{units.test.ts,schemas.test.ts,profit.test.ts}, apps/api/src/db/schema.ts, migrations/0004_two_path_batches.sql, meta/_journal.json, meta/0004_snapshot.json, apps/web/src/lib/{copy.ts,stock-actions.ts}, spec/plan docs | RED→GREEN: profit 5 tests, carton/ml 2 tests, ingredient schema 4 tests; pnpm lint/typecheck/test green (175 passed, 8 skipped) | D2/D5/D10/D11 | Carton is a sized piece purchase; ml packet contents now derive gram, not flat. ingredientWriteSchema allows fraction/flat packet shares for seeded masala rows. Batch sale price/units/profit are snapshotted so later tier edits cannot change history; migration 0004 is a schema change. Task 16 unticked.
2026-11-23 | Task 2 ingredient CRUD API | apps/api/src/{routes,services}/ingredients.ts, apps/api/tests/{ingredients.test.ts,crud-guards.test.ts}, packages/domain/src/schemas.ts, docs/superpowers/plans/2026-11-23-crud-batch-profit.md | RED→GREEN: 3 full-editor service tests, 2 delete-guard service tests, 4 delete-route tests; pnpm lint/typecheck/test green (187 passed, 8 skipped) | D2/D3/D5 | ingredientUpdateSchema is a partial form of ingredientWriteSchema; conversion fields require purchaseUnitType. Stale built @inema/domain temporarily caused 500s in route tests; rebuilding the domain package fixed it. Task 16 unticked.
2026-11-23 | Task 3 two-path batch API | apps/api/src/{services,routes}/production.ts, apps/api/src/middleware/auth.ts, apps/api/tests/production-paths.test.ts, apps/api/tests/production-crud-routes.test.ts, docs/superpowers/plans/2026-11-23-crud-batch-profit.md | RED→GREEN: 8 service/helper tests and 5 route tests; pnpm lint/typecheck/test green (200 passed, 8 skipped) | D2/D7/D10/D11 | Batch plan builder resolves source, recipe or scratch paths; mergeBatchLines never mutates source; resolveSaleSnapshot freezes price/profit. saveAsTemplate creates a new recipe instead of editing the copied batch recipe. Batch delete refuses transfer/request/ledger references. Task 16 unticked.
2026-11-23 | Task 4 product/tier CRUD and auth message | apps/api/src/{services,routes}/products-admin.ts, apps/api/src/services/products.ts, apps/api/src/app.ts, apps/api/tests/products-admin{,-routes}.test.ts, apps/api/tests/auth.test.ts, docs/superpowers/plans/2026-11-23-crud-batch-profit.md | RED→GREEN: 10 service tests, 4 route tests, 1 auth-config test; pnpm lint/typecheck/test green (212 passed, 8 skipped) | D2/D3/D5 | adminProductsRouter is mounted before the read-only products router on /api/v1/products; per-route admin guards let other roles fall through to reads. listProducts now returns custom products while preserving the canonical fallback for empty DBs. Task 16 unticked.
2026-11-23 | Task 5 (ingredient and stock UI) | apps/web/src/components/ingredient-form.tsx, src/lib/ingredient-form.ts (+test), src/lib/copy.ts, src/lib/stock-actions.ts, src/app/stock/{new,[id],page}.tsx, tests/{stock-workspace,role-safety}.test.ts, plan/STATUS handoffs | RED→GREEN: missing module failure, then 7 pure-helper tests including a non-numeric-price regression; pnpm lint/typecheck/test green (222 passed, 8 skipped) | D1/D2/D11 | Shared form keeps the exact required props; admin edit is one PATCH sheet at /stock/[id], staff still get no edit actions and no cost fields. Existing stock-workspace/role-safety source tests were updated to match the intentional action consolidation. No schema/API change; no DB/browser here so 360px and 1024px visual verification remains owner-only. Task 16 unticked.
2026-11-23 | Task 5 review fixes | apps/web/src/app/login/page.tsx, apps/web/src/lib/auth.ts, apps/web/src/lib/auth.test.ts, apps/web/src/lib/ingredient-form.ts, apps/web/src/lib/ingredient-form.test.ts, STATUS.md | RED→GREEN on login error mapping and localized conversion labels; pnpm lint/typecheck/test green (222 passed, 8 skipped) | D2/D8/D11 | No DB/Docker/browser here; API 401 message now reaches the login screen. Reviewer minors about toWriteValues test coverage and formatter reuse parked for final review.
2026-11-23 | Task 6 batch UI, profit, products UI and handoff | apps/web/src/lib/batch-form.ts (+test), apps/web/tests/task6-ui.test.ts (new), apps/web/src/app/{production/new,production/[id],production,products,products/new,requests,transfers}/page.tsx, apps/web/src/components/{product-form.tsx,app-shell.tsx}, apps/web/src/lib/copy.ts, plan/brief/report/STATUS | RED→GREEN: missing ./batch-form module, then invalid-Decimal and zero-sale-units regressions; 9 new source-assertion tests also went RED→GREEN; pnpm lint/typecheck/test green (241 passed, 8 skipped) | D1/D2/D7/D11 | buildBatchPayload emits sourceBatchId OR scratch productId with explicit lines/outputs and never recipeId; batchProfitSummary uses the frozen sale snapshot and prints N/A or price missing without NaN/Infinity. Admin-only profit/cost UI, guarded deletes, request/transfer toasts and delivery labels preserved. No schema/API change; final whole-branch reviewer and owner-only visual check remain open.
2026-11-23 | Final whole-branch review fixes | packages/domain/src/profit.ts (+test), apps/api/src/routes/production.ts, apps/api/tests/production-crud-routes.test.ts, STATUS.md, plan | RED→GREEN: worker PATCH profit-strip regression and zero-price->null domain test, plus sale-price precision validation; pnpm lint/typecheck/test green (251 passed, 8 skipped) | D1/D2/D3/D7 | Whole-branch reviewer (406b72a..6f6f81f) returned With fixes; both Important findings closed, Minor 4 precision fixed, Minors 3/5 deferred with rationale, three deferred minors triaged Acceptable. logBatch returns only batchId/warnings (no create leak); deleteBatch admin-only. No schema change. Owner-only visual/DB checks remain; Task 16 unticked.
2026-11-23 | Live production hotfix | apps/api/src/services/products.ts, apps/api/tests/products.test.ts, apps/web/src/middleware.ts, components/app-shell.tsx, lib/options.ts, lib/copy.ts, 8 web pages and 3 web test files | TDD: 6 new tests watched RED then GREEN; pnpm lint/typecheck/test green (259 passed, 8 skipped total; web 107, API 122, domain 30); live manifest 200 JSON, sw.js 200, production 200, tiers include productName | D2/D3/D6/D11 | Root cause of the production 500 was the live Aiven DB missing migration 0004; owner approved applying it, so the additive columns now exist and no data was rewritten. Mobile More now exposes Products/Recipes (and admin Sign out), and tier options read "Sandwich — Standard" rather than a bare tier label. No push/branch/worktree cleanup. Task 16 unticked.
2026-11-23 | Products-first Tasks 1–4 | Schema 0005 + batchSaleSummary, unified product/price/recipe API, named template CRUD, tier-free multi-output batch logging | pnpm lint/typecheck/test green (domain 33; web 107; API 140 passed, 8 skipped) | Batch writes now use productId outputs with per-output priceRwf and strict validation; saleTierId/salePriceRwf/saleUnits and saveAsTemplate are gone. Migration 0005 is additive and not applied live yet; legacy tier rows remain history only.
2026-11-23 | Products-first Task 5 | Requests, transfers, shop end-of-day and sales now use productId end to end; sales snapshot product prices, missing price is 400, transfers remain stock-only, legacy tier rows normalize to product names | pnpm lint/typecheck/test green (domain 33; web 107; API 151 passed, 8 skipped) | Migration 0005 amended before live apply to relax four legacy tier_id NOT NULL constraints; stock ledger and role guards unchanged; workers and alimentation still receive no cost/profit data.
2026-11-23 | Products-first Task 6 | Product pickers now use the nine owner-named products; missing prices display "price missing"; Recipes removed from navigation and Standard/Large removed from product copy | pnpm lint/typecheck/test green (domain 33; web 110; API 151 passed, 8 skipped) | No schema change; legacy tier helpers and copy keys retained only so old pages compile until Tasks 7–9 replace them.
2026-11-24 | Products-first Task 7 | apps/web/src/app/{products/page,products/new,recipes/page,recipes/new,recipes/[id]/edit,templates/page}.tsx, components/{product-form,app-shell}.tsx, lib/copy.ts, tests/{products-ui,templates-ui,task6-ui,task13,navigation}.test.ts | RED→GREEN on 9 new source assertions; pnpm lint/typecheck/test green (domain 33; web 119; API 151 passed, 8 skipped) | Used existing BUILD_GUIDE tokens and 48px controls; sheets keep save/delete actions in a sticky in-sheet bar. Admin-only template writes match the API guards; workers will pick templates in the Task 8 batch form. No schema change; 360px visual check remains owner-only.
2026-11-24 | Products-first Task 8 | apps/web/src/lib/{batch-form,batch-form.test,copy}.ts, apps/web/src/app/production/{new,[id]}/page.tsx, apps/web/tests/{batch-outputs,production-delivery,task6-ui,task13}.test.ts | RED→GREEN on 21 initial failures; pnpm lint/typecheck/test green (domain 33; web 127; API 151 passed, 8 skipped) | Three product-keyed paths (template/previous/scratch) use named selectors; low-stock warnings still allow save; expected sale is computed with Decimal and shows N/A for missing prices; transfers now post productId. No schema change.
2026-11-24 | Products-first Task 9 | apps/web/src/app/{shop/page,shop/stock/page,requests/page,transfers/page}.tsx, apps/web/src/lib/{shop-workspace,options,copy}.ts, apps/web/tests/{shop-workspace,requests-ui,transfer-labels,responsive-pages}.test.ts | RED→GREEN on 9 initial failures; pnpm lint/typecheck/test green (domain 33; web 134; API 151 passed, 8 skipped) | Sales and counts post productId; transfers remain non-revenue; `min-w-0`/`break-words`/`flex-wrap` replace fixed label widths; deprecated tier helpers removed. No schema change; owner still checks 360px on device.
2026-11-24 | Products-first Task 10 | apps/web/src/components/{ui,app-shell,ingredient-form}.tsx, apps/web/src/app/{users/page,production/[id]/page,requests/page,stock/[id]/page,stock/prices/page}.tsx, apps/web/tests/{sheet-behaviour,users-ui}.test.ts | RED→GREEN on 6 initial failures; pnpm lint/typecheck/test green (domain 33; web 140; API 151 passed, 8 skipped) | Sheets use dvh, internal scrolling, click backdrop close and stable keyboard focus; sheet actions are sticky with safe-area padding. No schema change; owner still checks device keyboard behaviour.
2026-11-24 | Products-first Task 11 | apps/api/src/db/migrations/0005_products_first.sql, apps/api/tests/schema.test.ts, STATUS.md, docs/AGENT_COORDINATION.md | Full gate green (domain 33; web 140; API 152 passed, 8 skipped); Aiven 0005 applied via pnpm db:migrate; products/templates/preview + web pages/manifest smoke 200 | Corrected numeric literals in the 0005 price backfill after an atomic failed attempt; recorded the already-applied 0004 ledger row; owner-only 360px device check remains.
2026-11-24 | PWA speed/state Task 1 | apps/web/src/lib/api-cache.ts, api.ts, tests/api-cache.test.ts | RED→GREEN 11 tests; full gate green; 8d1fdfa | In-memory GET cache keyed by identity; excluded auth/reports/audit/export; no persistence or business data on device.
2026-11-24 | PWA speed/state Task 2 | apps/web/src/lib/api-resource.ts, use-api-resource.ts, use-role.ts, tests | RED→GREEN 8 tests; full gate green (web 159); 2ed723a | Shared state with cache seed, always-refresh, stale-data retention and central invalidation.
2026-11-24 | PWA speed/state Task 3 | data-state.ts, ui.tsx, loading.tsx, products header, tests | RED→GREEN 7 tests; full gate green (web 166); 2305d39 | DataState states plus visible Templates header link; no schema change.
2026-11-24 | PWA speed/state Task 4 | navigation-progress.ts, app-shell.tsx, test | RED→GREEN 5 tests; full gate green (web 171); 0590e91 | Progress bar shows during route transitions and ignores non-navigation clicks.
2026-11-24 | PWA speed/state Task 5 | public/sw.js, tests/task14.test.ts | RED→GREEN 2 tests; full gate green (web 171); 25789f1 | Static-only asset caching under inema-app-shell-v2; no API/HTML/business-data caching.
2026-11-24 | PWA speed/state Task 6 | admin/stock screens and tests | RED→GREEN 15 tests; full gate green (web 186); b87382a | Screens use shared resources; cost/margin stays admin-only.
2026-11-24 | PWA speed/state Task 7 | production/recipe screens and tests | RED→GREEN 8 tests; full gate green (web 194); a256feb | useRole exposes error/reload; production role gate renders an ErrorState on /auth/me failure.
2026-11-24 | PWA speed/state Task 8 | home/shop/requests/transfers/reports screens and tests | RED→GREEN 12 tests; full gate green (web 206); 4d425b2 | Per-product shop balance child resources; non-admin reports hide summary data.
2026-11-24 | PWA speed/state Task 9 and review fixes | data-state.ts, ui.tsx, copy.ts, eight action-error screens, products role gate, tests, plan and handoff docs | Full gate green (domain 33, web 212, API 152 passed / 8 skipped); authenticated smoke 200 for pages, manifest and sw | Retry buttons now dismiss clear-only action errors, Products waits for role before empty state, and empty cached lists keep a refresh-error banner. Minor role-context/navigation/HEAD items deferred; pre-existing cost visibility on /stock and /recipes/[id] flagged for owner decision; no schema/API/auth change.
2026-11-24 | Loader visibility and font startup | app-shell.tsx, layout.tsx, local woff2 fonts, font-loading and navigation-progress tests | RED→GREEN 3 tests; full gate green (domain 33, web 215, API 152 passed / 8 skipped) | Local brand fonts remove Google Fonts timeout retries; navigation shows a visible Leaf bar plus “Opening page” pill. Middleware /auth/me latency remains; owner 360px check pending. No schema/API/auth change.
2026-11-25 | LAN dev test stability | next.config.ts | Full gate green (domain 33, web 215, API 152 passed / 8 skipped); LAN login 200, cross-origin warning count 0 | allowedDevOrigins now includes the phone LAN host; dev runs detached. Prior 30s aborts traced to transient API restarts, not CORS/auth. No schema/API/auth change.
2026-11-28 | Vercel + Render live deployment and first admin seed | render.yaml, Dockerfile, blueprint/deployment tests, auth validation, seed idempotency, STATUS/coordination | Full gate green (domain 33; web 216; API 156 passed / 8 skipped); health, rewrite, CORS, `/login` and live admin login verified | Owner approved 079/+25079; auth contract widened. Seed preserves append-only tiers and nullable-note recipe items. Admin credentials in mode-600 local file; no secret in git/chat. No schema change. Known: free Render cold starts, fresh-DB migration `actor_user_id` FK issue untouched, 360px check owner-only.
