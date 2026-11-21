# GAP_CLOSURE_GUIDE.md — INEMA BAKERY v1 completion

> This file is the working source of truth until every task below is done.
> It exists because `STATUS.md` marks every task `[x]`, but a fresh audit found
> that the implementation does not satisfy `docs/BUILD_GUIDE.md` section 15
> (Definition of done). Do not trust the existing `[x]` marks.

---

## 0. Read order and authority

1. `docs/BUILD_GUIDE.md` — the original product/technical spec. Still authoritative.
2. `docs/GAP_CLOSURE_GUIDE.md` — this file. Authoritative for *what remains*.
3. `AGENTS.md` — non-negotiable engineering rules.
4. `STATUS.md` — historical handoff log only. Keep appending to it, but tick
   tasks in **this** file, not there.

If this file and `STATUS.md` disagree, this file wins. Do not untick or rewrite
`STATUS.md`; leave its history intact.

---

## 1. Verified current state (audit snapshot)

The following was verified in code and against the configured Aiven database on
2026-11-22. Re-check before starting; update this section if the state changes.

- `pnpm check` passes.
- Schema and migrations are applied, including the append-only
  `stock_movements` trigger.
- Auth works: PIN login, signed httpOnly cookie, rate limiting, `/auth/me`.
- Domain math functions exist: `units.ts`, `costing.ts`.
- UI shell, tokens, fonts, icon map and a few screens exist.
- **Seed gap:** DB has 15 ingredients and 6 products only. It has **0**
  `product_tiers`, **0** `recipes`, **0** `recipe_items`, **0** `recipe_yields`.
- **Test gap:** only health/auth/validation use supertest. Business routes have
  no HTTP tests; several tests are `expect(true).toBe(true)` smoke tests.
- **Route gap:** many endpoint paths differ from BUILD_GUIDE section 9b.
- **UI gap:** Home is a static stub; `/settings`, `/sales/[date]` and
  `/production/[id]` do not exist; stock/recipe detail pages are stubs;
  "Log batch" and "Import CSV" buttons have no handlers.
- **Ops gap:** the API Dockerfile copies a non-existent `packages/domain/dist`
  and runs a non-existent `apps/api/dist/index.js`.

---

## 2. Non-negotiables (carry over from AGENTS.md)

- All quantities stored in base units: `g`, `ml`, `pc`.
- Money and quantities use `decimal.js`; Postgres uses `NUMERIC`. No JS float
  math on money or business quantities.
- Every stock change goes through `stock_movements` inside one DB transaction.
  Ledger rows are never updated or deleted.
- Prices are nullable. Missing price shows "price missing", never `0`.
- Express API owns all DB access and business rules. Routes are thin:
  Zod validate → service → JSON. No SQL or business logic in routes.
- Web never touches the DB, has no server actions, and contains no business
  math. It talks to the API through `lib/api.ts`.
- TypeScript strict. No `any`, no unused code.
- API base path `/api/v1`; decimals are JSON strings; errors are
  `{ error: { code, message, details? } }`.
- UI follows BUILD_GUIDE section 11 exactly, including `copy.ts`, lucide icons
  via `components/icons.ts`, 360px-first design, and token-only styling.

---

## 3. How to work each task

For every `Gxx` task:

1. Read the relevant BUILD_GUIDE section and the gap note in this file.
2. Write the failing test first where the task says TDD.
3. Implement the smallest change that makes the test pass.
4. Run `pnpm lint && pnpm typecheck && pnpm test` (or `pnpm check`).
5. Run the task-specific verification command listed below.
6. Commit with `feat|fix|test|chore(scope): message`.
7. Tick the task in this file and append **one** handoff line to the Handoff
   log at the bottom: `date | tool | task | what changed, anything unfinished, decision made`.
8. Stop and report if blocked. Do not invent requirements. Any schema change
   must be called out in the handoff line.

Do not batch unrelated tasks into one commit. Do not mark a task done if its
verification command fails.

---

## Phase A — Seed data and golden fixtures

### G01 — Complete the seed data
**Guide:** section 10.  
**Gap:** only ingredients and product names are seeded.

Implement in `apps/api/src/db/seedData.ts` and `apps/api/src/db/seed.ts`:

