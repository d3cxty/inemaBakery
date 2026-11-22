# ORIGINAL_PLAN.md — INEMA BAKERY (owner's original plan, authoritative)

> Written down on 2026-11-22 from the owner's original plan. This is the source of
> truth for **what** is being built. `docs/BUILD_GUIDE.md` stays useful for the UI
> design system and other details that do not conflict, but wherever the two
> disagree, **this file wins**. The implementation and the task guide must be
> changed to match this document, not the other way around.

## Read order

1. `docs/ORIGINAL_PLAN.md` — this file. Authoritative for scope and behavior.
2. `docs/GAP_CLOSURE_GUIDE.md` — authoritative for the remaining work and tasks.
3. `AGENTS.md` — engineering non-negotiables.
4. `STATUS.md` — historical handoff log only.
5. `docs/BUILD_GUIDE.md` — historical spec; use only where it does not conflict.

---

## 0. Intent and decision history (from the owner's original chat)

This section records **why** the plan exists and which decisions are final. It is
derived from the owner's original chat; where the chat contradicts itself, the
**last decision wins**. It does not add new requirements.

### The underlying goal

Replace the bakery's paper notebooks permanently. The owner starts in one room
with paper stock counts and recipe weights, then a shop counter that calls in
orders and writes down what was sent and sold. The app must be the single place
where that whole chain is recorded, so nothing has to be copied from paper and
no owner number depends on someone remembering a notebook entry.

Three values show up repeatedly in the chat:

1. **Auditability over convenience** — every stock change is a ledger row with a
   frozen cost, so changing today's flour price can never rewrite a past batch's
   profit.
2. **Real-world tolerance** — paper catch-up means recorded stock can be low or
   negative; the app must warn and let the baker keep working, never hard-block.
3. **Role separation** — the shop staff need requests, transfers and sales, but
   must never see ingredient cost sheets or the owner's profit figures.

The 18/11/2026 notebook figures (six batches totalling **66,334.95 RWF**
production cost, option-A revenue **127,500 RWF**, profit **61,165.05 RWF**,
margin about **48%**) were used as a **verification check**, not as constants to
hardcode or as a substitute for recomputing from actual lines.

### Late decisions override early ones

| Topic | Early in the chat | Final decision in the chat | Winner |
|---|---|---|---|
| Timeline | "live in 3 days max", 3-screen MVP | "all features need not 3 day build i mean full on" | Full scope, no MVP cut |
| Frontend | Vite + React JS + Tailwind v4 | Next.js App Router + Tailwind | Next.js |
| Backend | Express or Nest; Supabase option | Express with raw `pg` SQL transactions | Express + Postgres |
| Auth | one shared 4-digit shop PIN | phone + hashed per-user PIN, active toggle, rate limit | Phone + PIN |
| Users/roles | two types: admin and worker | admin, worker, alimentation | Three roles |
| Stock | single `stock_qty` field | immutable `stock_movements` ledger | Ledger |
| Base units | `gram`/`piece`/`flat`; code used `g`/`ml`/`pc` | `gram`/`piece`/`fraction`/`flat` | Four base units |
| Batch modes | 1-tap plus inline tweak | default, inline override, custom, reverse calculator | Four modes |
| Low stock | not discussed; hard-block in the old build guide | warn and still log the batch | Warn, never block |
| Shop workflow | sales log only | requests, transfers, shop stock, reconciliation | Full workflow |
| Reports | one daily P&L screen | daily/weekly/monthly/custom, breakdowns, CSV/JSON | Full reporting |
| Payment | cash or momo | cash, momo, credit | Three methods |
| Tables | 4, then 6, then 7 | full schema (users, ingredients, products, recipes, recipe_items, batches, movements, transfers, requests, sales) | Full schema |

### Locked final direction

- Stack: Next.js + Express + PostgreSQL with `NUMERIC`/`Decimal`; phone + hashed
  PIN; roles `admin`, `worker`, `alimentation`.
- Scope: full-scale, mobile-first PWA, clean non-blue-heavy styling, no
  three-day shortcuts.
- Operational chain: **buy → stock (ledger) → request → bake (one of four modes)
  → transfer → sell → reconcile → report**.
- A transfer is not a sale; unsold value is not realized revenue.

---

## 1. Authentication, user management and role-based access

### DO

- Authenticate with **phone number + PIN**: store `phone` + `pin_hash`, support
  normalized phone formats (`078...` and `+25078...`), hash the PIN at rest, and
  handle sessions/tokens.
