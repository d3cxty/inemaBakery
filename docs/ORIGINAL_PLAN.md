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

Builder call (not a question): the UI conversion example is `1 kg = 1,000 g`;
`kg` is a purchase unit, not a stored base unit, so this does not conflict.

Until answered, implement the unambiguous parts first. A task whose answer
changes its schema or math is marked **BLOCKED ON** that question in the task
guide; stop and report instead of guessing.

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
