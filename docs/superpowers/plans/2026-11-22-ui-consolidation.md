# UI Consolidation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the scattered screens into four coherent work areas (Stock, Bake, Shop, Home) with a smaller role-aware navigation, one ingredient workspace, an intuitive sales screen, and no duplicate pages.

**Architecture:** The web app stays a thin Next.js client that calls the Express API. Pure role/view-model helpers move into `apps/web/src/lib/` so they can be tested without a DOM; screens consume them. The only API change is an admin-only ingredient rename route. Old URLs become redirects so bookmarks keep working.

**Tech Stack:** TypeScript strict, Next.js App Router, Tailwind with existing tokens, lucide-react via `icons.ts`, Express + Drizzle + Zod, Vitest + supertest.

**Spec:** `docs/superpowers/specs/2026-11-22-ui-consolidation-design.md`

## Global Constraints

- Roles are `admin`, `worker`, `alimentation`; enforce in UI and API exactly as today.
- Non-`admin` roles never see ingredient cost, price editing or profit/margin. `alimentation` never sees recipe or batch costs.
- All strings live in `apps/web/src/lib/copy.ts`; sentence case; active verbs.
- Tokens only: `--flour`, `--surface`, `--ink`, `--ink-muted`, `--mist`, `--leaf`, `--leaf-soft`, `--wheat`, `--sky`, `--berry`, `--berry-soft`. Radii `rounded-xl`, `rounded-full`, `rounded-2xl` only. No new colors or shadows.
- Tap targets `min-h-12`; bottom bar `min-h-16` with safe-area inset; sidebar from 768px; icons only from `components/icons.ts`; icon-only buttons need `aria-label`.
- Prices nullable: render `price missing`, never `0`. No JS float math on money or quantities.
- Phone tab bar always shows icon + text. More is a sheet/dialog, not a page.
- Run `pnpm lint && pnpm typecheck && pnpm test` before each commit. Commit as `feat|fix|test|chore(scope): message`. Append one handoff line to `STATUS.md` and `docs/AGENT_COORDINATION.md` per task. Do not tick Task 16.
- Never point tests at live Aiven; `TEST_DATABASE_URL` is unset.

## Review Focus

1. **A worker or alimentation user opens an ingredient** → no cost, no rename/price/adjust/restock actions. Test: `getStockActions` in Task 3 and 403 route assertions in Task 1.
2. **A worker opens the Shop tab** → no sales form or end-of-day fields, only request/transfer links. Test: `getShopSections` / `canRecordSales` in Task 4.
3. **A name longer than 100 characters is submitted** → API rejects with 400 before hitting `varchar(100)`; a duplicate name maps to 409. Test: Task 1 route tests.
4. **An old bookmark (`/sales`, `/prices`, `/shop/sales`, `/more`) is opened** → redirect to the new home, never a blank or forbidden page. Test: Task 5 navigation assertions plus redirect files in Tasks 4–5.
5. **No sales were recorded and cash counts are empty** → end-of-day submits zero counts cleanly with no `NaN`/`Infinity`, and a transfer is never counted as revenue. Test: `buildEndOfDayPayload` in Task 4.

---

### Task 1: Admin-only ingredient rename API

**Files:**
- Modify: `apps/api/src/services/ingredients.ts`
- Modify: `apps/api/src/routes/ingredients.ts`
- Test: `apps/api/tests/ingredients.test.ts`

**Interfaces:**
- Consumes: `getIngredient(db, id)` from `services/ingredients.ts`; `errorHandler` maps thrown `{ code: "CONFLICT" }` to 409.
- Produces: `renameIngredient(db: Db, id: number, name: string): Promise<Ingredient>`; `PATCH /api/v1/ingredients/:id` with body `{ name: string }`.

- [ ] **Step 1: Write the failing service and route tests**

In `apps/api/tests/ingredients.test.ts`, add:

```ts
it("renames an ingredient without changing its stock or cost", async () => {
  const row = { id: 1, name: "Old", currentStock: "10", unitCostRwf: "2" };
  const db = {
    select: () => ({ from: () => ({ where: async () => [row] }) }),
    update: () => ({ set: (values: unknown) => ({ where: () => ({ returning: async () => [{ ...row, ...(values as object) }] }) }) })
  } as never;
  await expect(renameIngredient(db, 1, "New")).resolves.toMatchObject({ name: "New", currentStock: "10", unitCostRwf: "2" });
});
```