- Provide an **account activation/deactivation toggle** per user.
- Enforce strict role-based access control in **both API endpoints and UI
  routes** for three roles:
  - **`admin` (Owner / Manager):** full access to stock purchasing/restocking,
    adjustments/wastage, ingredient `unit_cost_rwf`, product `price_tiers`,
    recipe creation/editing, production batches, alimentation requests, shop
    sales/reconciliation, full profit/margin analytics, audit logs and user
    management.
  - **`worker` (Bakery manufacturing staff):** view current ingredient stock and
    recipes; create production batches by 1-tap default base batch, inline
    weight/ingredient overrides, custom batch creation, or the reverse ingredient
    calculator; view and fulfill incoming alimentation requests; log batch-level
    `Umuriro`/`Gas` or ingredient overrides.
  - **`alimentation` (Shop / counter staff):** create, view and track
    `production_requests` sent to the bakery; confirm incoming `shop_transfers`;
    record shop `sales` and end-of-day unsold/leftover/wastage counts; view shop
    stock availability **without** seeing raw ingredient cost sheets or owner
    profit reports.

### DO NOT

- Do not store plain-text PINs.
- Do not return sensitive cost/margin payloads to non-`admin` roles.
- Do not let `worker` or `alimentation` users modify master ingredient
  `unit_cost_rwf`, product `price_tiers`, or delete historical audit/ledger
  records.

---

## 2. Raw ingredient inventory and unit conversion engine

### DO

- Track all raw ingredients — `Ifarini`, `Amavuta`, `Umunyu`, `Umusemburo`,
  `Baking Powder`, `Isukari`, `Inyama`, `Chipusi`, `Ibitunguru`, `Prestyl`,
  `Amagi`, `Impupuro`, `Igitunguru_pc`, `Tocco`, `Beef Masala` — plus any new
  ingredients added later, in normalized base units:
  **gram, piece, fraction, flat**.
- Convert purchase units to base units at restock: `1 kg = 1,000 g`; `500 g`
  packs for `Umunyu` and `Umusemburo`; `90 g` packs for `Baking Powder`; `0.10`
  packet shares for `Tocco` and `Beef Masala`; piece counts for `Amagi`,
  `Impupuro` and `Igitunguru_pc`.
- Keep an immutable `stock_movements` ledger with movement types `restock`,
  `production_use`, `wastage`, `adjustment`, recording `qty_delta`,
  `unit_cost_at_move_rwf`, `total_cost_rwf`, reference IDs and timestamps.
- Support stock valuation and unit cost updates on restock using **latest purchase
  price, weighted average option, or manual admin override**, while freezing
  `unit_cost_at_move_rwf` on historical movements so past batch costs never shift
  retroactively.
- Support low-stock thresholds, restock history, stock-take reconciliation
  (`adjustment`), and explicit `wastage` logging (spoilage, spills, damaged
  stock).
- Show **low/negative stock warnings** when recorded stock is short, while still
  allowing batch logging so paper catch-up never stalls production.

### DO NOT

- Do not use floating-point numbers for RWF currency or ingredient math; use exact
  decimal/numeric types (`NUMERIC` / decimal libraries).
- Do not hard-block a worker from logging a batch when recorded stock in the app
  is low or negative.
- Do not overwrite historical `stock_movements` rows when updating an ingredient's
  current `unit_cost_rwf`.

---

## 3. Products, multi-tier pricing, recipes and reverse ingredient calculator

### DO

- Manage the 6 core bakery products: `Sandwich`, `Chapati`, `Pain Coupé`,
  `Umundazi`, `Isambusa`, `Cake`, and support adding new products and recipes
  dynamically.
- Support multiple price tiers per product with full history and updates:
  `Cake` 500 and 300; `Umundazi` 500 and 200; `Sandwich` and `Pain Coupé` 2,000
  and 1,500; `Isambusa` 700; `Chapati` 200.
- Store default base batch recipes and expected yields:
  - `Sandwich`: 13
  - `Chapati`: 45
  - `Pain Coupé`: 12
  - `Umundazi`: 40 Big + 85 Small_Amapuhi
  - `Isambusa`: 20
  - `Cake`: 30 Big + 30 Small
- Store batch overheads (`Umuriro` / `Gas`) and per-recipe ingredient cost
  overrides (for example `1.32 RWF/g` vs `1.18 RWF/g` for `Ifarini`).