- All 12 product tiers with exact labels and prices.
- All 6 recipes with product, name, overhead label and flat overhead cost.
- All 40 recipe items with base quantities and the two Ifarini override lines
  (`1.32`, with the note left empty per guide section 16).
- All 8 recipe-yield rows.
- Idempotent upsert by natural key. Re-running seed must not duplicate rows.

**Verify:**

```sh
pnpm db:migrate
pnpm db:seed
psql "$DATABASE_URL" -tAc "select 'product_tiers',count(*) from product_tiers union all select 'recipes',count(*) from recipes union all select 'recipe_items',count(*) from recipe_items union all select 'recipe_yields',count(*) from recipe_yields;"
```

Expected: `product_tiers=12`, `recipes=6`, `recipe_items=40`, `recipe_yields=8`.

### G02 — Real golden tests from seeded data
**Guide:** sections 8 and 10.  
**Gap:** golden numbers are hardcoded constants, not derived from fixtures.

- Build pure fixtures from the section 10 data.
- Compute each recipe total with `batchCost()` and `effectiveUnitCost()`.
- Assert individual totals: 9,312.35 / 4,432.50 / 11,103.75 / 24,007.00 /
  6,637.50 / 10,841.85.
- Assert their sum is 66,334.95.
- Compute revenue from tier prices and yields: 127,500.
- Assert gross profit 61,165.05 and margin 47.97%.
- Add a case with one null-price ingredient: `complete=false` and the ingredient
  in `missingIngredientIds`.
- Add the Umundazi revenue-weighted allocation test (40 Big at 500, 85 Small
  at 200).

**Verify:** `pnpm --filter @inema/domain test && pnpm --filter @inema/api test`.
Remove the old constant-only "golden" assertions once real fixtures exist.

---

## Phase B — API paths, layering and service correctness

### G03 — Align REST paths with section 9b
**Guide:** section 9b.  
**Gap:** endpoints exist under the wrong prefixes or are missing.

Add the exact paths below. Keep the old paths as aliases only if an existing UI
screen still calls them; remove aliases once the UI is updated.

- `GET /prices/export.csv`, `POST /prices/import?preview=true|false`,
  `POST /prices/bulk`
- `GET /products` — include tiers and prices
- `GET /dashboard/today` — include last 7 days
- `GET /settings`, `PATCH /settings`
- `GET /export/all.csv` — full backup, not sales-only
- `GET /production?from=&to=`, `GET /production/:id`
- `GET /sales?date=` (keep `PUT /sales/day/:date`)
- `PATCH /ingredients/:id` — rename and low-stock level
- `POST /auth/logout` and `GET /health` need their tests (see G08)

**Verify:** `curl -b cookies` each path with a valid session and with no session;
assert 200 and 401. Use `?from=2026-11-01&to=2026-11-30` for report paths.

### G04 — Enforce layering, errors and validation
**Guide:** sections 3, 9b.  
**Gap:** SQL in routes, missing error codes, coerced query not persisted,
`startingStock` bypasses the ledger.

- Move every query out of `routes/reports.ts` into `services/reports.ts`.
- Map domain errors to `NOT_FOUND` (404) and `CONFLICT` (409) in the central
  error handler. Duplicate ingredient/recipe names and duplicate recipe items
  must be 409.
- Make `validate()` assign parsed `request.query` back to the request so
  defaults like `scale=1` work.
- Route `startingStock` through a transaction and a `restock` movement.
- Validate dates with `z.string().date()` on batch/sale routes.
- Add `?limit=&cursor=` where lists can grow.
- Use Kigali time for "today", not `toISOString()`.

**Verify:** supertest asserts 404 for unknown ids, 409 for duplicates, and that
creating an ingredient with `startingStock` writes exactly one `restock`
movement.

### G05 — Recipe input units and cost preview
**Guide:** sections 5, 9, 9b.  
**Gap:** recipe items only accept `qtyBase`; `toBase()` is unused in services.

- Accept `g | kg | ml | l | pc` per item and convert to base with `toBase()`.
  Reject unit-family mismatches (g vs ml).
- `GET /recipes/:id/cost?scale=1` must return line costs, ingredient total,
  overhead, total cost, per-unit cost, per-tier costs, `complete`,
  `missingIngredientIds`.
- Overhead stays flat when `scale` is not 1.