Add supertest cases using the `appFor`/`agentFor` pattern from `apps/api/tests/rbac.test.ts`: admin PATCH with `{ name: "New" }` returns 200; `{ name: "" }` and a 101-character name return 400; unauthenticated returns 401; worker and alimentation return 403; a thrown `{ code: "23505" }` from the DB maps to 409.

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm --filter @inema/api test -- tests/ingredients.test.ts`
Expected: FAIL — `renameIngredient` is not exported / route is 404.

- [ ] **Step 3: Implement the service and route**

Add `renameIngredient` to `apps/api/src/services/ingredients.ts`: call `getIngredient`, update only `name` and `updatedAt`, return the updated row. Catch database error code `23505` and rethrow `Object.assign(new Error("Ingredient name already in use"), { code: "CONFLICT" })`. Do not create a stock movement.

In `apps/api/src/routes/ingredients.ts`, define `renameSchema` with `body: { name: z.string().min(1).max(100) }`, `params: { id: z.coerce.number().int().positive() }`, empty query; register `router.patch("/:id", requireRole("admin"), validate(renameSchema), ...)` **before** `/:id/price` matching conflicts are resolved by Express specificity — register it after `/:id/price`.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm --filter @inema/api test -- tests/ingredients.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/services/ingredients.ts apps/api/src/routes/ingredients.ts apps/api/tests/ingredients.test.ts
git commit -m "feat(api): admin ingredient rename"
```

---

### Task 2: Smaller role-aware navigation

**Files:**
- Modify: `apps/web/src/components/app-shell.tsx`
- Modify: `apps/web/src/lib/copy.ts`
- Modify: `apps/web/tests/task12.test.ts`
- Test: `apps/web/tests/navigation.test.ts`

**Interfaces:**
- Consumes: `IconName` from `components/icons.ts`, `copy` from `lib/copy.ts`.
- Produces: `getRoleNavigation(role): { primary: NavigationItem[]; sections: Array<{ heading: string; items: NavigationItem[] }>; more: MoreRow[] }`, where `NavigationItem = { href: string; label: string; icon: IconName }` and `MoreRow = NavigationItem | { action: "signOut"; label: string; icon: IconName }`. Bottom bar uses `primary`; sidebar uses `sections`; More sheet uses `more`.

- [ ] **Step 1: Write the failing navigation tests**

In `apps/web/tests/navigation.test.ts`:

```ts
it("shows four short work tabs plus More for bakery roles", () => {
  for (const role of ["admin", "worker"] as const) {
    expect(getRoleNavigation(role).primary.map((item) => item.href)).toEqual(["/", "/stock", "/production", "/shop"]);
  }
});

it("gives alimentation only Home and Shop", () => {
  expect(getRoleNavigation("alimentation").primary.map((item) => item.href)).toEqual(["/", "/shop"]);
});

it("never links to the removed sales page or admin settings for staff", () => {
  const rows = (role: "admin" | "worker" | "alimentation") => {
    const nav = getRoleNavigation(role);
    return [...nav.primary, ...nav.sections.flatMap((section) => section.items), ...nav.more];
  };
  for (const role of ["admin", "worker", "alimentation"] as const) {
    expect(rows(role).some((row) => "href" in row && row.href === "/sales")).toBe(false);
  }
  expect(getRoleNavigation("worker").more).toEqual([{ action: "signOut", label: "Sign out", icon: "more" }]);
  expect(getRoleNavigation("admin").more.map((row) => row.label)).toEqual(["Reports", "Audit", "Users", "Settings"]);
});
```

