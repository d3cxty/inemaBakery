# UI_OVERHAUL_GUIDE.md — INEMA BAKERY mobile-first interface

> This is the **authoritative UI guide**. It tells the next AI exactly what to
> build, screen by screen, and how it must look and behave. It does not replace
> the behavior spec — it completes it.

## 0. Read order

1. `docs/ORIGINAL_PLAN.md` — what the app must do. Wins on behavior.
2. `docs/UI_OVERHAUL_GUIDE.md` — this file. Wins on UI structure, layout, components and visual details.
3. `docs/GAP_CLOSURE_GUIDE.md` — task order and TDD/verification rules. Tasks 12–14 are the UI tasks.
4. `AGENTS.md` — non-negotiables.
5. `docs/BUILD_GUIDE.md` section 11 — token values only (11.2), historical otherwise.

If two guides disagree about a UI decision, this file wins. If they disagree
about behavior, `ORIGINAL_PLAN.md` wins.

---

## 1. Intent

The current UI is scaffolding: a static home page, flat lists, a "More" route
that is not a sheet, dead buttons and no stock-level cards. The owner wants a
real shop-floor app for a bakery in Rwanda: a phone in one hand, a mixing bowl in
the other. It must be usable at 360px with a thumb, show stock status at a
glance, and give each role only the tools it needs.

**Goals**
- A proper mobile bottom tab bar and a real desktop sidebar.
- Card-based screens with clear stock levels, costs, warnings and actions.
- Every feature in `ORIGINAL_PLAN.md` reachable from the UI.
- No fake data, no dead buttons, no placeholder prose.

**Anti-goals**
- No generic SaaS dashboard kit: no identical rounded cards with soft grey
  shadows, no gradient washes, no ALL-CAPS eyebrows, no middle-dot meta strings.
- No ad-hoc colors, radii or spacing outside the tokens in section 2.
- No business math in components; no hardcoded prices or tiers.

---

## 2. Design system (fixed — do not invent)

Tokens already exist in `apps/web/src/app/globals.css`; use them exactly.

| Token | Value | Role |
|---|---|---|
| `--flour` | `#f6f7f2` | page background |
| `--surface` | `#ffffff` | card / sheet background |
| `--ink` | `#17211b` | primary text |
| `--ink-muted` | `#5b685f` | secondary text |
| `--mist` | `#dde3da` | borders, dividers, track |
| `--leaf` | `#1f5b3a` | primary action, healthy stock, brand |
| `--leaf-soft` | `#e3efe7` | active nav pill, positive surface |
| `--wheat` | `#f2b705` | profit / money hero accent, focus ring |
| `--sky` | `#1b8fcb` | informational badges |
| `--berry` | `#b3261e` | low stock, errors, danger |
| `--berry-soft` | `#fbe9e7` | warning surface |

- Fonts: `Bricolage_Grotesque` for headings and big numbers, `Figtree` for body.
- Radii: 12px (`rounded-xl`) for cards/inputs, 999px (`rounded-full`) for pills and chips, 16px (`rounded-2xl`) for sheets and the brand mark. No other radii.
- Elevation: shadow only on the bottom nav, sticky action bar and sheets. Cards use borders, not shadows.
- Motion: none except the skeleton pulse and sheet open/close; respect `prefers-reduced-motion`.
- Tap targets: every interactive element `min-h-12` (48px). Icon-only buttons need `aria-label`.
- Numbers: use `font-tabular` on every money, quantity, cost and percentage.
- Focus: 2px wheat outline plus a 1px ink halo on `:focus-visible`.

The memorable element of this app is the **stock-level card** in section 5: a
quiet white card with a single leaf/wheat/berry level bar. Spend visual weight
there and on the profit hero on Home; keep everything else disciplined.

---

## 3. Navigation (build this first)

### 3.1 Phone (360px) — bottom tab bar

`apps/web/src/components/app-shell.tsx` currently renders four links plus a
"More" route link. Replace the More link with a sheet trigger and make the tabs
role-aware.

