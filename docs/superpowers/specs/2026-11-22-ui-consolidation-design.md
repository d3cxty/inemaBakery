# UI consolidation — design (2026-11-22)

## Intent and why

The owner is manually checking the running app. The screens work, but they feel
scattered: the same ingredient can be edited from Stock and from Prices, there
are two sales screens, the More sheet holds eight links for an admin, and the
navigation dominates a 360px screen. Staff are non-technical. The goal is one
calm place per job, with a navigation bar that gets out of the way.

The owner's correction in conversation: **keep sales, make it intuitive**; fix
the scattered feeling, the menu and the whole navigation. They chose approach A
below ("one screen per job").

## Goals

- One obvious place for each daily job: Stock, Bake, Shop.
- Tapping an ingredient gives every action for that ingredient, including rename
  and price, without jumping to another screen.
- Sales stay possible and obvious; the duplicate old Sales screen goes away.
- Bottom bar and desktop sidebar carry fewer, clearer items.
- All existing role and cost-safety rules keep working exactly as before.

## Non-goals

- No change to stock math, batch math, pricing rules, ledger or reports.
- No new database tables or columns.
- No new visual language: existing tokens in `BUILD_GUIDE.md` §11.2 and the
  `UI_OVERHAUL_GUIDE.md` design system are binding.
- No Docker/DB integration work (environment-blocked; already logged).

## Anti-goals

- Not another generic dashboard of identical cards.
- Not a hidden "Work" tab that forces extra taps to reach daily tools.
- Not a big admin menu on a phone.

## Constraints

- `docs/ORIGINAL_PLAN.md` wins on behavior. Sales, requests, transfers, shop
  stock, recipes, production, reports, prices, settings, audit and users all
  remain reachable for the roles allowed to use them.
- `docs/UI_OVERHAUL_GUIDE.md` wins on layout/components: phone bottom nav with
  icon + text labels, 48px targets, 64px bar with safe-area inset, sidebar from
  768px, sheets for secondary actions, sticky primary action, loading/empty/error
  states on every screen, all strings in `lib/copy.ts`, icons via `icons.ts`.
- Roles: `admin`, `worker`, `alimentation`. Non-admins never see ingredient unit
  cost or price editing; `alimentation` never sees recipe/batch cost sheets;
  profit/margin stays admin-only. Middleware must keep blocking direct URL access.
- API base `/api/v1`; decimals are JSON strings; Zod validation; thin routes;
  business rules in services; no business math in components.
- TypeScript strict, no `any`, no unused code. Tests first for pure/service code,
  `pnpm lint && pnpm typecheck && pnpm test` before commit.

## Approaches considered

**A — One screen per job (chosen).** Stock owns ingredient list, detail actions
and price editing. Bake owns recipes and batches. Shop owns sales entry,
requests, transfers and shop stock. More keeps only owner/account tools. Removes
the duplicate Sales screen, adds a rename endpoint, and redirects old URLs.
Trades a larger, multi-screen refactor for a genuinely coherent app.

**B — Slim what exists.** Delete the duplicate Sales page, add Rename to stock
detail, group the More sheet. Much smaller diff, but Prices remains a second
place to change an ingredient and the scattered feeling stays.

**C — Three tabs (Home, Work, More).** Smallest navigation but hides daily tools
behind extra taps and conflicts with the UI guide. Rejected.

## The design

### Navigation

Phone bottom bar, five short labelled tabs, in this order:

```
Home     Stock     Bake     Shop     More
 /       /stock  /production /shop    (sheet)
```

- Active tab = leaf pill + leaf text; inactive = muted ink. No new colors, no
  extra shadow beyond the current subtle one.
- Sidebar from 768px: narrow it from 256px to 208px (`md:w-52`, `md:ml-52`),
  grouped under plain headings "Bakery", "Shop", "Business", "Account". Show only
  nav items that role can open. Each group has at most three items.
- More sheet: at most four role-filtered rows in one short list:
  - admin: Reports, Audit, Users, Settings
  - worker: Sign out only
  - alimentation: Sign out only
  - Sign out calls `POST /auth/logout` and redirects to `/login`; it is not a link
    to `/settings`, which stays admin-only and keeps its middleware guard.
- Role tab sets:
  - admin: Home, Stock, Bake, Shop, More
  - worker: Home, Stock, Bake, Shop, More
  - alimentation: Home, Shop, More (no ingredient Stock tab; shop stock lives in
    Shop)
- Recipe, price and request links move into their job area instead of More.

### Stock

- `/stock` stays the ingredient list: search, All/Low/Price-missing chips, add
  button for admin, `StockLevelCard`s. Tap a card opens `/stock/[id]`.