Update `apps/web/tests/task12.test.ts`: worker assertions move from nav labels to the Bake section (`sections` contains `Recipes`), and `Prices` becomes `All prices` under the Stock/Business section.

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm --filter @inema/web test -- tests/navigation.test.ts tests/task12.test.ts`
Expected: FAIL — `sections` and `more` are undefined.

- [ ] **Step 3: Implement the navigation model and shell**

In `app-shell.tsx`, define the types and `getRoleNavigation` above with these exact values:
- primary admin/worker: `/` Home, `/stock` Stock, `/production` Bake, `/shop` Shop.
- primary alimentation: `/` Home, `/shop` Shop.
- sections admin: Bakery [Stock, Bake, Recipes `/recipes`], Shop [Shop, Requests `/requests`, Deliveries `/transfers`, Shop stock `/shop/stock`], Business [Reports `/reports`, All prices `/stock/prices`], Account [Settings `/settings`, Users `/users`, Audit `/audit`].
- sections worker: Bakery [Stock, Bake, Recipes], Shop [Requests, Deliveries].
- sections alimentation: Shop [Shop, Requests, Deliveries, Shop stock].
- more admin: Reports, Audit, Users, Settings (all `href` links). More worker/alimentation: one `signOut` row.

Render: phone bottom nav from `primary` only (keep five slots including the More button); sidebar `md:w-52`/`md:ml-52` with `sections` headings rendered as plain `<p>` labels, no ALL-CAPS; More sheet rows from `more`, with the sign-out row calling `apiFetch("/auth/logout", { method: "POST" })` then `window.location.assign("/login")`. Remove the `/more` link from the shell. Keep `PageHeader` and `StickyActionBar` unchanged.

Add all new labels to `copy.ts` under `navigation` (`deliveries`, `allPrices`, `signOut`, `shopStockHeading`) and reuse existing ones where possible.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm --filter @inema/web test -- tests/navigation.test.ts tests/task12.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/app-shell.tsx apps/web/src/lib/copy.ts apps/web/tests/navigation.test.ts apps/web/tests/task12.test.ts
git commit -m "feat(web): compact role-aware navigation"
```

---

### Task 3: One ingredient workspace in Stock

**Files:**
- Modify: `apps/web/src/app/stock/[id]/page.tsx`
- Create: `apps/web/src/lib/stock-actions.ts`
- Move: `apps/web/src/app/prices/page.tsx` → `apps/web/src/app/stock/prices/page.tsx`
- Create: `apps/web/src/app/prices/page.tsx` (redirect)
- Modify: `apps/web/src/lib/copy.ts`
- Test: `apps/web/tests/stock-workspace.test.ts`

**Interfaces:**
- Consumes: `PATCH /ingredients/:id` from Task 1; `PATCH /ingredients/:id/price`, `GET /stock/movements?ingredientId=`, existing stock POST routes.
- Produces: `getStockActions(role: PublicRole): Array<"rename" | "restock" | "adjust" | "wastage" | "price">`.

- [ ] **Step 1: Write the failing view-model tests**

In `apps/web/tests/stock-workspace.test.ts`:

```ts
it("gives admins every ingredient action", () => {
  expect(getStockActions("admin")).toEqual(["rename", "restock", "adjust", "wastage", "price"]);
});

it("gives other roles no ingredient actions", () => {
  expect(getStockActions("worker")).toEqual([]);
  expect(getStockActions("alimentation")).toEqual([]);
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm --filter @inema/web test -- tests/stock-workspace.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the view model and workspace screen**

Create `stock-actions.ts` with the exact two role outcomes above. In `stock/[id]/page.tsx`, render the existing top card, then the action row from `getStockActions(role)`; each action opens a `BottomSheet` (phone) / centered dialog (desktop) using the existing `useDisclosure` pattern:
- rename → `PATCH /ingredients/:id` with `{ name }`;
- price → `PATCH /ingredients/:id/price`, render `formatMoney(value, 4)` and `price missing` for null;
- restock/adjust/wastage → existing payloads, keep the live conversion hint and the admin-only cost fields.

Below the actions, render a read-only movement history from `GET /stock/movements?ingredientId=${id}` with date, type, qty delta, frozen unit cost and total for admin; workers see qty/type/date only. Add loading, empty and error/retry states.

Move the bulk price page to `app/stock/prices/page.tsx` unchanged in behavior. Replace the old `app/prices/page.tsx` with a server component that calls `redirect("/stock/prices")`. Add a small "All prices" link to the Stock page header for admin.

Add new labels under `copy.form` (`rename`, `price`, `movementHistory`, `nameTooLong`) to `copy.ts` and use them in the screen; reuse `copy.navigation.allPrices` from Task 2 for the header link.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm --filter @inema/web test -- tests/stock-workspace.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/stock-actions.ts apps/web/src/lib/copy.ts 'apps/web/src/app/stock/[id]/page.tsx' apps/web/src/app/stock/prices/page.tsx apps/web/src/app/prices/page.tsx apps/web/tests/stock-workspace.test.ts
git commit -m "feat(web): ingredient workspace in stock"
```

---

### Task 4: Shop screen with sales and end of day