- Provide **four batch creation modes** for bakery manufacturing:
  1. **1-Tap Default Base Batch** — run the saved standard batch recipe and
     deduct the exact ingredient quantities.
  2. **Inline Batch Override** — change specific ingredient quantities or
     overheads for that one run (e.g. `Inyama: 200 g`, `Chapati Umunyu: 30 g`,
     `Sandwich Umunyu: 40 g`) without mutating the base recipe unless saved.
  3. **Custom Batch Builder** — build a one-off batch from any combination of
     ingredients, quantities and overheads.
  4. **Reverse Ingredient Calculator** — accept a target output (desired unit
     count or tier quantities), compute `scale = desired_units /
     base_recipe_units`, scale ingredient quantities (`base_qty * scale`),
     calculate estimated ingredient and total batch cost, then deduct stock and
     record the batch directly.

### DO NOT

- Do not silently overwrite a base recipe template when a worker makes a one-off
  weight tweak on a single batch.
- Do not compute batch cost using stale or hardcoded totals; sum the actual batch
  ingredient lines plus batch overhead every time.

---

## 4. Bakery-to-alimentation workflow, shop stock and sales reconciliation

### DO

- Support the full `production_requests` lifecycle: create requests with product,
  tier, quantity and notes; track status `pending`, `in_progress`, `fulfilled`,
  `cancelled`; link fulfilled requests to `production_batches`.
- Track finished-goods `shop_transfers` from bakery to alimentation so produced
  vs. sent-to-shop is visible.
- Track shop inventory balance per product/tier as
  `units_sent - units_sold - unsold_or_wasted_units`, so leftovers and end-of-day
  variances are visible.
- Record shop `sales` with product, tier, `units_sold`, `unit_price_rwf`,
  `total_revenue_rwf` and `payment_method` (`cash`, `momo`, `credit`), plus
  end-of-day cash/MoMo reconciliation against expected sales.

### DO NOT

- Do not treat a `shop_transfer` as completed sales revenue before items are sold.
- Do not assume 100% sell-through automatically when fewer units were recorded as
  sold.

---

## 5. Profit, margin and operational reporting

### DO

- Calculate and display daily, weekly, monthly and custom date-range metrics:
  - **Total Revenue** = `SUM(units_sold * unit_price_rwf)`
  - **Total Production Cost** = `SUM(total_production_cost_rwf)` across batches
  - **Wastage / Unsold Cost Impact**, tracked clearly alongside batch costs
  - **Gross Profit** = `Total Revenue - Total Production Cost`
  - **Gross Margin %** = `(Gross Profit / Total Revenue) * 100`
  - **Cost-to-Revenue %** = `(Total Production Cost / Total Revenue) * 100`
- Break down performance by product, price tier and ingredient cost share,
  highlighting top cost drivers such as `Ifarini`, `Amavuta`, `Prestyl`, `Amagi`
  and `Inyama`.
- Provide exportable CSV/JSON data to replace paper logs permanently.

### DO NOT

- Do not divide by zero when total revenue is `0`; return `0.0%` or `N/A` cleanly,
  never `NaN` or `Infinity`.
- Do not mix estimated/unsold batch value into realized revenue.

---

## 6. Conflict register — resolved in favour of this plan

| Topic | `BUILD_GUIDE.md` / current code | This plan | Winner |
|---|---|---|---|
| Auth | single shared `APP_PIN`, "no user accounts in v1" | phone + hashed PIN, three roles, activation toggle | This plan |
| Base units | `g`, `ml`, `pc` | `gram`, `piece`, `fraction`, `flat` | This plan |
| Low/negative stock | `409 INSUFFICIENT_STOCK`, all-or-nothing batch | warn and still allow batch logging; show negative stock | This plan |
| Historical movement cost | column exists but not consistently used | `unit_cost_at_move_rwf` frozen on every movement | This plan |
| Alimentation workflow | no requests/transfers/shop stock | `production_requests`, `shop_transfers`, shop balance, reconciliation | This plan |
| Batch creation | single save path | four explicit modes | This plan |
| Reporting | summary tiles only | revenue, production cost, wastage impact, profit, margin, cost-to-revenue, breakdowns, exports | This plan |

Consequences for the codebase (not new requirements, just the direct result of
the decisions above):

- The single shared PIN and the cookie session must be replaced/augmented by real
  user accounts, hashed PINs, role claims and per-account activation.
