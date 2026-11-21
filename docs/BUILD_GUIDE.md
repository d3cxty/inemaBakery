# BUILD_GUIDE.md — INEMA BAKERY (stock, recipes, production, sales, profit)

> Put this file at `docs/BUILD_GUIDE.md` in an empty repo `inema-bakery`.
> It is the single source of truth. Any AI agent (GitHub Copilot or OpenCode) reads this, then `AGENTS.md`, then `STATUS.md`, and continues from the first unchecked task.

---

## 0. How to start (human steps, ~15 min)

1. GitHub Student Pack: apply at `education.github.com/pack`, then enable **Copilot Student** in GitHub Copilot settings.
2. Create the empty repo `inema-bakery`, clone it, create `docs/`, and drop this file in as `docs/BUILD_GUIDE.md`.
3. Open the repo in VS Code with Copilot Chat in **Agent mode**. Paste **Prompt A** (section 14).
4. Copilot bootstraps everything (creates `AGENTS.md`, `.github/copilot-instructions.md`, `STATUS.md`, scaffolds the app) and works through `STATUS.md` task by task.
5. When Copilot credits run out or it starts failing tasks, open the same repo in OpenCode and paste **Prompt B** (section 14). It resumes from `STATUS.md`.
6. Later you give prices to clean and the system recalculates. No schema change is needed for that.

Handoff rule: **there is no "Copilot part" or "OpenCode part" in the files.** Whoever is active takes the next unchecked task in `STATUS.md`, finishes it, commits, ticks it, and writes a one-line handoff note.

---

## 1. Product summary

INEMA BAKERY is a mobile-first web app for a small bakery in Rwanda (currency RWF) that:

- Stores ingredients with a **purchase unit** (packet / litre / sack / kg / piece / tray) and **converts to the smallest base unit** (g / ml / pc) on entry.
- Stores recipes (ingredient quantities per batch, expected yield per price tier).
- Logs production batches: deducts stock atomically and records exact cost.
- Logs daily sales by product tier and payment method.
- Reports profit, margin, unsold stock, low stock.
- Allows prices to be missing at first and cleaned later (nullable prices, "price missing" flags instead of wrong numbers).

Products: Sandwich, Chapati, Pain Coupé, Umundazi, Isambusa, Cake.

---

## 2. Stack (do not substitute without asking)

**Architecture: separate Express REST API + Next.js web client, in one pnpm monorepo.** Next.js is the UI only. It does NOT use server actions or route handlers for business logic and never touches the database.

- Monorepo: pnpm workspaces. Packages: `apps/api` (Express), `apps/web` (Next.js), `packages/domain` (shared, pure).
- **Backend (`apps/api`): Node.js + Express + TypeScript (strict).** Middleware: `helmet`, `cors` (only `WEB_ORIGIN`), `cookie-parser`, `express-rate-limit`, `pino-http` (request logging with request id), central error handler. Dev runner: `tsx watch`. Build: `tsup` or `tsc`.
- Database: PostgreSQL + Drizzle ORM + drizzle-kit migrations (inside `apps/api`).
- Validation: Zod. Schemas live in `packages/domain` and are shared by API (request validation) and web (form validation and response types).
- Money/quantities: `decimal.js` for ALL math. API sends and receives decimals as **strings** in JSON.
- Shared domain (`packages/domain`): `units.ts`, `costing.ts`, Zod schemas, shared types. Pure, no I/O, fully tested.
- Frontend (`apps/web`): Next.js (App Router) + TypeScript, Tailwind + shadcn/ui (Drawer/Sheet for forms), mobile-first (primary device is a phone). **TanStack Query** for data fetching, caching, optimistic updates and retry. Icons: `lucide-react` ONLY (section 11.5). Fonts via `next/font/google`. Charts: `recharts`, lazy-loaded.
- Tests: Vitest everywhere; `supertest` for API route tests against a real test Postgres (Docker). 
- Local dev: `docker-compose.yml` with Postgres (dev DB + test DB).
- Auth: single shared PIN (`APP_PIN` env). API verifies it (constant-time compare) and sets an `httpOnly`, `Secure` (prod), `SameSite=Lax`, signed session cookie. Next.js proxies `/api/*` to the Express API with a rewrite so the browser sees one origin (no CORS or cookie headaches). No user accounts in v1.
- Why Express instead of Next.js server actions: the owner knows Express, the API stays reusable for a future mobile app or POS integration, and business logic stays out of the UI layer.


---

## 3. Repo layout

```
inema-bakery/
  AGENTS.md                         # rules for any agent (generated from section 4)
  STATUS.md                         # task checklist + handoff log (generated from section 12)
  .github/copilot-instructions.md   # copy of AGENTS.md content
  docs/BUILD_GUIDE.md               # this file
  docker-compose.yml                # postgres (dev + test)
  pnpm-workspace.yaml  package.json # root scripts: dev, check, lint, typecheck, test, db:*
  packages/
    domain/                         # PURE, shared by api + web
      src/ units.ts costing.ts schemas.ts (zod) types.ts index.ts
      tests/
  apps/
    api/                            # Express REST API
      drizzle.config.ts  .env.example
      src/
        index.ts app.ts config.ts   # server bootstrap, express app factory, env parsing (zod)
        db/ schema.ts client.ts seed.ts migrations/
        middleware/ auth.ts validate.ts error.ts rateLimit.ts requestId.ts
        routes/ auth.ts ingredients.ts prices.ts stock.ts products.ts recipes.ts
                production.ts sales.ts reports.ts settings.ts health.ts index.ts
        services/ ingredients.ts recipes.ts stock.ts production.ts sales.ts reports.ts
      tests/                        # vitest + supertest, real test Postgres
    web/                            # Next.js UI only
      next.config.ts                # rewrites /api/:path* -> API_URL
      public/ brand/ (logo, app icons)  manifest.webmanifest
      src/
        app/ (app)/ ... app/login/
        components/ ui/ (shadcn) app/ (AppShell, BottomNav, Sidebar, PageHeader, ...)
        components/icons.ts         # the ONLY place icons are imported/mapped (section 11.5)
        lib/ api.ts (typed fetch client) format.ts copy.ts
```

**Path map:** anywhere this guide says `src/db`, `src/services`, `src/routes` it means `apps/api/src/...`; `src/domain` means `packages/domain/src`; `src/app`, `src/components`, `src/lib` mean `apps/web/src/...`.

**Layering rules**
1. Routes are thin: validate with Zod, call a service, return JSON. No SQL and no business rules in routes.
2. Services (`apps/api/src/services`) own all DB access, transactions and business rules.
3. `packages/domain` is pure (no DB, no HTTP, no React).
4. `apps/web` never imports from `apps/api` and never touches the database. It talks to the API only through `lib/api.ts`. It MAY import pure functions and schemas from `packages/domain` for live previews (conversion line, recipe cost preview) and form validation; the API recomputes everything on save and is the source of truth.


---

## 4. AGENTS.md content (create exactly this file, then copy to `.github/copilot-instructions.md`)