**Verify:** supertest posts a recipe with `kg`, `l` and `pc` items and asserts
the stored `qtyBase` values; posts `1 kg` into an `ml` ingredient and asserts
400.

---

## Phase C — Transactions, reports and real tests

### G06 — Production transaction safety
**Guide:** section 9.  
**Gap:** no `FOR UPDATE`, no ordering, no concurrency tests.

- Lock involved ingredients with `SELECT ... FOR UPDATE ORDER BY id`.
- Reject `scale <= 0` with 400.
- Keep the all-or-nothing shortfall behavior and the 409 shortfall shape
  `{ ingredientId, name, need, have }`.
- Write `production_use` movements with the effective line cost, including
  recipe overrides.

**Verify:** real-DB test: two concurrent batches that together exceed stock —
one succeeds, one returns 409 and writes no rows. Add a rollback assertion:
after a failed batch, `production_batches` and `stock_movements` counts are
unchanged.

### G07 — Reports correctness
**Guide:** section 9.  
**Gap:** unsold value uses price; incomplete warning ignores `costComplete`;
no cost trend; sold-only tiers omitted.

- Unsold value = unsold units × tier unit **cost**.
- Incomplete warning uses `production_batches.costComplete = false`.
- Include tiers that have sales but no production in range.
- Add ingredient cost trend from `stock_movements`.
- Support day/week/month presets and Kigali timezone.

**Verify:** seed a batch with one missing price and assert the warning appears;
assert unsold value equals cost × units, not price × units.

### G08 — Real supertest suite and test DB
**Guide:** section 9b, section 15.  
**Gap:** business routes have no supertest coverage; no DB reset.

- Configure `TEST_DATABASE_URL` (separate database or schema; do not point at
  production data).
- Add test setup that truncates all tables between tests, except the migration
  bookkeeping table.
- For **every** route in the section 9b table, add tests for:
  1. happy path,
  2. validation error (400),
  3. unauthenticated access (401).
- Add transaction tests for `restock` and `logBatch` (rollback + concurrency).
- Delete the three `expect(true).toBe(true)` smoke tests or replace them with
  real assertions.

**Verify:** `pnpm --filter @inema/api test` shows at least one test file per
route group and no smoke-only files.

---

## Phase D — UI screens and interaction

### G09 — Home dashboard, titles and centralized copy
**Guide:** sections 11.1, 11.2, 11.7, 11.8, 15.  
**Gap:** Home is static; no page titles; copy hardcoded.

- Build Home: Leaf profit block with Wheat 44px number, revenue/cost,
  "Log sales" and "Log a batch" buttons, low-stock and price-missing lists with
  links, empty state, last-7-days chart, loading/error states.
- Add `metadata` titles in the form `Sales | INEMA BAKERY` for every route.
- Move all UI strings into `lib/copy.ts`.
- Use `Money`, `Qty`, `formatKigaliDate` and domain helpers instead of raw
  `Number()` math in components.

**Verify:** view at 360px and 1024px; assert no horizontal scroll and that
tabular numerals appear on money/quantity values.

### G10 — Missing routes and stubs
**Guide:** section 11.4, 11.7.  
**Gap:** missing `/settings`, `/sales/[date]`, `/production/[id]`; stubs for
stock/recipe detail.

- `/settings`: default low-stock threshold, download all data CSV, app version,
  log out.
- `/sales/[date]`: existing behavior driven by the route date.
- `/production/[id]`: cost breakdown, outputs, movements created.
- `/stock/[id]`: stock, unit cost, purchase info, stock value, movement history.
- `/recipes/[id]`: full recipe with items, yields, cost preview and edit link.
- Production history must fetch real batches; remove the always-empty state.

**Verify:** click every navigation item and every linked button; no 404s and no
placeholder prose.

### G11 — Make primary actions work
**Guide:** section 11.7.  
**Gap:** "Log batch" and "Import CSV" are dead; no save feedback.

- `Log batch`: call `POST /production`, show toast "Batch saved", refresh list.
- `Import CSV`: file input → `POST /prices/import?preview=true` → preview of
  matched/unmatched/changed → `?preview=false` to apply.
- Restock/Adjust/Wastage sheets on stock detail, with live new average cost on
  restock and confirmation sheets that state the effect.