```
+------------------------------------------+
|  Stock                      [Add]       |  <- PageHeader, sticky top
+------------------------------------------+
|  [ Search.......................... ]   |
|  ( All ) ( Low ) ( Price missing )       |
|  +------------------------------------+  |
|  | Ifarini            [OK]    42.5 kg |  |
|  | unit cost RWF 1,320 / kg  █████░░  |  |
|  +------------------------------------+  |
|  +------------------------------------+  |
|  | Amavuta       [Price missing] 3 kg |  |
|  | cost unknown           ██░░░░░░  |  |
|  +------------------------------------+  |
|                                          |
|  [ Save batch ]  <- sticky action bar    |
+------------------------------------------+
|  Home  Sales  Bake  Stock  More          |  <- fixed bottom nav, 64px
+------------------------------------------+
```

Rules:
- Five tabs: `Home /`, `Sales /sales`, `Bake /production`, `Stock /stock`, `More` (sheet).
- Each tab shows icon + text label always. Active tab = leaf pill background, leaf text; inactive = muted ink.
- Fixed to bottom, `min-h-16`, `pb-[env(safe-area-inset-bottom)]`, 1px mist top border, subtle shadow. Main content gets `pb-28` so the action bar never covers rows.
- `aria-current="page"` on the active tab; `<nav aria-label="Main navigation">`.
- The More button opens `BottomSheet` (phone) / centered dialog (desktop) listing the secondary routes for that role.

### 3.2 Desktop (768px and up)

- Fixed 256px sidebar with the wheat mark, `INEMA BAKERY` wordmark, and **all** primary + secondary nav items grouped under small plain-language headings ("Bakery", "Shop", "Business", "Account"). No ALL-CAPS.
- Same active pill treatment. Content area `md:ml-64` with a `max-w-5xl` inner column; forms `max-w-2xl`.
- Bottom nav and sticky action bar are hidden/static at `md` as today.

### 3.3 Role-aware menu

| Route | admin | worker | alimentation |
|---|---|---|---|
| Home, Sales, Bake, Stock | yes | yes (Stock read-only) | Sales + shop stock only |
| More → Recipes, Reports, Prices, Settings, Audit, Users | yes | Recipes only | no |
| More → Requests, Transfers | yes | Requests (fulfil) | Requests (create), Transfers (confirm) |

Never render a link the role cannot open. Hide cost/margin tiles for non-admin.

---

## 4. Shared component kit (extend `apps/web/src/components/ui.tsx`)

Keep existing names where they exist; change their behavior to match this guide.

| Component | Required behavior |
|---|---|
| `AppShell` | Role-aware nav, More sheet, safe areas, mobile wordmark in header. |
| `PageHeader` | Title, optional back, optional actions. Sticky at top on phone. |
| `StickyActionBar` | Fixed above bottom nav, safe-area inset, one primary action; static on desktop. |
| `BottomSheet` | Drawer on phone, centered dialog from 768px. Close with lucide `X` icon, Escape, backdrop click; trap focus and return it to the trigger. |
| `Toast` | Auto-dismiss after 4s, `role="status"`, supports a Retry action on failure. |
| `StockLevelCard` | New. Name, icon, status pill, quantity with unit, unit cost (or "price missing"), level bar, low/negative warning, tap to detail. |
| `StatusBadge` | Icon + text; statuses `ok`, `low`, `missing`, `incomplete`, `pending`. Never color alone. |
| `StatTile` | Small label above a tabular number; accent version uses leaf background and wheat number. |
| `Money` / `Qty` | Use `formatMoney`, `formatUnitCost`, `formatQuantity` only. Never raw `Number()`. |
| `QtyStepper` | 48px minus/plus, tabular value, tap-to-type input in the middle. |
| `InputRow` | New. Label above, `inputMode`, `autoComplete="off"`, helper text below via `aria-describedby`. |
| `SegmentedControl` | `role="radiogroup"` with `aria-checked` on options. |
| `FilterChips` | `aria-pressed`, wrap instead of horizontal scroll. |
| `SearchField` | Visible label or `aria-label`, `type="search"`, clear button. |
| `DateNav` | Previous/Next using a Kigali-safe date helper, plus a Today button. |
| `EmptyState` | Icon + sentence-case invitation + one action. |
| `ErrorState` | What happened + how to fix + Retry. |
| `Skeleton` | Matches the shape of the card it replaces. |

Update `format.ts` and `ui.tsx` types from `"g" | "ml" | "pc"` to the new bases
`"gram" | "piece" | "fraction" | "flat"` from `ORIGINAL_PLAN.md`. All money and
quantity formatting stays in `format.ts`.

---