```md
# Agent rules — inema-bakery
Read order: docs/BUILD_GUIDE.md -> AGENTS.md -> STATUS.md. Work the first unchecked task in STATUS.md.

## Non-negotiables
- All quantities stored in BASE units: g, ml, pc. Never store kg/L/sack quantities.
- Money and quantities: decimal.js in code, NUMERIC in Postgres. Never JS float math on money.
- Every stock change goes through the stock_movements ledger inside a DB transaction. Ledger rows are never updated or deleted.
- Prices are nullable. Missing price => show "price missing", never 0.
- Architecture: Express API (apps/api) + Next.js UI (apps/web) + shared pure package (packages/domain). The web app never touches the DB and has no server actions/route handlers for business logic.
- Express routes are thin: validate with Zod (schemas in packages/domain) -> call a service -> return JSON. All DB access and business rules live in apps/api/src/services. Pure logic lives in packages/domain with tests written FIRST (TDD). No business math in components.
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
```

---

## 5. Ingredient unit model (core requirement)

When adding an ingredient the user picks a **purchase unit type** and, where needed, a **size**. The system converts to a **base unit** immediately. Only base quantities are stored and used.

| Purchase type | Extra input required | Base unit | `baseQtyPerPurchaseUnit` |
|---|---|---|---|
| `kg` | none | `g` | 1000 |
| `g` | none | `g` | 1 |
| `sack` | weight in kg (e.g. 50) | `g` | size x 1000 |
| `packet` | pack size + its base unit (`g`, `ml` or `pc`) | chosen | size |
| `litre` | none | `ml` | 1000 |
| `ml` | none | `ml` | 1 |
| `piece` | none | `pc` | 1 |
| `tray` | pieces per tray (e.g. 30 eggs) | `pc` | size |

Derived:

- `unit_cost_rwf = purchase_price_rwf / baseQtyPerPurchaseUnit` (null if price is null).
- Recipe lines may be typed in `g | kg | ml | l | pc` and are converted to base units before saving (same unit family only; mixing g and ml is an error).
- Fractional piece-type items are allowed (Tocco and Beef Masala are used as 0.1 of a packet, so they are `packet` items with base unit `pc`, size 1, quantity 0.1 per batch).

---

## 6. Database schema (Drizzle, `apps/api/src/db/schema.ts`)

```ts
import {
  pgTable, pgEnum, serial, varchar, numeric, integer, boolean,
  timestamp, date, unique, index, check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const baseUnit = pgEnum("base_unit", ["g", "ml", "pc"]);
export const purchaseUnitType = pgEnum("purchase_unit_type",
  ["kg", "g", "sack", "packet", "litre", "ml", "piece", "tray"]);
export const movementType = pgEnum("movement_type",
  ["restock", "production_use", "wastage", "adjustment"]);
export const paymentMethod = pgEnum("payment_method", ["cash", "momo", "credit"]);

export const ingredients = pgTable("ingredients", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  baseUnit: baseUnit("base_unit").notNull(),
  purchaseUnitType: purchaseUnitType("purchase_unit_type").notNull(),
  baseQtyPerPurchaseUnit: numeric("base_qty_per_purchase_unit", { precision: 14, scale: 4 }).notNull(),
  purchasePriceRwf: numeric("purchase_price_rwf", { precision: 14, scale: 2 }),          // nullable
  unitCostRwf: numeric("unit_cost_rwf", { precision: 14, scale: 6 }),                    // nullable, per base unit
  currentStock: numeric("current_stock", { precision: 14, scale: 4 }).notNull().default("0"),
  lowStockThreshold: numeric("low_stock_threshold", { precision: 14, scale: 4 }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check("stock_non_negative", sql`${t.currentStock} >= 0`)]);

export const products = pgTable("products", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  active: boolean("active").notNull().default(true),
});

export const productTiers = pgTable("product_tiers", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 60 }).notNull(),
  priceRwf: numeric("price_rwf", { precision: 12, scale: 2 }).notNull(),
}, (t) => [unique().on(t.productId, t.label)]);

export const recipes = pgTable("recipes", {
  id: serial("id").primaryKey(),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 120 }).notNull(),
  overheadLabel: varchar("overhead_label", { length: 30 }),            // "Umuriro" | "Gas"
  overheadCostRwf: numeric("overhead_cost_rwf", { precision: 12, scale: 2 }).notNull().default("0"),
});

export const recipeYields = pgTable("recipe_yields", {
  id: serial("id").primaryKey(),
  recipeId: integer("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  tierId: integer("tier_id").notNull().references(() => productTiers.id, { onDelete: "restrict" }),
  units: integer("units").notNull(),
}, (t) => [unique().on(t.recipeId, t.tierId)]);

export const recipeItems = pgTable("recipe_items", {
  id: serial("id").primaryKey(),
  recipeId: integer("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  ingredientId: integer("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "restrict" }),
  qtyBase: numeric("qty_base", { precision: 14, scale: 4 }).notNull(),
  overrideUnitCostRwf: numeric("override_unit_cost_rwf", { precision: 14, scale: 6 }),
  note: varchar("note", { length: 200 }),   // e.g. why Ifarini override is 1.32 (bread flour)
}, (t) => [unique().on(t.recipeId, t.ingredientId)]);

export const productionBatches = pgTable("production_batches", {
  id: serial("id").primaryKey(),
  batchDate: date("batch_date").notNull(),
  recipeId: integer("recipe_id").notNull().references(() => recipes.id, { onDelete: "restrict" }),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  ingredientCostRwf: numeric("ingredient_cost_rwf", { precision: 14, scale: 2 }).notNull(),
  overheadCostRwf: numeric("overhead_cost_rwf", { precision: 12, scale: 2 }).notNull().default("0"),
  totalProductionCostRwf: numeric("total_production_cost_rwf", { precision: 14, scale: 2 }).notNull(),
  costComplete: boolean("cost_complete").notNull().default(true),   // false if any ingredient price was missing
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("pb_date_idx").on(t.batchDate)]);

export const productionBatchOutputs = pgTable("production_batch_outputs", {
  id: serial("id").primaryKey(),
  batchId: integer("batch_id").notNull().references(() => productionBatches.id, { onDelete: "cascade" }),
  tierId: integer("tier_id").notNull().references(() => productTiers.id, { onDelete: "restrict" }),
  units: integer("units").notNull(),
}, (t) => [unique().on(t.batchId, t.tierId)]);

export const stockMovements = pgTable("stock_movements", {
  id: serial("id").primaryKey(),
  ingredientId: integer("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "restrict" }),
  movementType: movementType("movement_type").notNull(),
  qtyDelta: numeric("qty_delta", { precision: 14, scale: 4 }).notNull(),     // + in, - out (base units)
  unitCostAtMoveRwf: numeric("unit_cost_at_move_rwf", { precision: 14, scale: 6 }),  // nullable if price missing
  totalCostRwf: numeric("total_cost_rwf", { precision: 14, scale: 2 }),
  referenceType: varchar("reference_type", { length: 30 }),   // production_batch | restock_order | manual
  referenceId: integer("reference_id"),
  note: varchar("note", { length: 200 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("sm_ing_date_idx").on(t.ingredientId, t.createdAt)]);

export const sales = pgTable("sales", {
  id: serial("id").primaryKey(),
  saleDate: date("sale_date").notNull(),
  tierId: integer("tier_id").notNull().references(() => productTiers.id, { onDelete: "restrict" }),
  unitsSold: integer("units_sold").notNull(),
  unitPriceRwf: numeric("unit_price_rwf", { precision: 12, scale: 2 }).notNull(),
  totalRevenueRwf: numeric("total_revenue_rwf", { precision: 14, scale: 2 }).notNull(),
  paymentMethod: paymentMethod("payment_method").notNull().default("cash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("sales_date_idx").on(t.saleDate),
  check("units_non_negative", sql`${t.unitsSold} >= 0`),
  check("revenue_matches", sql`${t.totalRevenueRwf} = ${t.unitsSold} * ${t.unitPriceRwf}`),
]);
```

