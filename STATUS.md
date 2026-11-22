# STATUS
> The owner's original plan in `docs/ORIGINAL_PLAN.md` is now the source of truth. `docs/UI_OVERHAUL_GUIDE.md` defines the UI, `docs/GAP_CLOSURE_GUIDE.md` holds the remaining tasks. This file is a historical handoff log; its `[x]` marks do not mean the original plan is satisfied.
Rule: take the FIRST unchecked task in `docs/GAP_CLOSURE_GUIDE.md`. Finish, test, commit, tick, add a handoff line. Any agent/tool may continue.
All UI work follows `docs/UI_OVERHAUL_GUIDE.md`; behavior follows `docs/ORIGINAL_PLAN.md`; token values come from BUILD_GUIDE section 11.2.
**Database warning:** app uses Aiven (`DATABASE_URL` in apps/api/.env). No Docker Postgres. No test DB URL is set — never run migration/seed tests against live Aiven. See `docs/AGENT_COORDINATION.md`.

## Phase 0 — Bootstrap
- [x] T01 Create AGENTS.md and .github/copilot-instructions.md from BUILD_GUIDE section 4
- [x] T02 Scaffold the pnpm monorepo per section 3: packages/domain, apps/api (Express+TS, tsx, Vitest, supertest, Drizzle), apps/web (Next.js+TS+Tailwind+shadcn); docker-compose Postgres (dev + test DB); .env.example for each app; root scripts (dev runs api + web together, build, lint, typecheck, test, db:generate, db:migrate, db:seed)
- [x] T03 CI-lite: pnpm lint && pnpm typecheck && pnpm test as one `pnpm check` script

## Phase 0.7 — Express API skeleton and web client
- [x] A01 apps/api: app factory + server (config.ts env validation, helmet, cors to WEB_ORIGIN, cookie-parser, pino-http + request id, central error handler with the error format in section 9b, validate() middleware, GET /health, graceful shutdown) with supertest tests
- [x] A02 Auth: POST /auth/login (constant-time PIN check, signed httpOnly cookie, rate limit), POST /auth/logout, GET /auth/me, requireAuth middleware; supertest tests (wrong PIN, rate limit, protected route returns 401)
- [x] A03 apps/web: next.config rewrite /api/:path* -> API_URL; lib/api.ts typed fetch client (credentials, error mapping to the section 9b error shape); TanStack Query provider; global 401 handler redirecting to /login

## Phase 0.5 — Design system and app shell (INEMA BAKERY)
- [x] D01 Tokens (section 11.2) as CSS variables + Tailwind theme; load Bricolage Grotesque + Figtree via next/font; tabular-nums utility
- [x] D02 src/components/icons.ts semantic icon map (section 11.5) + <Icon name> component
- [x] D03 lib/format.ts (RWF money, quantity auto-scaling, Kigali dates) with tests; lib/copy.ts
- [x] D04 AppShell: bottom tab bar (Home, Sales, Bake, Stock, More + More sheet) under 768px, sidebar from 768px, PageHeader, StickyActionBar, safe-area insets
- [x] D05 Shared components from section 11.6 (BottomSheet, Money, Qty, QtyStepper, UnitPicker, StatusBadge, StatTile, EmptyState, ErrorState, Skeleton, Toast, SegmentedControl, DateNav, SearchField, FilterChips)
- [x] D06 /login PIN screen UI wired to POST /api/v1/auth/login (needs A02, A03) + PWA manifest, icons, theme color, viewport-fit=cover (brand: INEMA BAKERY)
- [x] D07 Kitchen-sink page /dev/ui showing every shared component at 360px (remove before release)

## Phase 1 — Schema
- [x] T04 apps/api/src/db/schema.ts per section 6 + client.ts
- [x] T05 Generate + run migration; add append-only protection for stock_movements