## 5. Screen-by-screen requirements

Every screen: page title metadata `<Name> | INEMA BAKERY`, loading skeleton,
empty invitation, error with Retry, all strings from `copy.ts`, and real API data.

### 5.1 Login — `/login`
Phone field (`inputMode="tel"`, accepts `078...` and `+25078...`) and 4–6 digit PIN
(`inputMode="numeric"`, `autoComplete="off"`). Keep the numeric keypad and Enter-to-submit.
Show "Wrong PIN. Try again." on 401 and a rate-limit message on 429. No cost data.

### 5.2 Home — `/`
Hero: today's gross profit, 44px wheat tabular number on a leaf panel, with
revenue and production cost beneath. Below: two 2-column tile groups — quick
actions ("Log sales", "Log a batch", "Send request", "Restock") and attention lists
("Low stock", "Price missing") as tappable cards. Last 7 days revenue-vs-cost chart,
lazy-loaded. Role-gated: workers see batch actions, alimentation sees shop actions,
admins see profit. Empty and error states required.

### 5.3 Stock — `/stock`
Use `StockLevelCard` in a 1-column phone grid, 2-column at 768px. Each card:
ingredient name, status pill (`OK`, `Low`, `Negative`, `Price missing`),
quantity in base units, unit cost with 4 decimals, and a level bar comparing
current stock to the low threshold. Search + filter chips. Tap opens detail.
Floating "Add ingredient" action.

### 5.4 Stock detail — `/stock/[id]`
Top card: stock, unit cost, purchase unit and size, stock value. Level bar and
warning if low/negative. Buttons: Restock, Adjust, Wastage — each opens a sheet
with a live conversion line and new average-cost preview. Below: grouped movement
history with date, type, qty delta, frozen unit cost and total. Destructive
actions confirm in a sheet that states the effect. Admin-only cost fields.

### 5.5 Prices — `/prices`
Searchable cards per ingredient and per product tier. Each card shows purchase
size, current price, computed unit cost and an editable price input. Sticky bar
shows changed count and Save. Import CSV opens a sheet with preview of
matched/unmatched/changed rows before applying. Export button downloads CSV.
Admin only.

### 5.6 Recipes — `/recipes` and `/recipes/[id]`
Grouped by product. Each card shows recipe name, yield per tier, batch cost,
per-unit cost, margin (admin only) and `Complete` / `Incomplete cost` badge.
Detail shows items with input unit and converted base qty, overhead label
(Umuriro/Gas) and cost, per-tier yields, overrides, and an Edit action.

### 5.7 Recipe editor — `/recipes/new`, `/recipes/[id]/edit`
Two-column on desktop. Ingredient picker with live unit conversion, line costs,
duplicate guard, per-tier yields with names, overhead label/cost, and "More
options" per-line override. Sticky bar shows live total and margin (admin only).
Saving never mutates a recipe on a one-off batch.

### 5.8 Production — `/production`
Batch history cards: date, product, total units, cost, per-unit cost, cost
warning badge, and link to detail. Empty state invites the first batch.

### 5.9 New batch — `/production/new`
Four clearly labelled mode chips matching `ORIGINAL_PLAN.md` section 3:
1. **Default base batch** — one card per base recipe with its yield; one tap.
2. **Inline override** — same cards, expandable ingredient lines with steppers; a "Save as template" checkbox is unchecked by default.
3. **Custom batch** — ingredient picker, arbitrary lines and overhead.
4. **Reverse calculator** — target units input, computed scale, scaled qty and estimated cost preview; "Log batch" commits.

All modes: live cost preview from the API, low/negative stock warning banner that
does **not** disable Save, date field defaulting to today in Kigali, sticky action
bar, success toast "Batch saved".

### 5.10 Batch detail — `/production/[id]`
Cost breakdown card (lines + overhead), outputs per tier, stock movements created,
warnings shown at save time, and "Log another batch".

### 5.11 Requests — `/requests`
Shop staff: create request card (product, tier, quantity, notes) and a list with
status pills. Bakery staff: pending list with "Start" and "Mark fulfilled"
actions that link to a batch. Admin: all requests with filters. Status changes
confirm in a sheet.

### 5.12 Transfers — `/transfers`
Bakery creates transfer cards (product, tier, units, destination). Shop sees
incoming transfers with a Confirm receipt action; stock becomes visible only
after confirmation. Transfer cards must never display revenue.