Also add a SQL migration (or trigger) that makes `stock_movements` append-only (reject UPDATE/DELETE).

---

## 7. Domain: `packages/domain/src/units.ts` (write tests FIRST)

API to implement:

```ts
import Decimal from "decimal.js";

export type BaseUnit = "g" | "ml" | "pc";
export type PurchaseUnitType = "kg" | "g" | "sack" | "packet" | "litre" | "ml" | "piece" | "tray";
export type InputUnit = "g" | "kg" | "ml" | "l" | "pc";

/** size: sack => kg weight; packet => pack size in packetBase; tray => pieces per tray */
export function resolvePurchaseUnit(
  type: PurchaseUnitType,
  opts?: { size?: Decimal.Value; packetBase?: BaseUnit },
): { baseUnit: BaseUnit; baseQtyPerPurchaseUnit: Decimal };
// throws on missing/<=0 size where required, or missing packetBase for packet

export function unitCost(price: Decimal.Value | null, baseQtyPerPurchaseUnit: Decimal.Value): Decimal | null;
// null price -> null. baseQty <= 0 -> throw.

export function toBase(qty: Decimal.Value, from: InputUnit, ingredientBase: BaseUnit): Decimal;
// g/kg only for g; ml/l only for ml; pc only for pc; otherwise throw "unit family mismatch"

export function fromBaseForDisplay(qtyBase: Decimal.Value, base: BaseUnit): { value: Decimal; unit: string };
// >= 1000 g -> kg, >= 1000 ml -> l, else base. Used for UI only.
```

Required tests (all must exist before implementation):

- `sack` size 50 => `g`, 50,000
- `kg` => `g`, 1000; `litre` => `ml`, 1000
- `packet` 500 `g` => 500; packet without size => throws; packet without packetBase => throws
- `tray` 30 => `pc`, 30
- `unitCost(2000, 1000)` = 2; `unitCost(350, 500)` = 0.7; `unitCost(3425, 500)` = 6.85; `unitCost(270, 90)` = 3
- `unitCost(null, 1000)` = null; `unitCost(100, 0)` throws
- `toBase(4, "kg", "g")` = 4000; `toBase(2, "l", "ml")` = 2000; `toBase(1, "kg", "ml")` throws
- no float drift: `toBase("0.1", "pc", "pc")` is exactly 0.1

## 8. Domain: `packages/domain/src/costing.ts` (tests FIRST)

```ts
effectiveUnitCost(override | null, ingredientUnitCost | null): Decimal | null
// COALESCE(override, ingredient cost)

lineCost(qtyBase, effectiveUnitCost | null): Decimal | null

batchCost(items[], overheadRwf): {
  ingredientCost: Decimal;     // sum of known line costs
  totalCost: Decimal;          // ingredientCost + overhead
  complete: boolean;           // false if ANY line had null cost
  missingIngredientIds: number[];
}

perUnitCost(totalCost, totalUnits): Decimal

// Allocate batch cost to tiers by revenue weight:
tierUnitCosts(totalCost, tiers: {tierId, units, priceRwf}[]): Map<tierId, Decimal>
// share_t = (units_t * price_t) / sum(units * price); tierUnitCost_t = totalCost * share_t / units_t
// Single-tier batch => totalCost / units.

profit(revenue, cost): { grossProfit: Decimal; marginPct: Decimal | null }  // null if revenue = 0

weightedAverageCost(stock, oldCost | null, qtyAdded, purchaseTotal): Decimal
// if stock = 0 or oldCost null => purchaseTotal / qtyAdded
// else (stock*oldCost + purchaseTotal) / (stock + qtyAdded)
```

Tests: expected batch totals in section 10 are the golden tests. Add a test with one null-price ingredient (`complete=false`) and a revenue-weighted allocation test (Umundazi: 40 Big at 500, 85 Small at 200).

---

## 9. Services (DB, transactional) — `apps/api/src/services`

**`ingredients.ts`**
- `createIngredient({name, purchaseUnitType, size?, packetBase?, purchasePriceRwf?})` uses `resolvePurchaseUnit` + `unitCost`.
- `updateIngredientPrice(id, purchasePriceRwf)` recomputes `unitCostRwf`. This is what the "price cleaning" pass uses.
- `bulkUpdatePrices(rows[])` and CSV import/export (columns: name, purchase_unit_type, size, purchase_price_rwf).

**`recipes.ts`**
- CRUD for recipe, items (typed in any `InputUnit`, stored in base), yields per tier, overhead.
- `getRecipeCostPreview(recipeId)` returns line costs, totals, `complete`, per-unit and per-tier cost.

**`stock.ts`**
- `restock({ingredientId, qtyBase | (qty+unit), purchaseTotalRwf | null})` in ONE transaction: insert `restock` movement, update stock, update `unitCostRwf` using `weightedAverageCost` (when price known).
- `adjustStock(ingredientId, newQtyBase, reason)` writes an `adjustment` movement of the difference.
- `logWastage(...)`.

**`production.ts`**
- `logBatch({recipeId, batchDate, outputs: [{tierId, units}], scale?: number})`, ONE transaction:
  1. Load recipe items. `SELECT ... FOR UPDATE` the involved ingredients ordered by id (deadlock-safe).
  2. If any ingredient has insufficient stock => throw `InsufficientStockError` listing each shortfall. Nothing is written.
  3. Insert `production_batches` (+ outputs), computing costs with `batchCost` (`costComplete=false` if any price missing).
  4. For each item insert a `production_use` movement (`qtyDelta` negative, cost at move) and decrement stock.
  5. Return the batch with costs.
- `scale` lets a batch be 0.5x or 2x the recipe (multiply quantities and overhead? overhead is NOT scaled: flat per batch).

**`sales.ts`**
- `recordSale({saleDate, tierId, unitsSold, paymentMethod})`: price comes from the tier at time of sale and is stored on the row. `totalRevenue` = units x price.
- `recordDailySales(date, rows[])` for the fast entry screen. Upsert-friendly: allow editing a day's entries.