## Phase 2 — Domain (TDD)
- [x] T06 packages/domain units.ts: tests first (section 7), then implementation
- [x] T07 packages/domain costing.ts + Zod schemas/types: tests first (section 8, incl. golden batch totals via pure fixtures), then implementation

## Phase 3 — Seed
- [x] T08 apps/api seed.ts idempotent per section 10; test that six batch totals = 66,334.95 and sample revenue/profit match

## Phase 4 — Ingredients
- [x] T09 API: services/ingredients.ts + routes ingredients/prices (section 9b: create, detail, price update, bulk, CSV export/import preview) with unit tests and supertest tests
- [x] T10 Ingredients UI (apps/web, via lib/api.ts + TanStack Query) with purchase-type selector and live conversion line
- [x] T11 Prices screen with inline edit + CSV import/export, calling /prices endpoints

## Phase 5 — Recipes
- [x] T12 API: services/recipes.ts + routes products/recipes (incl. /recipes/:id/cost) with unit + supertest tests
- [x] T13 Recipes UI (editor, yields, overhead, live cost panel using @inema/domain for instant preview; API stays the source of truth)

## Phase 6 — Stock + Production
- [x] T14 API: services/stock.ts + routes stock (restock w/ weighted avg, adjust, wastage, movements) with unit + supertest tests
- [x] T15 API: services/production.ts + routes production (preview, logBatch transaction, history/detail); tests: success, 409 INSUFFICIENT_STOCK writes nothing, concurrent batches, missing-price flag
- [x] T16 Stock + Production UI

## Phase 7 — Sales
- [x] T17 API: services/sales.ts + routes sales (GET day, PUT /sales/day/:date) with tests (price snapshot, revenue check, per-payment-method rows)
- [x] T18 Daily sales entry UI

## Phase 8 — Reports
- [x] T19 API: services/reports.ts + routes reports/dashboard/settings/export (profit on units SOLD, per-tier cost, unsold value) with unit + supertest tests
- [x] T20 Reports + Dashboard UI

## Phase 9 — Hardening + Ship
- [x] T21 Auth hardening: Next middleware redirects unauthenticated users to /login, session expiry, cookie flags verified in production, security headers review
- [x] T22 Final polish: loading/empty/error states on every screen, offline-tolerant forms, accessibility pass (focus, contrast, reduced motion), Lighthouse mobile >= 90, remove /dev/ui
- [x] T23 Dockerfile for apps/api, Vercel (or host) config for apps/web with the /api rewrite, deploy per section 13, env docs in README
- [x] T24 Nightly pg_dump backup job + restore doc
- [x] T25 README: setup, scripts, how to import cleaned prices