- Unit conversion, domain helpers, DB columns, seed data and UI labels must use
  `gram`/`piece`/`fraction`/`flat`; `ml` and `pc` storage are no longer the target.
- The `409 INSUFFICIENT_STOCK` behaviour must become a warning with shortfall
  details; batches must still be loggable.
- `worker` and `alimentation` responses must be filtered so ingredient cost sheets
  and margin/profit reports are `admin`-only.

---

## 7. Details the builder must confirm with the owner (do not invent)

These are genuine gaps in the supplied plan. A fresh reviewer found the first
five, plus the eight questions below (Q6–Q13) that would change schema and math.
**Ask before choosing; do not silently guess.** The task guide marks the tasks
blocked by each question.

- **Q1.** Which price tiers are authoritative — the prices in section 3 above, or
  the 12 seeded tiers in `BUILD_GUIDE.md` section 10? **Resolved by the owner on
  2026-11-22: section 3 above wins outright.** The old golden revenue of 127,500
  is obsolete and must be recomputed from the new tier prices; never assert it as
  a constant. The remaining question is only the tier *labels* used in `BUILD_GUIDE.md`
  section 10 (e.g. `Notebook_Ref`) — confirm whether those labels are kept.
- **Q2.** Which ingredients use `fraction` and which use `flat` as their base
  unit, and how is the `0.10` packet share for `Tocco` / `Beef Masala` stored?
- **Q3.** Which valuation mode is the default on restock (latest purchase price,
  weighted average, or manual admin override), and who may change it?
- **Q4.** What exactly may `worker` see? They need batch line costs, but must not
  receive owner margin reports. Define the "sensitive cost/margin payload"
  boundary for `worker` and `alimentation`.
- **Q5.** Do existing `g`/`pc` rows need a data migration to the new base unit
  names, or do labels change while stored quantities stay numeric? What does
  "full history" mean for price tiers — append-only version rows or updated
  current rows?
- **Q6.** How are one-off inline overrides and custom batches persisted? Today
  `production_batches.recipe_id` is required and lines live only in
  `recipe_items`. Does this mean versioned ad-hoc recipes or per-batch line and
  overhead snapshots?
- **Q7.** How are the first admin and later users created, and how are PINs
  issued and reset?
- **Q8.** Can one `production_request` be split across several batches, or one
  batch fulfil several requests? Who creates a `shop_transfer` — worker on
  fulfilment, admin, or shop staff? Does the shop's confirmation gate stock
  visibility?
- **Q9.** For the reverse calculator, what is `base_recipe_units` in a multi-tier
  recipe (sum, chosen tier, or revenue-weighted), and what if the requested tier
  mix differs from the base ratio?
- **Q10.** Are "unsold", "leftover" and "wastage" separate end-of-day counts, and
  is leftover carried into the next day or permanently removed? Does shop
  wastage write an ingredient-style `stock_movements` row or a separate record?
- **Q11.** What exactly is recorded for cash/MoMo reconciliation — counted
  amounts and variance only, or also shift/user, reason and sign-off? Is a
  discrepancy informational or an accounting adjustment?
- **Q12.** Which events must the admin audit log cover, and must mutations record
  the acting user? Today no batch, sale or movement row has an actor column.
- **Q13.** Product names changed during the chat: early messages say `Sambusa`,
  `Mandazi`, `Bread`; later ones say `Isambusa`, `Umundazi`, `Pain Coupé`. Are
  these simply old names for the same three products, or extra products? Also:
  the last feature list says Sandwich and Pain Coupé have tiers `2,000` and
  `1,500`, but the last seed example gives Sandwich `1,500` only and Pain Coupé
  `2,000` only, and an earlier seed had `Notebook_Ref` tiers. Which exact tier
  set and labels are authoritative?
- **Q14.** The Umundazi recipe lists `Isukari` twice (`20 g` and `800 g`). Is that
  two intentional lines or one `820 g` line? It changes the seed, per-line costs
  and the ingredient cost-share report.
- **Q15.** In the reverse calculator, does the `Umuriro`/`Gas` overhead stay flat
  per batch or scale with the target units? (The multi-tier meaning of
  `base_recipe_units` is already Q9.)
- **Q16.** Should the 18/11/2026 sample batches and option-A sales be seeded as
  demo data, or should the seed contain master data only? The golden totals are
  a test fixture and must never be treated as runtime constants.

Also note for Q7: the chat confirms `078...`/`+25078...` both work but never
says which one is stored canonically, and it mentions login rate limiting once
but never confirms it. Ask rather than assume.