**`reports.ts`**
- Daily/weekly/monthly: revenue, production cost, gross profit, margin.
- Profit uses cost of units SOLD, not units produced: `units_sold x tierUnitCost`. Show unsold units and their cost separately.
- Cost per tier and margin per tier, ingredient usage, low stock list, ingredient cost trend (from movements), "incomplete cost" warning when any batch has `costComplete=false`.

---

## 9b. REST API (Express) — `apps/api/src/routes`

Conventions: base path `/api/v1`, JSON only, all routes except `POST /auth/login` and `GET /health` require the session cookie (`requireAuth` middleware). Request bodies, query params and path params are validated with Zod via a `validate()` middleware. Decimals are strings (`"50000.0000"`). Dates are `YYYY-MM-DD`; timestamps ISO 8601. Errors: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }` with codes `VALIDATION_ERROR` (400), `UNAUTHENTICATED` (401), `NOT_FOUND` (404), `CONFLICT` (409), `INSUFFICIENT_STOCK` (409, `details` = list of `{ingredientId, name, need, have}`), `RATE_LIMITED` (429), `INTERNAL` (500, no stack traces in responses). Lists accept `?search=`, `?limit=` and `?cursor=` where relevant.

| Method + path | Purpose | Service |
|---|---|---|
| `GET /health` | liveness + DB ping | |
| `POST /auth/login` `{pin}` | verify PIN, set session cookie (rate-limited 5/min/IP) | auth |
| `POST /auth/logout` | clear cookie | auth |
| `GET /auth/me` | `{authenticated: true}` or 401 | auth |
| `GET /ingredients?search=&filter=low\|missing-price` | list with friendly-unit data, status flags | ingredients |
| `POST /ingredients` | create (purchase type + size + optional price + optional starting stock) | ingredients |
| `GET /ingredients/:id` | detail + recent movements | ingredients |
| `PATCH /ingredients/:id` | rename, low-stock level | ingredients |
| `PATCH /ingredients/:id/price` `{purchasePriceRwf}` | set price, recompute unit cost | ingredients |
| `GET /prices/export.csv` | download all ingredients as CSV | ingredients |
| `POST /prices/import?preview=true\|false` | CSV upload; preview returns matched/unmatched/changed, `false` applies | ingredients |
| `POST /prices/bulk` `{rows:[{ingredientId, purchasePriceRwf}]}` | "Save all" on the Prices screen (one transaction) | ingredients |
| `POST /stock/restock` | add stock + purchase total, weighted-average cost | stock |
| `POST /stock/adjust` | set real quantity + reason | stock |
| `POST /stock/wastage` | remove stock + reason | stock |
| `GET /stock/movements?ingredientId=&from=&to=` | ledger history | stock |
| `GET /products` | products with tiers and prices | recipes |
| `GET /recipes` | list with batch cost, per-unit cost, margin, `costComplete` | recipes |
| `POST /recipes` / `PUT /recipes/:id` / `DELETE /recipes/:id` | CRUD (items typed in any input unit, stored in base units; duplicate ingredient => 409) | recipes |
| `GET /recipes/:id` | full recipe with items, yields, overhead | recipes |
| `GET /recipes/:id/cost?scale=1` | cost breakdown (lines, totals, per unit, per tier, missing prices) | recipes |
| `GET /production/preview?recipeId=&scale=` | requirements list: need / have / shortfall per ingredient | production |
| `POST /production` | `logBatch` transaction; 409 `INSUFFICIENT_STOCK` writes nothing | production |
| `GET /production?from=&to=` / `GET /production/:id` | history / detail | production |
| `GET /sales?date=` | all sale rows for a day, grouped by tier | sales |
| `PUT /sales/day/:date` | replace the day's rows (upsert-style, one transaction) for the sales screen | sales |
| `GET /dashboard/today` | today's revenue, cost, profit, low stock, price-missing counts, last 7 days | reports |
| `GET /reports/summary?from=&to=` | revenue, cost, gross profit, margin | reports |
| `GET /reports/tiers?from=&to=` | per-tier units sold, revenue, cost, margin | reports |
| `GET /reports/unsold?from=&to=` | produced minus sold, with cost value | reports |
| `GET /reports/usage?from=&to=` | ingredient usage and cost | reports |
| `GET /settings` / `PATCH /settings` | default low-stock level (add a small `settings` key/value table) | settings |
| `GET /export/all.csv` | full data backup export | settings |

Server hygiene: `helmet`, CORS limited to `WEB_ORIGIN`, JSON body size limit (100 kb; CSV upload limit 1 MB), request id on every log line, graceful shutdown (close server and DB pool on SIGTERM), env validated with Zod at startup (fail fast), `trust proxy` set correctly behind the host.

Tests: every route has a supertest test covering happy path, validation error and unauthenticated access. `logBatch` and `restock` additionally have transaction tests (rollback, concurrency). Test DB is reset between tests (truncate or transaction rollback).

---

## 10. Seed data and golden expectations

Seed script `apps/api/src/db/seed.ts` must be idempotent (upsert by name).

### Ingredients (purchase type, size, price => resulting unit cost)

| Name | Purchase | Size | Price RWF | Base | Unit cost |
|---|---|---|---|---|---|
| Ifarini | kg | | 1,180 | g | 1.18 |
| Amavuta | kg | | 3,055 | g | 3.055 |
| Umunyu | packet | 500 g | 350 | g | 0.70 |
| Umusemburo | packet | 500 g | 3,425 | g | 6.85 |
| Baking Powder | packet | 90 g | 270 | g | 3.00 |
| Isukari | kg | | 2,000 | g | 2.00 |
| Inyama | kg | | 3,000 | g | 3.00 |
| Chipusi | kg | | 1,400 | g | 1.40 |
| Ibitunguru | kg | | 1,000 | g | 1.00 |
| Prestyl | kg | | 4,400 | g | 4.40 |
| Amagi | piece | | 200 | pc | 200 |
| Impupuro | piece | | 60 | pc | 60 |
| Igitunguru | piece | | 100 | pc | 100 |
| Tocco | packet | 1 pc | 2,000 | pc | 2000 |
| Beef Masala | packet | 1 pc | 2,000 | pc | 2000 |

(These prices are placeholders from the first session. The owner will clean them later via the price import. Everything must keep working when a price is null.)

### Products and tiers

| Product | Tiers (label: price RWF) |
|---|---|
| Sandwich | Standard 1500, Notebook_Ref 1200 |
| Chapati | Standard 200, Notebook_Ref 160 |
| Pain Coupé | Standard 2000, Notebook_Ref 1600 |
| Umundazi | Big 500, Small_Amapuhi 200 |
| Isambusa | Standard 700, Notebook_Ref 500 |
| Cake | Big 500, Small 300 |

### Recipes (quantities in BASE units per batch)

**Sandwich** (yield: Standard 13; Umuriro 800): Ifarini 4000 (override 1.32), Amavuta 270, Umunyu 40, Umusemburo 70, Impupuro 13, Isukari 560. Total **9,312.35**.

**Chapati** (yield: Standard 45; Gas 500): Ifarini 1500, Amavuta 600, Baking Powder 40, Umunyu 30, Igitunguru 1, Umusemburo 10, Isukari 10. Total **4,432.50**.

**Pain Coupé** (yield: Standard 12; Umuriro 800): Ifarini 5000 (override 1.32), Amavuta 350, Umusemburo 70, Umunyu 50, Isukari 700, Impupuro 12. Total **11,103.75**.

**Umundazi** (yield: Big 40, Small_Amapuhi 85; Umuriro 1200): Ifarini 6500, Amavuta 4000, Umunyu 20, Isukari **820** (merged from the two original lines 20 + 800), Baking Powder 130, Chipusi 330, Umusemburo 60. Total **24,007.00**.

**Isambusa** (yield: Standard 20; Gas 500): Amagi 20, Inyama 200, Umunyu 60, Ifarini 500, Ibitunguru 200, Tocco 0.1, Beef Masala 0.1, Amavuta 100. Total **6,637.50**.

**Cake** (yield: Big 30, Small 30; Umuriro 1200): Ifarini 1600, Prestyl 750, Amagi 10, Amavuta 70, Isukari 1000, Baking Powder 80. Total **10,841.85**.

Golden check (a test, not just a comment): the six totals sum to **66,334.95**. With every unit sold at tier price (sandwich 13 x 1500, pain coupe 12 x 2000, umundazi 40 x 500 + 85 x 200, chapati 45 x 200, isambusa 20 x 700, cake 30 x 500 + 30 x 300) revenue is **127,500**, gross profit **61,165.05**, margin **47.97%**.

Note: the Ifarini overrides (1.32 vs 1.18) are stored per recipe line with a `note`. Ask the owner what the reason is (probably bread flour) and fill the note.

---

## 11. INEMA BAKERY — frontend and design spec

### 11.1 Brand and voice

- Name: **INEMA BAKERY** (wordmark as written). PWA `name` = "INEMA BAKERY", `short_name` = "INEMA". Page titles: `Sales | INEMA BAKERY`.
- Logo v1: text wordmark plus the `Wheat` icon on a Leaf-green rounded square (also the favicon and PWA icon, 192 and 512 px, maskable). Files live in `public/brand/` so the owner can swap in a real logo later.
- Voice: plain, short, sentence case, active verbs. Buttons say what happens ("Save batch", "Add stock"); a toast repeats the same verb ("Batch saved"). Errors say what went wrong and how to fix it, never "Oops". Empty states invite the next action.
- Product and ingredient names are the bakery's own (Umundazi, Isambusa, Ifarini, ...) and shown as entered. UI labels are English in v1, all routed through `src/lib/copy.ts` so Kinyarwanda can be added later without touching components.

### 11.2 Design tokens (define once as CSS variables + Tailwind theme)

Direction: a clean, confident working tool for a Kigali bakery. Palette is taken from the Rwandan flag (green, gold, blue) instead of the usual cream-and-terracotta bakery look. Everything is quiet except one thing: the **Today profit block on Home** (Leaf background, Wheat number).

| Token | Hex | Use |
|---|---|---|
| `flour` | `#F6F7F2` | app background |
| `surface` | `#FFFFFF` | cards, sheets, inputs |
| `ink` | `#17211B` | text (green-black) |
| `ink-muted` | `#5B685F` | secondary text, helper text |
| `mist` | `#DDE3DA` | borders, dividers (use borders, not shadows) |
| `leaf` | `#1F5B3A` | primary buttons, active nav, key numbers |
| `leaf-soft` | `#E3EFE7` | selected chips, positive badges |
| `wheat` | `#F2B705` | accent: the Today number, focus highlights, "new" markers |
| `sky` | `#1B8FCB` | info, links, MoMo |
| `berry` | `#B3261E` | errors, low stock, destructive |
| `berry-soft` | `#FBE9E7` | error/low-stock background |