- Sales save: one row per tier per payment method, per-method subtotals,
  success toast with total, state preserved on failure.
- Recipe save with yields, overhead, overrides and duplicate guard.

**Verify:** complete each flow with a real browser/dev server against the API;
confirm DB rows and toast text.

### G12 — Sheet forms, states and accessibility
**Guide:** sections 11.3, 11.6, 11.8.  
**Gap:** forms are full pages; BottomSheet and Toast unused; no confirmations;
partial loading/empty/error coverage.

- Use BottomSheet on phones and centered Dialog from 768px for all forms.
- Add sticky action bars with 48px targets and safe-area insets.
- Add skeleton/empty/error-with-retry to every list and form.
- Destructive actions confirm in a sheet.
- Add labels, `aria-describedby`, visible focus (2px wheat + ink outline),
  Escape/focus handling in sheets, ARIA semantics on segmented controls and
  chips. Replace `×` glyphs with lucide icons.

**Verify:** keyboard-only pass at 360px; all controls reachable and labelled.

### G13 — PWA installability
**Guide:** sections 11.1, 11.8.  
**Gap:** one SVG icon, no service worker, no icon metadata.

- Add 192px and 512px maskable PNG icons in `public/brand/`.
- Add favicon/icon metadata in `layout.tsx`.
- Add a basic service worker that caches the app shell only; data stays
  online-first. Register it in the client.
- Keep manifest `name=INEMA BAKERY`, `short_name=INEMA`, theme/background tokens,
  `display=standalone`.

**Verify:** Chrome install prompt appears; `manifest.webmanifest` and all icon
URLs return 200.

### G14 — Reports and charts
**Guide:** section 11.7.  
**Gap:** period toggle is decorative; no tier cards, chart, unsold, low stock,
usage or incomplete banner.

- Make Day/Week/Month and DateNav change the request range.
- Render 2x2 stat tiles, per-tier cards with margin, lazy-loaded recharts
  revenue-vs-cost chart, unsold stock/value, low stock, top ingredient usage by
  cost, and incomplete-cost banner linking to Prices.

**Verify:** switch periods and assert network requests and values change.

---

## Phase E — Deployment and final audit

### G15 — Deployment and hygiene fixes
**Guide:** sections 9b, 13.  
**Gap:** broken Dockerfile, no DB pool close, request id not in logs, no CSV
limit, missing migration snapshot.

- Fix `packages/domain` build so `dist` exists (remove `noEmit` for the build
  config or emit to a dedicated config).
- Fix API `tsconfig` output path so `apps/api/dist/index.js` exists, or update
  the Dockerfile CMD to the real emitted path.
- Run migrations on deploy.
- Close all DB pools on SIGTERM.
- Inject request id into every pino log line.
- Add a 1 MB CSV upload path with its own limit.
- Generate the missing `0001_snapshot.json` for the settings migration.
- Add a tested restore command sequence to `docs/RESTORE.md`.

**Verify:** `docker build -f apps/api/Dockerfile .` succeeds and the container
serves `/health`; `pnpm db:generate` reports no drift.

### G16 — Final section 15 audit
Do not stop until every line below is true:

- [ ] `pnpm check` is green.
- [ ] Domain and services have real tests, including fixture-derived golden totals.
- [ ] Every section 9b route has supertest coverage (happy, 400, 401).
- [ ] An ingredient with no price flows through recipes as "price missing".
- [ ] A short batch writes nothing and lists each shortfall.
- [ ] Daily sales can be entered on a phone in under a minute.
- [ ] Every section 11.7 screen exists and works at 360px with bottom nav,
      no horizontal scroll, 48px targets, lucide icons and all three states.
- [ ] INEMA BAKERY appears in page titles, header/sidebar, login and manifest;
      the app is installable.
- [ ] Reports show profit on units sold, margin per tier, unsold value, low stock.
- [ ] Deployed behind the PIN, backups running, README explains price import.
- [ ] Every `Gxx` task above is ticked and has a handoff line.

---

## 4. Handoff log

Append one line per completed `Gxx` task: `date | tool | task | notes`.

2026-11-22 | OpenCode | audit | Created this guide after auditing code and the live Aiven DB; STATUS.md `[x]` marks do not reflect section 15 completion. First task is G01.