### 5.13 Shop sales — `/shop/sales`
Date navigator, one row/card per product tier, `QtyStepper` for units, payment
method segmented control (cash/momo/credit), per-method subtotals, total revenue,
Save day. End-of-day section: counted cash and MoMo, variance, unsold/leftover and
wastage counts. Success toast states total. Failed save keeps entered values.

### 5.14 Shop stock — `/shop/stock`
Cards per product/tier: units sent, sold, unsold/wasted, balance. No ingredient
costs, no profit, no margin. Wastage entry opens a sheet.

### 5.15 Reports — `/reports`
Period control (Day/Week/Month/Custom) + DateNav. Profit hero using the same
visual language as Home. Six stat tiles: revenue, production cost, wastage impact,
gross profit, gross margin %, cost-to-revenue %. Zero revenue renders `N/A`.
Per-tier cards with margin, revenue-vs-cost chart, ingredient cost-share list
(highlight Ifarini, Amavuta, Prestyl, Amagi, Inyama), low-stock and
incomplete-cost banners linking to the right screen, and CSV/JSON export buttons.
Admin only.

### 5.16 Settings — `/settings`
Default low-stock threshold, download all data CSV, app version, log out. Admin
also gets user management: list, add, role select, activation toggle, PIN reset.
Danger actions confirm in a sheet.

### 5.17 Audit — `/audit`
Admin-only filterable list of who did what, when, with actor, action and entity.
Read-only; no delete button.

### 5.18 More sheet
Secondary navigation from section 3.3, rendered as a sheet on phones and a
dialog on desktop, with icon + text rows and role filtering.

---

## 6. Role and data safety rules for every screen

- `alimentation`: never render `unitCostRwf`, `unit_cost_at_move_rwf`, `totalCostRwf`, `grossProfit`, `marginPct`, `productionCost` or any recipe cost sheet.
- `worker`: may see recipe and batch line costs if Q4 in `ORIGINAL_PLAN.md` allows it; otherwise hide until answered. Never sees profit reports or price tiers.
- Only `admin` may edit prices, unit costs, users, settings and audit views.
- If the API returns 403, show an error state with "Ask the owner for access", not a blank page.
- Never compute money with JS `Number()` in a component. Call the API or `format.ts`.
- A transfer is not revenue. Unsold value is never added to realized revenue.

---

## 7. Work order for the AI

Do these in order, one commit each, with a failing test first and `pnpm check` after:

1. **Nav + shell** — section 3, role-aware, safe areas, More sheet.
2. **Component kit + formatters** — section 4, including `StockLevelCard` and new base units.
3. **Login + role guard** — section 5.1 and middleware.
4. **Stock list/detail + movement sheets** — sections 5.3–5.4.
5. **Recipes + recipe editor** — sections 5.6–5.7.
6. **Production four modes + detail** — sections 5.8–5.10.
7. **Requests + transfers** — sections 5.11–5.12.
8. **Shop sales + shop stock + reconciliation** — sections 5.13–5.14.
9. **Home + Reports + charts** — sections 5.2 and 5.15.
10. **Prices, Settings, Audit, More sheet** — sections 5.5, 5.16–5.18.
11. **PWA + metadata + final 360px/1024px pass** — manifest, icons, titles, no horizontal scroll.

---

## 8. Definition of done

- [ ] Every screen in section 5 exists, loads real data, and has loading/empty/error states.
- [ ] Bottom nav works at 360px with 48px targets, safe-area padding and active states; sidebar at 768px.
- [ ] Stock cards show level, status, unit cost and price-missing without ambiguity.
- [ ] All four batch modes work; low stock warns but never disables logging.
- [ ] Transfers never appear as revenue; unsold never appears as sales.
- [ ] Role-hidden data never appears in the DOM or API response for that role.
- [ ] All strings in `copy.ts`; all icons via `icons.tsx`; tokens only.
- [ ] `pnpm check` passes; component tests cover the Review Focus cases in `GAP_CLOSURE_GUIDE.md`.
- [ ] Screenshots checked at 360px and 1024px; no horizontal scroll.

## 9. Handoff log

Append one line per task: `date | tool | task | notes`.