Contrast: `ink` on `flour` and `surface`, white on `leaf`, `ink` on `wheat` must all pass WCAG AA. Do not put white text on `wheat`.

- Type: **Bricolage Grotesque** for headings and big numbers; **Figtree** for body, labels and inputs. Both through `next/font/google` with `display: swap`. Numbers use `font-variant-numeric: tabular-nums` everywhere money or quantities are shown.
- Scale (px): 12 caption, 14 secondary, 16 body and inputs (never below 16 on inputs, to stop iOS zoom), 20 section title, 24 page title, 32 key numbers, 44 Home hero number.
- Radius: 12 for cards and inputs, 16 for sheets, 999 for chips and badges. Nothing else.
- Spacing: 4px grid; page padding 16 on phone, 24 from 768px; card padding 16.
- Elevation: borders in `mist`; the only shadow is on the bottom nav and sticky action bar (a subtle top shadow).
- Motion: none on page load. Only responses to taps: sheet open/close, stepper tick, toast, checkmark on save. Respect `prefers-reduced-motion`.
- Avoid: ALL CAPS labels (except the INEMA BAKERY wordmark), eyebrow labels above headings, numbered markers (unless the content is truly a sequence), identical card grids everywhere, gradient washes.
- Dark mode: out of scope for v1 (tokens are variables so it can be added later).

### 11.3 Mobile-first rules

1. Design and test at **360 x 640** first. Then 390, 768, 1024+.
2. **No horizontal scrolling** anywhere. Tables become card lists on phones; wide data uses stacked label/value rows.
3. Thumb zone: primary actions at the bottom in a **sticky action bar** above the bottom nav (respect `env(safe-area-inset-bottom)`). Page title and secondary actions at the top.
4. Tap targets >= 48 x 48 px, >= 8 px apart. Steppers are 48 px buttons.
5. Forms open in **bottom sheets** (shadcn Drawer) on phones and centered dialogs from 768px. Keep one task per sheet.
6. Inputs: `inputMode="decimal"` for quantities and prices, `inputMode="numeric"` for counts and the PIN. `autoComplete="off"` on data fields. Select-all on focus for number fields so typing replaces the value.
7. Counts (units sold, batches) use +/- steppers; tapping the number lets you type it.
8. Optimistic save with clear feedback: toast and the row updates immediately; on failure the toast explains and offers Retry. Form state survives a dropped connection (do not clear on error).
9. Lists are short-first: search + filter chips on top; no pagination controls on phone, use "Load more".
10. Lazy-load charts and anything heavy. Target Lighthouse mobile >= 90 (performance, accessibility).
11. Layout from 768px: left sidebar replaces the bottom nav; content max-width 1100px; forms become two columns; sticky action bar becomes a normal footer row.

### 11.4 Navigation and routes

Phone (< 768px): **bottom tab bar, 5 items**: Home, Sales, Bake, Stock, More. "More" opens a sheet with Recipes, Reports, Prices, Settings. Tablet and desktop: left sidebar with all items (icon + label), brand wordmark on top.