**Files:**
- Move: `apps/web/src/app/shop/sales/page.tsx` → `apps/web/src/app/shop/page.tsx`
- Modify: `apps/web/src/app/shop/page.tsx`
- Create redirects: `apps/web/src/app/sales/page.tsx`, `apps/web/src/app/shop/sales/page.tsx`
- Create: `apps/web/src/lib/shop-workspace.ts`
- Modify: `apps/web/src/lib/copy.ts`
- Test: `apps/web/tests/shop-workspace.test.ts`

**Interfaces:**
- Consumes: `PUT /shop/sales/day/:date`, `GET /shop/reconcile/:date`, `POST /shop/end-of-day` from `apps/api/src/routes/shop.ts`.
- Produces: `getShopSections(role: PublicRole): Array<{ label: string; href: string }>`; `canRecordSales(role: PublicRole): boolean`; `buildEndOfDayPayload(date: string, countedCashRwf: string, countedMomoRwf: string, rows: Array<{ tierId: number; unsoldUnits: number; leftoverUnits: number; wastageUnits: number }>, reason?: string)` returning the exact JSON body for `POST /shop/end-of-day`.

- [ ] **Step 1: Write the failing view-model tests**

In `apps/web/tests/shop-workspace.test.ts`:

```ts
it("hides sales from workers but keeps requests and transfers", () => {
  expect(canRecordSales("worker")).toBe(false);
  expect(canRecordSales("admin")).toBe(true);
  expect(canRecordSales("alimentation")).toBe(true);
  expect(getShopSections("worker").map((section) => section.href)).toEqual(["/requests", "/transfers"]);
  expect(getShopSections("alimentation").map((section) => section.href)).toEqual(["/requests", "/transfers", "/shop/stock"]);
  expect(getShopSections("admin").map((section) => section.href)).toEqual(["/requests", "/transfers", "/shop/stock"]);
});

it("builds end-of-day rows with separate counts and no revenue", () => {
  expect(buildEndOfDayPayload("2026-11-22", "", "", [{ tierId: 11, unsoldUnits: 0, leftoverUnits: 2, wastageUnits: 0 }])).toEqual({
    date: "2026-11-22", countedCashRwf: "0", countedMomoRwf: "0",
    rows: [{ tierId: 11, unsoldUnits: 0, leftoverUnits: 2, wastageUnits: 0 }]
  });
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm --filter @inema/web test -- tests/shop-workspace.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the view model and Shop screen**

Create `shop-workspace.ts`. Empty cash/MoMo strings become `"0"`; never compute or send revenue in the end-of-day payload. Use `Decimal` only if arithmetic is needed for an expected-vs-counted display.

Move the sales page to `app/shop/page.tsx`. Keep its date picker, tier steppers, payment segmented control, live total and Save sales (API `PUT /shop/sales/day/:date`). Add a top strip of links from `getShopSections(role)`. Render the sales form only when `canRecordSales(role)` is true; workers get only the strip. Add the End of day section for admin/alimentation: counted cash, counted MoMo, reason, per-tier unsold/leftover/wastage inputs, expected-vs-counted variance from `GET /shop/reconcile/:date`, and a save button calling `buildEndOfDayPayload` then `POST /shop/end-of-day`. Keep entered values on failure. Add loading/empty/error states. Put `endOfDay`, `countedCash`, `countedMomo`, `unsold`, `leftover`, `wastage`, `variance` and `saveEndOfDay` under `copy.screens`; reuse `copy.navigation.deliveries` from Task 2.

Replace `app/sales/page.tsx` and `app/shop/sales/page.tsx` with server components that `redirect("/shop")`.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm --filter @inema/web test -- tests/shop-workspace.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/shop-workspace.ts apps/web/src/lib/copy.ts apps/web/src/app/shop/page.tsx apps/web/src/app/sales/page.tsx apps/web/src/app/shop/sales/page.tsx apps/web/tests/shop-workspace.test.ts
git commit -m "feat(web): shop sales and end-of-day workspace"
```

---

### Task 5: Home, middleware and dead-route cleanup

**Files:**
- Create: `apps/web/src/lib/home-actions.ts`
- Modify: `apps/web/src/app/page.tsx`
- Modify: `apps/web/src/middleware.ts`
- Replace: `apps/web/src/app/more/page.tsx` with a redirect
- Test: `apps/web/tests/home-actions.test.ts`
- Modify: `apps/web/tests/middleware.test.ts`

**Interfaces:**
- Consumes: `PublicRole` from `components/app-shell.tsx`.
- Produces: `getHomeActions(role: PublicRole): Array<{ label: string; href: string }>`; `shouldFetchProfit(role: PublicRole): boolean`.

