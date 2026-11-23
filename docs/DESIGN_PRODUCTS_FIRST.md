# Design: products are recipes, no tiers, named batch templates

Status: **approved by owner 2026-11-23**. This is the design for the owner's 2026-11-23 request.

## What the owner asked for (confirmed answers)

1. Products and recipes are the same thing: one place to add/edit a product, its ingredients and its price.
2. Tiers go away completely. `Sandwich`, `Pain Coupé`, `Cake big`, `Cake small`, `Umundazi big`, `Umundazi small` etc. are **separate products**, not labels attached to one product.
3. When logging a batch, choose a **named batch template** (admin-created, e.g. "Bread batch"), not a product. Previous batches remain available as a second source.
4. Outputs are **product + number of units**, with as many output rows as needed (one batch can produce two products).
5. The sale tier field on batch logging is removed. Each output starts with its product's current price; the expected sale total is the sum of `price × units` across outputs and is frozen with the batch. Prices can be adjusted per output for that batch only; later product price changes never rewrite past batches. Batch detail shows **profit = expected sale total − total production cost (ingredients + overhead)**; if any output price is missing the total and profit are N/A, never `0`.
6. Add/edit popups stay as bottom sheets but must be fully responsive: fields never hidden by the sticky action bar, no keyboard flicker on phones.
7. The shop page must not break or overflow the screen. Users page phone/PIN typing must keep the keyboard up.
8. Scope: all of the above in this pass.

## Decisions that change the data model (need approval)

- Add `products.price_rwf` (nullable NUMERIC, like today's tier prices). Missing price stays missing — never `0`.
- Keep `product_tiers` rows in the database as **legacy history only** (sales, transfers, stock and old batches reference them). No UI, no API responses, no new writes use tiers. Existing tier rows are never deleted or rewritten.
- Additive migration only, applied to the live Aiven DB after approval:
  - rename/create the owner's exact nine products using today's tier prices as the starting price: `Cake small` (Cake Standard 300), `Cake big` (Cake Large 500), `Amandazi big` (Umundazi Large 500), `Amandazi small` (Umundazi Standard 200), `Amandazi ipaki` (new, price missing), `Sandwich` (Standard 1500), `Paincoupe` (Standard 1500), `Capati` (Standard 200), `Isambusa` (Standard 700). Single-name products use their Standard price because no big/small variant was named; legacy Large tiers stay as history only. Price mapping is recorded in STATUS.md.
  - backfill new `productId` columns on batch outputs, requests, shop transfers, shop stock and sales from the legacy tier, then make new code use product IDs.
  - add `batch_templates` (`name`, overhead, actor) with `batch_template_items` (ingredient lines) and `batch_template_outputs` (product + units), admin-only CRUD.
  - add `expected_sale_rwf` and per-output `price_rwf_snapshot` to batches/outputs; keep legacy sale snapshot columns readable for old batches only.
- One product = one recipe: the product form edits ingredients, overhead and base units in the same sheet/page; the separate Recipes screens are removed from nav and redirected to Products.
- Roles unchanged: only `admin` creates/edits products, templates, prices and costs. `worker` may log batches and record sales; `alimentation` may create requests. No cost/margin data for non-admin roles.
- Transfers are still never revenue; zero/missing price still yields `null`/N/A; stock movements stay in a transaction with frozen unit costs; low/negative stock still warns without blocking.

## API shape

- `GET/POST/PATCH/DELETE /products` gain current price + recipe lines in the same payload.
- `GET /products/tiers` and all tier CRUD routes are removed from the UI; kept internal for legacy history only.
- `GET/POST/PATCH/DELETE /batch-templates` (admin write, worker read).
- Batch preview/create accept `templateId` or `sourceBatchId`, `lines`, `outputs: [{ productId, units, priceRwf? }]` and no `saleTierId`; return frozen `expectedSaleRwf`.
- Products list supplies the picker options for outputs, requests, transfers, stock and sales.

## UI shape

- Products screen: one card per product with name, price, ingredient count and edit/delete; one add/edit form (name, price, ingredients with live conversions, overhead). Recipes nav entry removed.
- Log a batch: pick template by name → lines and outputs pre-filled → edit quantities and outputs → live expected sale total → save. Sale tier field gone.
- Shop page: products (not tiers) for sales, end-of-day counts, transfers and stock; responsive grid with `min-w-0` and wrapping so it cannot overflow 360px.
- Bottom sheets: `max-height: calc(100dvh - safe areas)`, internal scrolling, primary action pinned but with padding so it never covers the last field, no focus grab from inputs, stable keys to avoid input remounts, `visualViewport`-safe sizing. Tested at 360px in jsdom tests; real phone check still owner's call.

## Out of scope for this pass

Renaming the live products to the owner's exact words where they differ from `Product Label` defaults; Q1–Q13 from `ORIGINAL_PLAN.md` that the owner has not answered; reverse calculator redesign; pushes/branch/worktree cleanup.