| Route | Screen | Nav item |
|---|---|---|
| `/login` | PIN login | none |
| `/` | Home (dashboard) | Home |
| `/sales` | Daily sales entry (today by default) | Sales |
| `/sales/[date]` | Same screen for another date (edit past day) | Sales |
| `/production` | Batch history + "Log a batch" button | Bake |
| `/production/new` | Log a batch | Bake |
| `/production/[id]` | Batch detail (cost, outputs, ingredients used) | Bake |
| `/stock` | Ingredients and stock list | Stock |
| `/stock/new` | Add ingredient | Stock |
| `/stock/[id]` | Ingredient detail, restock, adjust, history | Stock |
| `/recipes` | Recipes list by product | More |
| `/recipes/new`, `/recipes/[id]` | Recipe editor | More |
| `/reports` | Reports (Day / Week / Month) | More |
| `/prices` | Price cleaning table, CSV import/export | More |
| `/settings` | Thresholds, export, log out | More |

Active tab: `leaf` icon + label with a `leaf-soft` pill. Inactive: `ink-muted`. Page header shows the page title (and a back arrow on detail pages), never the whole nav again.

### 11.5 Icons (lucide-react only)

Rules:
- One family (`lucide-react`), stroke width 1.75, size 20 inside buttons and rows, 24 in nav, 40 in empty states. Color inherits text color (`currentColor`).
- Every icon is imported through `src/components/icons.ts` (a map of semantic name to lucide component), so screens say `<Icon name="restock" />` and the family can be swapped in one file.
- Nav and primary buttons: icon + text label. Icon-only buttons (stepper, close, overflow) need `aria-label`.
- Never emoji as icons. Never an icon without meaning; do not decorate every card.
- Status is never color alone: low stock = `TriangleAlert` + "Low", price missing = `Tag` + "Price missing", OK = `Check`.
- Verify exact icon names against the installed `lucide-react` version (some were renamed); pick the closest if a name is missing and note it in STATUS.md.

| Semantic name | lucide icon | Used for |
|---|---|---|
| `home` | `LayoutDashboard` | Home tab |
| `sales` | `ShoppingBasket` | Sales tab |
| `bake` | `Flame` | Bake (production) tab, log batch |
| `stock` | `Boxes` | Stock tab |
| `more` | `Ellipsis` | More tab |
| `recipes` | `BookOpen` | Recipes |
| `reports` | `ChartNoAxesColumn` | Reports |
| `prices` | `Tag` | Prices, "price missing" badge |
| `settings` | `Settings` | Settings |
| `ingredient` | `Wheat` | Ingredient rows, brand mark |
| `product` | `CookingPot` | Product / recipe cards |
| `add` | `Plus` | Add buttons |
| `remove` / `minus` | `Minus` | Stepper decrement |
| `edit` | `Pencil` | Edit |
| `delete` | `Trash2` | Delete, wastage |
| `restock` | `PackagePlus` | Restock |
| `adjust` | `Scale` | Adjust stock |
| `low` / `warning` | `TriangleAlert` | Low stock, shortfall, incomplete cost |
| `ok` | `Check` | Enough stock, saved |
| `cash` | `Banknote` | Cash |
| `momo` | `Smartphone` | Mobile money |
| `credit` | `HandCoins` | Credit |
| `search` | `Search` | Search fields |
| `filter` | `ListFilter` | Filter chips |
| `import` | `Upload` | CSV import |
| `export` | `Download` | CSV export |
| `date` | `CalendarDays` | Date picker |
| `prev` / `next` | `ChevronLeft` / `ChevronRight` | Date and back navigation |
| `profit` | `TrendingUp` | Profit KPI |
| `lock` | `Lock` | Login |
| `logout` | `LogOut` | Log out |
| purchase types | `Scale` (kg), `Package` (sack), `Box` (packet), `Droplet` (litre), `Egg` (piece), `LayoutGrid` (tray) | Purchase-type chips on the add-ingredient form |

### 11.6 Shared components (build once, reuse everywhere)

`AppShell` (bottom nav / sidebar, safe areas), `PageHeader` (title, back, actions), `StickyActionBar`, `BottomSheet` (Drawer on phone, Dialog on desktop), `Money` (RWF formatting + tabular numbers), `Qty` (shows 50,000 g as "50 kg"), `QtyStepper`, `UnitPicker` (g/kg/ml/l/pc, only valid units for the ingredient), `PurchaseTypeChips`, `ConversionLine` (live "1 sack x 50 kg = 50,000 g, RWF 2 per g"), `StatusBadge` (ok / low / price missing / incomplete cost), `StatTile`, `EmptyState` (icon, one sentence, one button), `ErrorState`, `Skeleton` rows, `Toast`, `SegmentedControl`, `DateNav` (prev / today / next), `SearchField`, `FilterChips`.

Formatting (`lib/format.ts`, unit-tested): money `RWF 127,500` (no decimals on totals, up to 2 on prices); unit costs up to 4 decimals; quantities auto-scale (>= 1000 g shows kg, >= 1000 ml shows L, pieces as integers or up to 2 decimals); dates in `Africa/Kigali`, shown like "Sat 21 Nov".

### 11.7 Screen specs

**Login (`/login`)** — Wordmark + Wheat mark, "Enter PIN", a 4-6 digit on-screen keypad with big keys, dots for entered digits, error text under the dots ("Wrong PIN. Try again."). Rate-limited. No other chrome.

**Home (`/`)**
```
+------------------------------+
| INEMA BAKERY          [date] |
+------------------------------+
| Today                        |  <- Leaf block (the one bold element)
| RWF 61,165   (Wheat, 44px)   |
| profit so far                |
| Revenue 127,500 | Cost 66,335|
+------------------------------+
| [ Log sales ]  [ Log a batch]|  <- two big buttons (icon + label)
+------------------------------+
| Low stock (3)           >    |  list: icon, name, "1.2 kg left"
| Price missing (2)       >    |
+------------------------------+
| Last 7 days: tiny bar chart  |
+------------------------------+
| [Home][Sales][Bake][Stock][..]|
+------------------------------+
```
Profit uses units sold x tier unit cost. If any batch has `costComplete=false`, show a `StatusBadge` "Cost incomplete" linking to Prices. Empty state when nothing logged: "No sales yet today. Log your first sale."

**Sales (`/sales`, `/sales/[date]`)**
```
| < Today, Sat 21 Nov >        |
| [Cash] [MoMo] [Credit]       |  segmented: payment method for units you add next
+------------------------------+
| Sandwich                     |
|  Standard  RWF 1,500  [-] 4 [+]|
|  Notebook  RWF 1,200  [-] 0 [+]|
| Chapati                      |
|  Standard  RWF 200   [-]12 [+]|
| ...                          |
+------------------------------+
| 16 items | RWF 12,000 [Save] |  sticky action bar
```
Rows grouped by product, each tier a row with price, stepper and tap-to-type count. Saving creates one `sales` row per tier per payment method (price snapshotted from the tier). A summary line shows per-method subtotals. Editing a past date loads its existing rows. Success: toast "Sales saved" and total.

**Bake (`/production`, `/production/new`, `/production/[id]`)**
- List: batches newest first, each with product icon, date, units produced, total cost, per-unit cost, `Incomplete` badge if needed. Button "Log a batch".
- New: (1) pick recipe from product cards, (2) date (default today), (3) scale chips `0.5x 1x 2x`, (4) output units per tier prefilled from the recipe yield and editable, (5) **Requirements list**: each ingredient with "need / have" in friendly units and `Check` or `TriangleAlert`. Shortfall rows show a "Restock" button that opens the restock sheet in place. Sticky bar: total batch cost and per-unit cost on the left, **Log batch** on the right (disabled while any shortfall; the disabled reason is written under the button).
- Detail: cost breakdown by ingredient, outputs, movements created.