- `/stock/[id]` becomes the single ingredient workspace:
  - top card: name, quantity in real units, status, unit cost for admin only,
    and a short movement history list;
  - admin action row: **Rename**, **Restock**, **Adjust**, **Wastage**, **Price** —
    each opens a bottom sheet on phone / dialog on desktop, with a live
    conversion line where relevant;
  - worker sees stock details read-only, with no action row and no unit cost.
    Alimentation has no ingredient Stock tab and `/stock` stays blocked in
    middleware; shop staff use the Shop area for finished goods.
- Rename calls a new admin-only `PATCH /ingredients/:id` with Zod body
  `{ name: string.min(1).max(100) }`, service `renameIngredient` doing a
  conflict-safe update. The 100-character cap matches the existing
  `varchar(100)` column, so no schema change; no movement row, because renaming
  is not a stock change. Duplicate names map to 409 `CONFLICT`.
- Price sheet calls the existing `PATCH /ingredients/:id/price`.
- Bulk price editing moves from `/prices` to `/stock/prices`. `/prices` becomes a
  redirect so old bookmarks keep working. The Stock header gets a small "All
  prices" link for admin.

### Bake

- `/production` is the batch history and the "Log a batch" entry point.
- `/production/new` keeps the four batch modes.
- `/recipes` and its editor stay at their URLs but are reached from Bake and from
  the batch screen, not from More. No recipe logic changes.

### Shop

- `/shop` becomes the sales entry screen: date, per-tier quantities with
  steppers, cash/momo/credit, live total and "Save sales". This is the old
  `/shop/sales` content, made the obvious default.
- The same screen ends with an **End of day** section, as the UI guide requires:
  counted cash and MoMo, variance from `GET /shop/reconcile/:date`, and
  unsold/leftover/wastage counts per tier. It submits `POST /shop/end-of-day`
  with `{ date, countedCashRwf, countedMomoRwf, reason?, rows: [{ tierId,
  unsoldUnits, leftoverUnits, wastageUnits }] }`. Admin and alimentation only;
  worker sees just the request/transfer strip and never calls shop APIs.
- A compact strip at the top of `/shop` links to Requests, Deliveries
  (transfers) and Shop stock. Those screens stay at their URLs.
- Delete `apps/web/src/app/sales/page.tsx`; `/sales` redirects to `/shop`.
  `/shop/sales` also redirects to `/shop`. Home quick actions and nav point to
  `/shop`.
- For worker, `/shop` shows the request/transfer strip but no sales form.
  For admin it shows everything; for alimentation it shows sales + shop tools.
- No revenue is ever shown for transfers or unsold stock.

### Home

- Admin: today's profit hero, four quick actions, Low stock / Price missing
  attention cards.
- Worker: batch and stock actions only. Alimentation: sales, requests, shop
  stock. Fix the current bug where every role fetches the admin-only
  `/reports/dashboard/today` and falls into a 403 error state.
- Slimmer layout: one 2-column action grid, no duplicate "View" tiles.

### Copy, metadata and safety

- Every new label goes into `lib/copy.ts` under `navigation` / `form` /
  `screens`. No inline user-facing strings in new components.
- Page titles keep the `<Screen> | INEMA BAKERY` pattern already in layout.
- Middleware: protect `/stock/prices` as admin, keep existing admin guards, keep
  `/sales`, `/shop/sales` and `/prices` redirects reachable without causing a
  login loop.
- If an API returns 403, show the existing "Ask the owner for access" error.

### Tests

- Web: role nav sets contain no `/sales` link; admin More has four rows; stock
  detail shows Rename/Price only for admin; Shop landing shows sales form for
  admin/alimentation and not worker; rename sheet submits the ingredient name.
- API: rename route happy path, 400 on empty name, 401 unauthenticated, 403 for
  worker and alimentation, and a duplicate-name conflict mapped to 409 if the
  DB enforces uniqueness.
- Existing unit/component suites keep passing.
- Manual: owner checks 360px and desktop after the servers reload.

## Decisions made by the builder (not owner choices)

- Sidebar narrows to 208px rather than removing it; guide still requires it.
- Admin More keeps exactly four links; role sheets can be shorter.
- Old URLs redirect rather than 404.
- Rename is admin-only and does not create a stock movement.
- Price editing for one ingredient lives in Stock; bulk editing lives at
  `/stock/prices`.
- Shop landing is the sales form itself, not another menu of menus, and it owns
  the required end-of-day reconciliation instead of omitting it.
- Non-admin More is a Sign out action, not a link to admin-only Settings.
- Alimentation has no ingredient Stock access; worker has read-only access.
- Rename validation caps at 100 characters to match the existing column.

## Left to the implementer

- Check whether `GET /stock/movements` supports an ingredient filter; add one if
  it does not, keeping the route thin and tested.
- Choose component boundaries and exact sheet markup using existing kit only.
- Update `docs/GAP_CLOSURE_GUIDE.md` / `docs/UI_OVERHAUL_GUIDE.md` handoff lines;
  do not tick Task 16 (DB/Docker/browser verification still blocked).