Builder call (not a question): the UI conversion example is `1 kg = 1,000 g`;
`kg` is a purchase unit, not a stored base unit, so this does not conflict.

Until answered, implement the unambiguous parts first. A task whose answer
changes its schema or math is marked **BLOCKED ON** that question in the task
guide; stop and report instead of guessing.

### Approved defaults for autonomous execution (2026-11-22)

The owner asked for autonomous execution and delegated these decisions so work
does not stall. These are **approved defaults**, not claims about what the
original chat said. Record each applied default in `STATUS.md` so the owner can
confirm or change it later. Do not reopen these questions mid-build.

- **D1 (Q2):** `Tocco` and `Beef Masala` store `fraction`; one share is `0.10`
  fraction and costs `200 RWF`. `flat` is used only for recipe/batch overhead,
  never for a seeded stock ingredient.
- **D2 (Q3):** Default restock valuation is **weighted average**. An admin may
  choose latest purchase price or manual override per restock. Movement costs
  stay frozen.
- **D3 (Q4):** `worker` may see recipe and batch line costs but never margin or
  profit reports. `alimentation` receives no cost fields at all.
- **D4 (Q5):** Stored numeric quantities do not change; only the unit labels and
  enums migrate to the new names. Price tiers are append-only version rows with
  an effective date and an `active` current row; never delete a tier version.
- **D5 (Q6):** Every batch stores its own ingredient-line and overhead snapshots.
  A one-off override never mutates a recipe; an explicit "save as template"
  creates a new recipe version.
- **D6 (Q7):** First admin is seeded from `SEED_ADMIN_PHONE` / `SEED_ADMIN_PIN`
  and the PIN is hashed at seed time. Canonical stored phone is the local
  `078...` form (10 digits); `+25078...` normalizes to it. Admin creates later
  users and resets PINs. Rate limit is enabled.
- **D7 (Q8):** One request is fulfilled by one batch. The worker creates the
  `shop_transfer` when the batch is saved. Shop stock becomes visible only
  after shop confirmation.
- **D8 (Q9):** `base_recipe_units` is the sum of all base-tier yields for
  multi-tier recipes; target mix follows the base ratio. Custom mix is deferred.
- **D9 (Q10):** `unsold`, `leftover` and `wastage` are separate end-of-day
  counts. Leftover carries into the next day. Shop wastage is a separate shop
  record, not an ingredient `stock_movements` row.
- **D10 (Q11):** Reconciliation stores counted cash, counted MoMo, expected,
  variance, recording user, reason and sign-off. A discrepancy is informational;
  it never creates an accounting adjustment automatically.
- **D11 (Q12):** Append-only audit log for login success/failure, price/cost
  changes, stock mutations, batch creation, request status changes, transfer
  confirmation, sales saves and user changes. Mutating tables record the actor.
- **D12 (Q1/Q13):** `Sambusa`, `Mandazi` and `Bread` are old names for
  `Isambusa`, `Umundazi` and `Pain Coupé`; no extra products. Section 3 tiers
  are authoritative, with `Standard` as the lower label and `Large` as the
  higher label where two tiers exist.
- **D13 (Q14):** Keep both Umundazi `Isukari` lines (`20 g` and `800 g`) exactly
  as written; they are separate lines.
- **D14 (Q15):** `Umuriro`/`Gas` overhead stays flat per batch in the reverse
  calculator; only ingredient quantities scale.
- **D15 (Q16):** Seed master data only. The 18/11/2026 batches and option-A sales
  live in tests as fixtures, never in the normal seed.

---

## 8. Definition of done (no shortcuts)

- [ ] Phone + hashed PIN auth, normalized phone formats, activation toggles and
      role enforcement in every API endpoint and UI route.
- [ ] Non-`admin` roles never receive cost sheets or margin/profit payloads.
- [ ] All ingredients stored in `gram`/`piece`/`fraction`/`flat` with purchase
      conversion, immutable ledger and frozen movement costs.
- [ ] Low/negative stock warns but never blocks batch logging.
- [ ] All 4 batch modes work, with costs recomputed from actual lines + overhead.
- [ ] `production_requests`, `shop_transfers`, shop balances, sales and end-of-day
      reconciliation work end to end.
- [ ] Reports cover the six required metrics, breakdowns, exports and safe
      zero-revenue handling.
- [ ] Every feature has real tests (unit + HTTP + DB transactions) and passes
      `pnpm check`.