**Stock (`/stock`, `/stock/new`, `/stock/[id]`)**
- List: search, chips `All | Low | Price missing`. Row: `Wheat` icon, name, stock in friendly units (right-aligned), small `StatusBadge`. Tap opens detail. "Add ingredient" button in the header.
- Add ingredient (sheet or page): Name; **"How do you buy it?"** `PurchaseTypeChips` (Kg, Sack, Packet, Litre, Piece, Tray, plus g / ml); conditional field ("Sack weight (kg)", "Pack size" + unit, "Pieces per tray"); "Price you pay" per purchase unit (optional, hint "You can add this later"); **live `ConversionLine`**: `1 sack x 50 kg = 50,000 g | RWF 2.00 per g`; optional "Starting stock" with `UnitPicker`; optional "Low stock level". Save button says "Add ingredient".
- Detail: stock now (big), unit cost, purchase info, value in stock. Buttons: **Restock** (quantity + unit + total price paid, shows the new average cost live), **Adjust** (set the real quantity + reason), **Wastage**. Below: movement history (icon per type, date, +/- qty, cost), grouped by day.

**Recipes (`/recipes`, `/recipes/new`, `/recipes/[id]`)**
- List grouped by product: recipe name, batch cost, cost per unit, margin chip, `Incomplete` badge.
- Editor: name, product, **Yield per tier** (tier name, units), **Ingredients** (rows: ingredient picker, qty + `UnitPicker`, line cost; swipe or `Trash2` to remove; "Add ingredient" row), **Overhead** (label Umuriro/Gas + amount), optional per-line "override price" under "More options" with a note. Sticky bar shows live: Batch cost, Per unit, Margin. Duplicate ingredient in one recipe is blocked with a clear message.

**Reports (`/reports`)** — `SegmentedControl` Day | Week | Month with `DateNav`. 2x2 `StatTile` grid: Revenue, Cost, Profit, Margin. Then card list per product tier (units sold, revenue, cost, margin). Then: Revenue vs cost bar chart (lazy `recharts`, readable at 360px), Unsold stock (units and value), Low stock, Ingredient usage (top by cost). Banner when any cost is incomplete.

**Prices (`/prices`)** — header buttons Import CSV / Export CSV. Filter chips `All | Missing`. On phone each ingredient is a card: name, purchase type and size (read-only), price input, resulting unit cost updating live; changed rows get a `leaf-soft` background and a counter in the sticky bar "6 changed | Save all". Import shows a preview (matched, unmatched, changed) before applying; unmatched rows listed with the reason.

**Settings (`/settings`)** — default low-stock threshold, "Download all data (CSV)", app version, Log out. Nothing else in v1.

### 11.8 States, accessibility and PWA

- Every list and form: skeleton while loading, empty state with one action, inline field errors plus an error summary toast, retry on network failure.
- Destructive actions (delete recipe, wastage, adjust) confirm in a sheet that states the effect ("This removes 2,000 g from stock").
- Visible keyboard focus (2px `wheat` ring with `ink` outline), labels on every input, error text linked via `aria-describedby`, correct heading order, `lang="en"`.
- Color is never the only signal (section 11.5).
- PWA: `manifest.webmanifest` (name INEMA BAKERY, short_name INEMA, `display: standalone`, `theme_color` `#1F5B3A`, `background_color` `#F6F7F2`), maskable icons, `theme-color` meta tag, `viewport-fit=cover`, safe-area padding. Basic service worker that caches the app shell; data stays online-first.
- Screenshot check: before ticking any UI task, view the screen at 360px and at 1024px and fix overflow, tiny targets and contrast.

---

## 12. STATUS.md (create exactly this, then keep it updated)

```md
# STATUS
Rule: take the FIRST unchecked task. Finish, test, commit, tick, add a handoff line. Any agent/tool may continue.
All UI tasks must follow BUILD_GUIDE section 11 (INEMA BAKERY design spec).

## Phase 0 — Bootstrap
- [ ] T01 Create AGENTS.md and .github/copilot-instructions.md from BUILD_GUIDE section 4
- [ ] T02 Scaffold the pnpm monorepo per section 3: packages/domain, apps/api (Express+TS, tsx, Vitest, supertest, Drizzle), apps/web (Next.js+TS+Tailwind+shadcn); docker-compose Postgres (dev + test DB); .env.example for each app; root scripts (dev runs api + web together, build, lint, typecheck, test, db:generate, db:migrate, db:seed)
- [ ] T03 CI-lite: pnpm lint && pnpm typecheck && pnpm test as one `pnpm check` script

## Phase 0.7 — Express API skeleton and web client
- [ ] A01 apps/api: app factory + server (config.ts env validation, helmet, cors to WEB_ORIGIN, cookie-parser, pino-http + request id, central error handler with the error format in section 9b, validate() middleware, GET /health, graceful shutdown) with supertest tests
- [ ] A02 Auth: POST /auth/login (constant-time PIN check, signed httpOnly cookie, rate limit), POST /auth/logout, GET /auth/me, requireAuth middleware; supertest tests (wrong PIN, rate limit, protected route returns 401)
- [ ] A03 apps/web: next.config rewrite /api/:path* -> API_URL; lib/api.ts typed fetch client (credentials, error mapping to the section 9b error shape); TanStack Query provider; global 401 handler redirecting to /login

## Phase 0.5 — Design system and app shell (INEMA BAKERY)
- [ ] D01 Tokens (section 11.2) as CSS variables + Tailwind theme; load Bricolage Grotesque + Figtree via next/font; tabular-nums utility
- [ ] D02 src/components/icons.ts semantic icon map (section 11.5) + <Icon name> component
- [ ] D03 lib/format.ts (RWF money, quantity auto-scaling, Kigali dates) with tests; lib/copy.ts
- [ ] D04 AppShell: bottom tab bar (Home, Sales, Bake, Stock, More + More sheet) under 768px, sidebar from 768px, PageHeader, StickyActionBar, safe-area insets
- [ ] D05 Shared components from section 11.6 (BottomSheet, Money, Qty, QtyStepper, UnitPicker, StatusBadge, StatTile, EmptyState, ErrorState, Skeleton, Toast, SegmentedControl, DateNav, SearchField, FilterChips)
- [ ] D06 /login PIN screen UI wired to POST /api/v1/auth/login (needs A02, A03) + PWA manifest, icons, theme color, viewport-fit=cover (brand: INEMA BAKERY)
- [ ] D07 Kitchen-sink page /dev/ui showing every shared component at 360px (remove before release)

## Phase 1 — Schema
- [ ] T04 apps/api/src/db/schema.ts per section 6 + client.ts
- [ ] T05 Generate + run migration; add append-only protection for stock_movements

## Phase 2 — Domain (TDD)
- [ ] T06 packages/domain units.ts: tests first (section 7), then implementation
- [ ] T07 packages/domain costing.ts + Zod schemas/types: tests first (section 8, incl. golden batch totals via pure fixtures), then implementation

## Phase 3 — Seed
- [ ] T08 apps/api seed.ts idempotent per section 10; test that six batch totals = 66,334.95 and sample revenue/profit match

## Phase 4 — Ingredients
- [ ] T09 API: services/ingredients.ts + routes ingredients/prices (section 9b: create, detail, price update, bulk, CSV export/import preview) with unit tests and supertest tests
- [ ] T10 Ingredients UI (apps/web, via lib/api.ts + TanStack Query) with purchase-type selector and live conversion line
- [ ] T11 Prices screen with inline edit + CSV import/export, calling /prices endpoints

## Phase 5 — Recipes
- [ ] T12 API: services/recipes.ts + routes products/recipes (incl. /recipes/:id/cost) with unit + supertest tests
- [ ] T13 Recipes UI (editor, yields, overhead, live cost panel using @inema/domain for instant preview; API stays the source of truth)

## Phase 6 — Stock + Production
- [ ] T14 API: services/stock.ts + routes stock (restock w/ weighted avg, adjust, wastage, movements) with unit + supertest tests
- [ ] T15 API: services/production.ts + routes production (preview, logBatch transaction, history/detail); tests: success, 409 INSUFFICIENT_STOCK writes nothing, concurrent batches, missing-price flag
- [ ] T16 Stock + Production UI

## Phase 7 — Sales
- [ ] T17 API: services/sales.ts + routes sales (GET day, PUT /sales/day/:date) with tests (price snapshot, revenue check, per-payment-method rows)
- [ ] T18 Daily sales entry UI

## Phase 8 — Reports
- [ ] T19 API: services/reports.ts + routes reports/dashboard/settings/export (profit on units SOLD, per-tier cost, unsold value) with unit + supertest tests
- [ ] T20 Reports + Dashboard UI

## Phase 9 — Hardening + Ship
- [ ] T21 Auth hardening: Next middleware redirects unauthenticated users to /login, session expiry, cookie flags verified in production, security headers review
- [ ] T22 Final polish: loading/empty/error states on every screen, offline-tolerant forms, accessibility pass (focus, contrast, reduced motion), Lighthouse mobile >= 90, remove /dev/ui
- [ ] T23 Dockerfile for apps/api, Vercel (or host) config for apps/web with the /api rewrite, deploy per section 13, env docs in README
- [ ] T24 Nightly pg_dump backup job + restore doc
- [ ] T25 README: setup, scripts, how to import cleaned prices

## Handoff log
(append one line per completed task: date | tool | task | notes)
```