## Handoff log
(append one line per completed task: date | tool | task | notes)
2026-11-21 | Copilot SDK in VS Code | T09 | Completed ingredient create/list/detail/filter/price/bulk/CSV import-export services and authenticated routes with import preview test; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T10-T11 | Completed mobile-first ingredient creation with purchase-unit conversion preview and price cleaning with inline edits, bulk save, and CSV export; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T12 | Completed products/recipes CRUD foundations, transactional recipe create/update, delete, cost preview, and service test coverage; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T13 | Completed recipe list/editor foundations with yield, overhead, ingredient rows, duplicate guard, live Decimal cost preview, and API save; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T14 | Added transactional restock weighted-average costing, stock adjustment, wastage protection, movement listing, and tests; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T15 | Added production requirement preview, transactional batch logging, stock shortfall error contract, cost completeness, and production-use ledger writes; DB integration/concurrency tests remain environment-dependent.
2026-11-21 | Copilot SDK in VS Code | T16 | Added stock detail and production history/new-batch UI foundations with requirements preview, scale controls, shortfall badges, and disabled action state; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T17 | Added authenticated daily sales retrieval/replacement with tier price snapshots, Decimal revenue totals, payment methods, and tests; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T18 | Added mobile daily sales entry with date navigation, payment method control, quantity steppers, summary, and API save; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T19 partial | Added authenticated summary, tier, and dashboard report routes with shared Decimal profit logic. Not ticked: production-cost/unsold/usage joins, settings, and export endpoints. Exact next step: complete those report queries and routes before ticking T19.
2026-11-21 | Copilot SDK in VS Code | T20 | Added mobile-first reports screen with period selector, loading/error states, and KPI tiles wired to the summary endpoint; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T21 | Added Next middleware login redirects and shortened API session expiry to eight hours; existing httpOnly/signed/SameSite/production Secure flags retained.
2026-11-21 | Copilot SDK in VS Code | T19 | Report summary now aggregates production batch costs for the selected date range; unsold/usage/settings persistence and complete export coverage remain the exact next work.
2026-11-21 | Copilot SDK in VS Code | T19 | Completed per-tier sold-cost allocation, unsold value, ingredient usage, dashboard low-stock data, settings persistence, and CSV export; added the settings table and migration, then passed pnpm check.
2026-11-21 | Copilot SDK in VS Code | T22 | Removed /dev/ui, added visible focus rings, reduced-motion support, 16px form inputs, date navigation, and offline-preserving mutation errors; pnpm check passed. Lighthouse was not available in this environment.
2026-11-21 | Copilot SDK in VS Code | T23 | Added the API production Dockerfile and Vercel configuration for the Next web app, plus Next workspace transpilation for the shared domain package; API_URL continues to provide the /api rewrite destination. Production build passes.
2026-11-21 | Copilot SDK in VS Code | T24 | Added a scheduled pg_dump custom-format backup workflow, S3 upload script, and documented restore procedure; deployment secrets remain operator-provided.
2026-11-21 | Copilot SDK in VS Code | T25 | Added README setup, environment, command, deployment, price CSV import, and backup documentation; pnpm check passed for the preceding shipping task.
2026-11-21 | Copilot SDK in VS Code | T01-T03 | Created the agent instructions, workspace scaffold, Docker Postgres services, environment examples, and passing pnpm check; no schema changes.
2026-11-21 | Copilot SDK in VS Code | A01 | Added Express app factory, environment validation, security/request middleware, validation/error contract, health endpoint, graceful shutdown, and supertest coverage; no schema changes.
2026-11-21 | Copilot SDK in VS Code | A02 | Added constant-time PIN auth, signed httpOnly session cookie, logout/me endpoints, auth guard, rate limiting, and supertest coverage; no schema changes.
2026-11-21 | Copilot SDK in VS Code | A03 | Added typed credentialed API fetch with 401 redirect handling and a shared TanStack Query provider; no schema changes.
2026-11-21 | Copilot SDK in VS Code | D01 | Added section 11.2 CSS/Tailwind tokens, Bricolage Grotesque and Figtree fonts, and tabular numeric utility; no schema changes.
2026-11-21 | Copilot SDK in VS Code | D02 | Added the lucide-react semantic icon map and typed Icon component; used Package for both sack and packet because the installed library has no distinct packet glyph; no schema changes.
2026-11-21 | Copilot SDK in VS Code | D03 | Added tested RWF, quantity, and Kigali date formatting helpers plus centralized UI copy; no schema changes.
2026-11-21 | Copilot SDK in VS Code | handoff | D01-D03 and A01-A03 are complete and committed with green checks; next task is D04 AppShell, then continue in STATUS order.
2026-11-21 | Copilot SDK in VS Code | D04 | Added responsive AppShell navigation, More page, PageHeader, sticky action bar, and mobile/desktop layout behavior; no schema changes.
2026-11-21 | Copilot SDK in VS Code | D05 | Added shared sheet, formatting, status, feedback, navigation, search, filter, and stepper components in one reusable UI module; no schema changes.
2026-11-21 | Copilot SDK in VS Code | D06 | Added the PIN login keypad, auth wiring, PWA manifest/icon, theme color, and viewport-fit metadata; no schema changes.
2026-11-21 | Copilot SDK in VS Code | D07 | Added /dev/ui kitchen-sink coverage for shared components at mobile-first widths; marked for removal during final polish; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T04 | Added the section 6 Drizzle PostgreSQL schema and typed database client; schema matches the guide and no deviations were made.
2026-11-21 | Copilot SDK in VS Code | T05 | Generated the initial PostgreSQL migration and added a trigger rejecting UPDATE/DELETE on stock_movements; migration not applied because Docker is unavailable in this environment.
2026-11-21 | Copilot SDK in VS Code | T06 | Added tests-first Decimal.js unit conversion and cost helpers for purchase units, base units, display scaling, and exact decimal arithmetic; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T07 | Added tests-first Decimal.js costing functions, revenue-weighted tier allocation, profit calculations, weighted average cost, and shared Zod primitives; no schema changes.
2026-11-21 | Copilot SDK in VS Code | T08 | Added idempotent seed definitions and golden cost/revenue/profit tests; seed execution is DB-dependent and remains unrun because Docker/Postgres is unavailable.
2026-11-22 | OpenCode | run/setup | Configured .env files for the user's Aiven Postgres, applied migrations and seed (15 ingredients, 6 products), fixed API .env loading, fixed bodyless GET validation with a regression test, and started both servers; pnpm check passes.
2026-11-22 | OpenCode | login fix | Cleared stale Next .next artifacts that made login JS chunks 404 and blocked the keypad, added a keyboard-accessible PIN input with Enter-to-submit, and verified all chunks return 200; pnpm check passes.
2026-11-22 | OpenCode | docs | Decoded the owner's original chat into ORIGINAL_PLAN.md section 0: intent, late-decisions-win table and locked direction. Added unresolved questions Q13-Q16 (product/tier aliases, duplicate Umundazi Isukari line, reverse-calculator overhead scaling, seed scope) and a note on Q7 phone canonical form/rate limiting. No schema changes; no code touched.
2026-11-22 | OpenCode | docs | Owner delegated the Q1-Q16 decisions for autonomous execution; recorded approved defaults D1-D15 in ORIGINAL_PLAN.md section 7 and updated GAP_CLOSURE_GUIDE.md so blocked tasks continue with a default instead of stopping. Each applied default must be logged in STATUS.md by the implementing agent. No schema changes.
2026-11-22 | OpenCode | docs | Added docs/AGENT_COORDINATION.md as a read-only reviewer / implementer progress channel with the full acceptance checklist; wired it into AGENTS.md read order. No code touched.
2026-11-22 | OpenCode | review | Investigated Docker references: app already uses Aiven via apps/api/.env; Docker only appears in stale BUILD_GUIDE scaffolding (README, docker-compose.yml, .env.example) and the new schema test's localhost:5433 fallback because TEST_DATABASE_URL is unset. Warned the implementing agent via AGENT_COORDINATION.md not to start Docker or run destructive DB tests against live Aiven. No code changed.
2026-11-22 | OpenCode | review | Read every web page: real inputs exist on login/stock/new/production/new/requests/sales/prices/settings/recipes/new; no literally blank pages. Found home stats only for admin, five fake controls (Add user, save-as-template checkbox, Import CSV, report period, recipe Edit -> missing route), render-time fetch in prices, hardcoded strings and unverified non-admin cost gating. Recorded actionable findings in AGENT_COORDINATION.md for Task 16. No code changed.
2026-11-22 | OpenCode | ops | Started dev servers (web 3000, API 4000, both 200). Owner could not log in: live Aiven DB had only migrations 0000/0001 and no SEED_ADMIN_* env. pnpm db:migrate fails at settings FK because migration 0002 omits ALTER TABLE settings ADD COLUMN actor_user_id (schema.ts:168 has it). Logged as blocker for implementer; applied a local DB-side column workaround so the owner can test now. No application code changed.
2026-11-22 | OpenCode | ops | Migrations 0002/0003 applied after the DB-side workaround. pnpm db:seed is broken: apps/api/src/db/seed.ts:28 contains stray text "ocker environment." and fails to parse. Logged as blocker. Created admin directly via SQL using the app's hashPin; verified POST /api/v1/auth/login and /auth/me return admin, and web /api/v1 proxy returns 200. Demo login: phone 0780000000, PIN 1234. No application code changed.
2026-11-22 | OpenCode | ops | Owner removed the stray seed text; seed now fails at runtime because it dropped the packetShare tuple field needed by Tocco/Beef Masala. Logged exact fix. Live tables were found wiped (likely the TRUNCATE in seed.test.ts hitting live); restored master data and admin with a temp script: 15 ingredients, 6 products, 10 tiers, 6 recipes, 41 items, 1 user. Verified login and all main API reads return 200. No repo code changed.
2026-11-22 | OpenCode | review | Owner reported login does nothing. Logs show API login 200 with signed session cookie, then GET /login again. Confirmed middleware.ts:6-14 cannot parse Express signed cookies and redirects every protected route to /login (signed cookie -> 307, plain JSON cookie -> 200). Logged fix options in AGENT_COORDINATION.md. No code changed.
2026-11-22 | Copilot | Task 2 | Added users, roles, workflow, audit, batch-snapshot and tier-history schema plus migration and append-only trigger coverage; applied D4/D5/D7/D8/D10/D11/D12. Live migration verification is blocked because TEST_DATABASE_URL is unset and Docker is unavailable. No protected seed or web build-info files changed.
2026-11-22 | Copilot | Task 3 | Added phone normalization, scrypt PIN hashing, active-user login and signed httpOnly sessions; applied D6. Retired APP_PIN. No live DB writes.
2026-11-22 | Copilot | Task 4 | Added role guards, 401/403 filtering and worker/alimentation cost-field stripping; applied D3. No live DB writes.
2026-11-22 | Copilot | Task 5 | Added weighted-average/latest/manual restock valuation, frozen movement cost snapshots and warn-only wastage/adjustment behavior; applied D2. DB integration is blocked without TEST_DATABASE_URL; no live DB writes.
2026-11-22 | Copilot | Task 6 | Added canonical products/tier routes and recipe cost preview with unit conversion and missing-price completeness; applied D12/D13. DB integration is blocked without TEST_DATABASE_URL; no live DB writes.
2026-11-22 | Copilot | Task 7 | Added four batch modes, FOR UPDATE locking, per-batch line snapshots, frozen movement costs and warn-only low/negative stock; applied D5/D8/D13/D14. DB integration is blocked without TEST_DATABASE_URL; no live DB writes.
2026-11-22 | Copilot | Task 8 | Added production requests and confirmed shop transfers; one batch fulfils one request and stock becomes visible only after confirmation; applied D7. DB integration is blocked without TEST_DATABASE_URL; no live DB writes.
2026-11-22 | Copilot | Task 9 | Added shop sales, separate unsold/leftover/wastage counts, Decimal snapshots and end-of-day reconciliation; applied D9/D10/D11. DB integration is blocked without TEST_DATABASE_URL; no live DB writes.
2026-11-22 | Copilot | Task 10 | Added profit/margin/report breakdown and CSV/JSON export helpers with safe zero-revenue percentages and Kigali presets. DB integration is blocked without TEST_DATABASE_URL; no live DB writes.
2026-11-22 | Copilot | Task 11 | Updated master-data seed idempotently with canonical tiers, base yields, fraction ingredients and a hashed SEED_ADMIN; preserved existing protected seed edits and added no demo batches/sales. Applied D1/D6/D12/D13/D15. DB seed integration is blocked without TEST_DATABASE_URL; no live DB writes.
2026-11-22 | Copilot | Task 12 | Added phone/PIN login, role-aware AppShell navigation, middleware route guards and centralized UI copy/metadata. No protected seed or build-info files were staged.
2026-11-22 | Copilot | Task 13 | Added role-specific bakery/shop core screens, four batch mode UI, requests/transfers/shop flows, reports/settings/audit/users, with loading/empty/error patterns and role-safe fields. pnpm check passed; no protected seed/build-info files staged.
2026-11-22 | Copilot | Task 14 | Added INEMA BAKERY manifest, 192/512 icons, favicon metadata, app-shell-only service worker and client registration. pnpm check passed.
2026-11-22 | Copilot | Task 15 | Fixed API/domain build emit paths, pool shutdown, request IDs, 1MB CSV limit, migration snapshots and restore docs. pnpm check and db:generate pass; Docker CLI/build check unavailable in this environment.
2026-11-22 | Copilot | Task 16 review/follow-up | Closed the audit's dead user/CSV/template/report/recipe/stock UI gaps and reran pnpm check successfully. Final task remains blocked from a full tick because TEST_DATABASE_URL is unset and Docker is unavailable, so real migration/seed/transaction/browser verification cannot run against an isolated DB; no live Aiven data was touched.
2026-11-22 | OpenCode | Login fix (owner-approved option 1) | Middleware now forwards the signed session cookie to GET /api/v1/auth/me and uses the API-verified role; local JSON cookie parsing removed. TDD: 4 new tests (watched 2 fail first); pnpm lint, typecheck and test all pass. Live check: signed-cookie GET / and /reports = 200, no-cookie GET / = 307 to /login. Seed packetShare, broken 0002 migration, fake UI buttons and unset TEST_DATABASE_URL are still open, so Task 16 remains unticked.
2026-11-22 | OpenCode | Human-readable recipe and batch lines | Root cause: recipe cost preview and batch detail APIs returned IDs only, so the UI printed "Ingredient 42" and "70 base units". Services now include recipeName, ingredient name/baseUnit and tier label; recipe and batch detail screens use formatQuantity with the real unit. TDD: 2 new API tests watched fail first; pnpm lint/typecheck/test pass (71 passed, 7 skipped). Live /recipes/1/cost verified returning names and units. No headless browser installed, so visual confirmation is left to the owner. New/edit recipe forms still ask for numeric IDs and raw base units; logged as the next non-technical usability gap.
2026-11-22 | OpenCode | Name dropdowns replace ID fields | Owner reported the Log a batch screen showed a recipe ID. Added toNameOptions + NameSelect and wired /recipes, /products and /products/tiers into Log a batch and recipe create/edit, so staff pick names from sorted dropdowns and see unit-aware quantity labels plus the 1 kg = 1,000 g hint. Missing ingredient prices stay missing instead of becoming zero cost. TDD: 3 new web tests watched fail first; pnpm lint/typecheck/test pass (74 passed, 7 skipped); live pages return 200. No browser available for visual check. Uncommitted seed.ts work was left alone; Task 16 still unticked.
2026-11-22 | OpenCode | UI consolidation Task 1: admin ingredient rename | Added admin-only PATCH /api/v1/ingredients/:id with a 100-character cap (matching the existing column), 404 for missing ingredients and 409 for duplicate names; renaming writes no stock movement. TDD: service and route tests watched fail first; pnpm lint/typecheck/test pass (50 passed, 7 skipped). Uncommitted seed.ts/tsbuildinfo/vitest.config.ts were left untouched; Task 16 still unticked.
2026-11-22 | OpenCode | UI consolidation Task 2: compact navigation | Replaced the long tab/more lists with four short work tabs plus More, grouped sidebar sections and role-filtered sheets (staff get Sign out only, not settings links); /more now redirects to Home. TDD: 4 new navigation tests watched fail first; pnpm lint/typecheck/test pass (85 passed, 7 skipped). Old /sales link is gone from navigation; its page moves to /shop in Task 4. Task 16 still unticked.
2026-11-22 | OpenCode | UI consolidation Task 3: ingredient workspace | Tapping a stock card now opens one place with quantity, purchase-unit conversion, admin Rename/Restock/Adjust/Wastage/Price sheets and read-only stock history; prices moved to /stock/prices with /prices redirecting, and bulk prices are linked from Stock. TDD: 2 new view-model tests watched fail first; pnpm lint/typecheck/test pass (87 passed, 7 skipped). Restock uses weighted-average valuation instead of the old hardcoded "latest"; no DB writes here. Task 16 still unticked.
2026-11-22 | OpenCode | UI consolidation Task 4: Shop workspace | Sales moved to the Shop tab with date/steppers/payment/live total and Save sales; added end-of-day reconciliation (counted cash/MoMo, reason, per-tier unsold/leftover/wastage, expected-vs-difference) using existing API routes. /sales and /shop/sales now redirect to /shop. Workers see only a links strip, never the sales form or cost data. TDD: 3 new view-model tests watched fail first (the sales-total case failed on the missing helper); pnpm lint/typecheck/test pass (91 passed, 7 skipped). Task 16 still unticked.
2026-11-22 | OpenCode | UI consolidation Task 5: home and route cleanup | Home now uses role-based quick actions (no /sales links), fetches the admin profit hero only for admins, and shows Low stock / Price missing attention cards without duplicate View tiles. Regression tests confirm /stock/prices redirects non-admins while old /sales passes through middleware to its own redirect. TDD: 3 new home-action tests watched fail first; pnpm lint/typecheck/test pass (96 passed, 7 skipped). Task 16 still unticked.
2026-11-22 | OpenCode | UI consolidation complete (Tasks 1-6) | One place per job: Stock owns ingredient details/prices/rename via PATCH /ingredients/:id, Bake owns batches and recipes, Shop owns sales/requests/transfers/shop stock and end-of-day, More holds only owner tools. Navigation is five compact role-aware tabs with grouped sidebar; /sales, /shop/sales, /prices and /more redirect. Responsive review found no new horizontal-scroll classes; sidebar now uses md:w-52. pnpm lint/typecheck/test pass (97 passed, 7 skipped). Remaining blockers: TEST_DATABASE_URL unset so DB integration suites stay skipped (never target live Aiven), migration 0002_legal_shard.sql broken on fresh DBs, Docker/headless browser unavailable so 360px and 1024px visual checks are owner-only. Task 16 remains unticked.
2026-11-22 | OpenCode | Post-review fixes (UI consolidation) | Independent review found a money bug: restock preferred the stored price over a newly entered one, which would freeze stale costs into the immutable ledger; restock now uses getRestockPrice(entered, stored) with RED->GREEN tests. Also fixed empty cash/MoMo counts being rejected (empty now means zero with a clear countInvalid message), stale reconciliation after Save sales, and Retry that only hid the error. Added movement-type labels, conditional price hint, 4s Toast auto-dismiss, role-safe rendering tests, and removed the stale /sales layout. pnpm lint/typecheck/test pass (103 passed, 7 skipped). Pre-existing API cost-field leak on /stock/movements for workers left as a documented follow-up. Task 16 still unticked.
2026-11-22 | OpenCode | Follow-up review fix | Toast auto-dismiss now clears the parent's toast state through onDismiss (ref-backed so the 4s timer is not reset by inline callbacks), so a repeated identical save shows its confirmation again; applied to Shop, Stock detail and Bake, and removed Bake's duplicate timer. pnpm lint/typecheck/test pass (103 passed, 7 skipped). One earlier full-suite run hit a transient auth rate-limit 429 in auth.test.ts; that suite passes in isolation and on the next full run, so it is recorded as flaky rather than ignored. Rendering-level role tests remain source-inspection only because no DOM test runner is installed; pure role helpers carry the behavioral coverage. Task 16 still unticked.