2026-11-22 | OpenCode | docs | Created this UI guide after inspecting the current shell, tokens, components, formatters and screens. It supplements GAP_CLOSURE_GUIDE tasks 12–14 and wins on all UI decisions.
2026-11-22 | OpenCode | UI consolidation Tasks 1-6 | Navigation reduced to five role-aware tabs (Home/Stock/Bake/Shop/More) with grouped sidebar and Sign-out-only staff sheet; one screen per job with Stock ingredient workspace (rename via new admin PATCH /ingredients/:id, prices moved to /stock/prices), Bake owning batches/recipes, Shop owning sales plus end-of-day reconciliation; /sales, /shop/sales, /prices and /more redirect to their new homes. Verified pnpm lint/typecheck/test pass (97 passed, 7 skipped). Responsive review passed by class inspection: pb-28 + safe-area + bottom-16 bar, md:w-52 sidebar with md:ml-52, single-column phone cards, no horizontal-scroll classes. Blockers kept open: no TEST_DATABASE_URL (DB suites skipped, never point at live Aiven), broken 0002 migration on fresh DBs, Docker/headless browser unavailable so owner must confirm 360px/1024px visually. GAP_CLOSURE_GUIDE Task 16 not ticked.
2026-11-22 | OpenCode | Review fixes | Critical money fix: restock now forwards the price the admin typed instead of the stored one, so frozen movement costs and weighted averages stay correct; covered by RED->GREEN helper tests. Empty counted cash/MoMo now mean zero (no misleading error), reconciliation refreshes after Save sales, and Retry reruns the load. Added sentence-case movement labels, conditional price-missing hint, 4s Toast auto-dismiss, and role-safe rendering regression tests; removed stale /sales layout metadata. pnpm lint/typecheck/test pass (103 passed, 7 skipped). Owner visual checks at 360px/1024px and DB/Docker gaps remain open; Task 16 unticked.
2026-11-22 | OpenCode | Workflow task 1 delivery helper | Added pure deriveDeliveryStatus from existing transfers; no new batch column or migration. Full gate green; Task 16 unticked.
2026-11-22 | OpenCode | Workflow task 2 litre/ml units | Litre and ml resolve to gram-equivalent base quantities (1 L = 1,000 g; 1 ml = 1 g), preserving the base-unit and frozen-ledger rules. Full gate green; Task 16 unticked.
2026-11-22 | OpenCode | Workflow task 3 batch API | Batch list/detail now derive outputs and attach delivery status plus transfer details from shop_transfers. Full gate green; Task 16 unticked.
2026-11-22 | OpenCode | Workflow task 4 batch delivery UI | Bake shows delivery state and gives admin/worker a capped Send to shop sheet with the no-revenue reminder and refetch after save. Full gate green; Task 16 unticked.
2026-11-22 | OpenCode | Workflow task 5 request API | Requests carry product/tier names, fulfilled batch and delivery status; alimentation is scoped to its own requests and fulfilled-without-batch fails validation. Full gate green; Task 16 unticked.
2026-11-22 | OpenCode | Workflow task 6 requests UI | Requests screen uses name pickers, plain statuses, a required batch picker for fulfilment and role-gated actions; worker home no longer links there. Full gate green; Task 16 unticked.
2026-11-22 | OpenCode | Workflow task 7 transfer labels | Transfers expose tier/product names via batched lookups and the UI drops raw tier IDs; shop stock now reads the API's real balance fields. Full gate green; Task 16 unticked.
2026-11-22 | OpenCode | Workflow task 8 users API | Admin-only /users and /audit routers hash PINs, hide pin hashes, audit every mutation and return clear 409 conflicts; full gate green with DB integration still skipped. Task 16 unticked.
2026-11-22 | OpenCode | Workflow task 9 users screen | Admin Users workspace now creates, edits roles, activates/deactivates, resets PINs and deletes with confirmation, refetching users and audit after each change. Full gate green; Task 16 unticked.
2026-11-22 | OpenCode | Workflow task 10 purchase units | Admin PATCH /ingredients/:id recomputes base unit/cost from the stored price without touching stock; Stock detail has a Unit sheet with live conversion and frozen-cost note. Full gate green; Task 16 unticked.
2026-11-22 | OpenCode | Review fixes | Moved the remaining hardcoded bakery, batch-detail and request labels into lib/copy.ts, and reused the shared remainingUnits helper for the send-to-shop availability line. Full gate green; Task 16 unticked.