---

## 13. Deployment and ops

- Database: managed free-tier Postgres (Neon or Supabase) OR Postgres on a small VM from the Student Pack credits (check the current partner list at `education.github.com/pack` for what is available now).
- **API (`apps/api`)**: Docker container on a VM (Student Pack credits) or a container host (Render, Railway, Fly). Must run continuously, expose `GET /health`, and sit behind HTTPS. Run migrations on deploy (`pnpm db:migrate`).
- **Web (`apps/web`)**: Vercel free tier (or the same VM). `next.config.ts` rewrites `/api/:path*` to `API_URL`, so the browser talks to one origin and the session cookie just works.
- Env vars. API: `DATABASE_URL`, `APP_PIN`, `SESSION_SECRET`, `WEB_ORIGIN`, `PORT`, `NODE_ENV`. Web: `API_URL`.
- Backups: nightly `pg_dump` to object storage or a second location, with a documented restore test.
- Timezone: store `timestamptz`, display in `Africa/Kigali`.

---

## 14. Kickoff prompts

### Prompt A — paste into GitHub Copilot (Agent mode) once

```
Read docs/BUILD_GUIDE.md fully. Do exactly this:
1. Create AGENTS.md from section 4, copy it to .github/copilot-instructions.md,
   and create STATUS.md from section 12.
2. Work through STATUS.md from the first unchecked task, following AGENTS.md.
   After each task: run pnpm check, commit, tick the task, add a handoff line.
3. Keep going task after task. If you hit a limit, error, or are blocked, stop and
   write a precise handoff line in STATUS.md (what is done, what is half-done,
   exact next step) so another tool can resume.
Do not skip tests. Do not change the stack or schema without noting it in STATUS.md.
UI tasks must follow section 11 exactly (INEMA BAKERY design spec: tokens, icons, nav, screens).
```

### Prompt B — paste into OpenCode when Copilot is done or out of credits

```
Read docs/BUILD_GUIDE.md, AGENTS.md and STATUS.md. First list your available skills.
Use superpowers skills if present (brainstorming for new features, writing-plans for
multi-step work, test-driven-development for domain/services, verification before
saying done) and the design/frontend skill before any UI work. If a skill is missing,
continue without it.
Review the last 3 handoff lines and run `pnpm check`. If anything is red, fix that first.
Then continue from the first unchecked task in STATUS.md, following AGENTS.md exactly:
tests first where specified, commit per task, tick the task, add a handoff line.
Stop only when all tasks are ticked or you are blocked; if blocked, explain exactly why.
```

### Prompt C — price cleaning pass (later, any tool)

```
Here are the cleaned prices: <paste list: ingredient, purchase unit/size, price RWF>.
Update them via the bulk price import (not by editing the schema), re-run the golden
batch cost tests against the new prices, and report old vs new cost for each of the six
recipes and the resulting per-unit margin per tier.
```

---

## 15. Definition of done (v1)

- `pnpm check` is green; domain and services have tests, including the 66,334.95 golden test.
- The Express API (section 9b) is the only thing that writes to the database; apps/web has no DB access and no business rules; every API route has supertest coverage.
- An ingredient can be created with no price; recipes using it show "price missing", not wrong numbers.
- Logging a batch with insufficient stock changes nothing and lists the shortfalls.
- Daily sales can be entered on a phone in under a minute.
- Every screen in section 11.7 exists and works at 360px with the bottom nav, no horizontal scroll, 48px tap targets, lucide icons used consistently with text labels, and loading/empty/error states.
- The name INEMA BAKERY appears in page titles, header/sidebar, login and the PWA manifest; the app is installable on a phone.
- Reports show profit on units sold, margin per tier, unsold stock value, low stock.
- Deployed behind the PIN, with backups running, and a README explaining the price-cleaning import.

## 16. Known decisions and open questions (do not block on these)

- Backend is a separate Express API (not Next.js server actions): the owner knows Express and the API stays reusable for a future mobile app or POS integration. Cost: two deployables instead of one.
- Overhead (Umuriro/Gas) is a flat cost per batch, not scaled when `scale` is used.
- Tier cost allocation uses revenue weighting. If the owner prefers equal cost per unit within a batch, add a recipe-level switch later.
- The Ifarini 1.32 vs 1.18 reason is unknown. Leave the `note` empty and ask the owner.
- Credit sales (`credit` payment method) have no debtor tracking in v1.