- [ ] **Step 1: Write the failing tests**

In `apps/web/tests/home-actions.test.ts`:

```ts
it("links quick actions to the new work areas", () => {
  expect(getHomeActions("admin").map((action) => action.href)).toContain("/shop");
  expect(getHomeActions("worker").some((action) => action.href === "/sales")).toBe(false);
  expect(getHomeActions("alimentation").map((action) => action.href)).toContain("/requests");
});

it("fetches the admin-only profit summary only for admins", () => {
  expect(shouldFetchProfit("admin")).toBe(true);
  expect(shouldFetchProfit("worker")).toBe(false);
  expect(shouldFetchProfit("alimentation")).toBe(false);
});
```

Add a middleware test asserting `/stock/prices` redirects non-admins and `/sales` with a valid session returns 200 (the redirect happens in the page, not middleware).

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm --filter @inema/web test -- tests/home-actions.test.ts tests/middleware.test.ts`
Expected: FAIL — module not found / no `/stock/prices` guard.

- [ ] **Step 3: Implement home and guards**

Create `home-actions.ts` with: admin [Record sales `/shop`, Log a batch `/production/new`, Send request `/requests`, Restock `/stock/new`]; worker [Log a batch, Restock, Send request]; alimentation [Record sales `/shop`, Send request, Shop stock `/shop/stock`].

In `app/page.tsx`, use these actions, call `/reports/dashboard/today` only when `shouldFetchProfit(role)`, and keep one 2-column action grid plus Low stock and Price missing cards linking to `/stock` (where the Low chip is available) and `/stock/prices`.

In `middleware.ts`, add `/stock/prices` to the admin-only prefix check; leave `/sales`, `/shop/sales` and `/prices` unguarded so their pages can redirect. Replace `app/more/page.tsx` with a redirect to `/`.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm --filter @inema/web test -- tests/home-actions.test.ts tests/middleware.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/home-actions.ts apps/web/src/app/page.tsx apps/web/src/middleware.ts apps/web/src/app/more/page.tsx apps/web/tests/home-actions.test.ts apps/web/tests/middleware.test.ts
git commit -m "feat(web): simplify home and clean up old routes"
```

---

### Task 6: Responsive polish, docs and full verification

**Files:**
- Modify: `apps/web/src/app/globals.css` only if a token or safe-area rule is missing
- Modify: `STATUS.md`
- Modify: `docs/AGENT_COORDINATION.md`
- Modify: `docs/UI_OVERHAUL_GUIDE.md` handoff log
- Test: `apps/web/tests/copy.test.ts`

**Interfaces:**
- Consumes: all helpers from Tasks 2–5; `copy` from `lib/copy.ts`.

- [ ] **Step 1: Write a failing copy-complete test**

In `apps/web/tests/copy.test.ts`:

```ts
it("owns every new UI string", () => {
  expect(copy.appName).toBe("INEMA BAKERY");
  expect(copy.navigation.signOut).toBe("Sign out");
  expect(copy.navigation.deliveries).toBe("Deliveries");
  expect(copy.screens.endOfDay).toBe("End of day");
  expect(copy.form.rename).toBe("Rename");
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm --filter @inema/web test -- tests/copy.test.ts`
Expected: FAIL — keys missing.

- [ ] **Step 3: Add the missing copy keys and review responsiveness**

Add the keys above to `lib/copy.ts`. Verify by reading the rendered class usage (no browser available here): phone screens keep `pb-28`, sticky action bar sits above the 64px nav, safe-area inset is present, sidebar uses `md:w-52` with `md:ml-52`, cards are one column on phone and two from 768px, and no horizontal scroll classes were introduced. Do not add new colors, radii or shadows.

- [ ] **Step 4: Run the full verification**

Run: `pnpm lint && pnpm typecheck && pnpm test`
Expected: all three exit 0; no new skipped suites.

- [ ] **Step 5: Write handoffs and commit**

Append one line each to `STATUS.md`, `docs/AGENT_COORDINATION.md` and the `UI_OVERHAUL_GUIDE.md` handoff log describing the new navigation, one-place-per-job screens, rename API, redirects and remaining DB/Docker/browser blockers. Do not tick Task 16.

```bash
git add apps/web/src/lib/copy.ts apps/web/tests/copy.test.ts apps/web/src/app/globals.css STATUS.md docs/AGENT_COORDINATION.md docs/UI_OVERHAUL_GUIDE.md
git commit -m "chore(web): finish UI consolidation handoff"
```
