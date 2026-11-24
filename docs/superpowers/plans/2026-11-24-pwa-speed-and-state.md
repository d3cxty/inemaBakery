# PWA speed and data-state v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make INEMA BAKERY navigation visibly fast and repeat-screen data immediate without React Query or persisted business data.

**Architecture:** Add a module-level, per-tab GET cache to the web `apiFetch` layer, a shared resource-state hook that seeds from that cache and refreshes over the network, and a consistent `DataState` renderer. Add a route loader plus a top progress bar in the shell, cache only static PWA assets in the service worker, and clarify the Products header link. No API, auth, schema, or business-math changes.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript strict, Vitest 3, Tailwind tokens from BUILD_GUIDE 11.2, lucide-react via `components/icons.ts`.

**Spec:** `docs/superpowers/specs/2026-11-24-pwa-speed-and-state-design.md`

## Global Constraints

- No React Query migration in this version; React Query remains a later upgrade.
- Never persist API/business data to `localStorage`, `sessionStorage`, `indexedDB`, or Cache Storage. The in-memory cache disappears on reload.
- Cache only successful same-origin `GET /api/v1/...` reads, except `/auth/*`, `/reports*`, `/audit*`, and any path containing `export`.
- Cache freshness is 30 seconds; stale entries may seed the UI for up to 5 minutes, and every mount still triggers a real network refresh.
- Every successful non-GET request clears the whole in-memory cache centrally; a 401 and an identity change also clear it.
- `/auth/me` sets the cache identity from `id|role|active`; entries saved before identity resolves are not stored.
- All UI strings live in `apps/web/src/lib/copy.ts`; icons come only from `apps/web/src/components/icons.ts`; use only existing tokens, 48px tap targets, and no ad-hoc colors/radii/animation.
- Hidden cost/margin UI and role guards must remain unchanged. Workers and alimentation never gain cost/profit data through the cache.
- TypeScript strict: no `any`, no unused code.
- Run `pnpm lint && pnpm typecheck && pnpm test` before every commit.
- Commit format: `feat|fix|test|chore(scope): message`.
- No schema or API changes.

## Review Focus

- Returning to a visited screen within 5 minutes → stale data paints immediately with a quiet refresh, never a blind skeleton. Test: `api-cache.test.ts` stale window and `api-resource.test.ts` cached-state reducer.
- Saving on one screen then revisiting another → pre-save data is never shown. Test: `api-cache.test.ts` mutation-invalidates-cache case.
- Logging out or changing role → no prior identity's cached data remains. Test: `api-cache.test.ts` identity-change and `/auth/me` cases.
- Refresh fails while cached data exists → stale content stays with a non-blocking error banner; with no data, `ErrorState` replaces the skeleton. Test: `api-resource.test.ts` failure-with-data and `data-state.test.ts` status cases.
- The service worker must never cache `/api/v1/*` or cross-origin requests. Test: updated `task14.test.ts` worker assertions.

---

### Task 1: In-memory API GET cache

**Files:**
- Create: `apps/web/src/lib/api-cache.ts`
- Modify: `apps/web/src/lib/api.ts`
- Test: `apps/web/tests/api-cache.test.ts`

**Interfaces:**
- Consumes: `apiFetch<T>(path, init?)` from `apps/web/src/lib/api.ts`.
- Produces:
  - `export const CACHE_FRESH_MS = 30_000;`
  - `export const CACHE_STALE_MS = 300_000;`
  - `export type CachedValue<T> = { value: T; stale: boolean };`
  - `export function isCacheablePath(path: string): boolean;`
  - `export function getCached<T>(path: string): CachedValue<T> | null;`
  - `export function setCached<T>(path: string, value: T): void;`
  - `export function clearApiCache(): void;`
  - `export function cacheVersion(): number;`
  - `export function subscribeCache(listener: () => void): () => void;`
  - `export function setSessionKey(id: number, role: string, active: boolean): void;`
  - `apiFetch<T>(path: string, init?: RequestInit, options?: { skipCacheRead?: boolean }): Promise<T>`

- [ ] **Step 1: Write the failing tests in `apps/web/tests/api-cache.test.ts`**

  Cover, with named cases:
  - after `setSessionKey(7, "admin", true)`, `setCached("/products", payload)` then `getCached("/products")` returns `{ value: payload, stale: false }`;
  - with `vi.useFakeTimers()` and `vi.setSystemTime`, a value is `stale: true` after `CACHE_FRESH_MS + 1` and `null` after `CACHE_STALE_MS + 1`;
  - `setCached` before any `setSessionKey` stores nothing;
  - `clearApiCache()` increments `cacheVersion()` and calls a `subscribeCache` listener;
  - changing the key with `setSessionKey(8, "worker", true)` removes entries written for user 7;
  - `isCacheablePath` is false for `/auth/me`, `/auth/login`, `/reports/summary`, `/audit`, `/reports/export/all.csv`;
  - with a mocked `fetch`, two `apiFetch<Product[]>("/products")` calls hit `fetch` once, but a call with `{ skipCacheRead: true }` hits it again;
  - a successful `apiFetch("/products", { method: "POST", body: "{}" })` clears a prior cached `/products`;
  - a 401 from `apiFetch("/products")` clears the cache;
  - a successful `apiFetch("/auth/me")` sets the identity from a `{ user: { id, role, active } }` response, is never cached itself, and clears entries from the previous identity;
  - source inspection of `api-cache.ts` finds no `localStorage`, `sessionStorage`, `indexedDB`, or `caches.` strings.

  Use `vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(payload), { status: 200, headers: { "content-type": "application/json" } })))` and `vi.unstubAllGlobals()` in cleanup. Use a unique `id` per test because module identity persists across tests in a file.

- [ ] **Step 2: Run the tests and confirm they fail**

  Run: `pnpm --filter @inema/web exec vitest run tests/api-cache.test.ts`
  Expected: FAIL with missing `apps/web/src/lib/api-cache.ts` and wrong `apiFetch` arity.

- [ ] **Step 3: Implement `apps/web/src/lib/api-cache.ts`**

  Use a module-level `Map<string, { value: unknown; storedAt: number; sessionKey: string }>` keyed by full path, a module-level identity string (`null` until `setSessionKey`), a version counter, and a `Set` of listeners. `setCached` returns early while identity is unresolved. `getCached` drops mismatched or over-stale entries. `clearApiCache` clears the map, increments the version, and notifies listeners. `setSessionKey` clears on change and notifies. Export only the interfaces listed above.

- [ ] **Step 4: Wire the cache into `apiFetch`**

  Compute `const method = (init?.method ?? "GET").toUpperCase()` and `const canCacheRead = method === "GET" && isCacheablePath(path)`. Before `fetch`, return `getCached<T>(path)?.value` only when `canCacheRead && !options?.skipCacheRead`. After a successful response, set the identity when `path === "/auth/me"` and the parsed body has `{ user: { id, role, active } }`, store the parsed value when `canCacheRead`, and call `clearApiCache()` for any successful non-GET or any 401. Keep the existing offline message, error shape, and 204 behavior unchanged. Add the third `options` parameter to the signature without changing call sites.

- [ ] **Step 5: Run the tests and confirm they pass**

  Run: `pnpm --filter @inema/web exec vitest run tests/api-cache.test.ts`
  Expected: PASS.

- [ ] **Step 6: Commit**

  `git add apps/web/src/lib/api-cache.ts apps/web/src/lib/api.ts apps/web/tests/api-cache.test.ts`
  `git commit -m "feat(web): add in-memory API read cache"`

---

### Task 2: Shared resource state and role hooks

**Files:**
- Create: `apps/web/src/lib/api-resource.ts`
- Create: `apps/web/src/lib/use-api-resource.ts`
- Create: `apps/web/src/lib/use-role.ts`
- Test: `apps/web/tests/api-resource.test.ts`

**Interfaces:**
- Consumes: `getCached`, `subscribeCache`, `cacheVersion`, `apiFetch`, `apiErrorMessage` from Task 1 and this task.
- Produces:
  - `export type ApiResource<T> = { data: T | null; error: string; loading: boolean; refreshing: boolean };`
  - `export type ApiResourceState<T> = ApiResource<T> & { requestId: number };`
  - `export type ApiResourceAction<T> = { type: "start"; cached: T | null; requestId: number } | { type: "success"; data: T; requestId: number } | { type: "failure"; message: string; requestId: number };`
  - `export function initialResourceState<T>(cached: CachedValue<T> | null, requestId?: number): ApiResourceState<T>;`
  - `export function resourceReducer<T>(state: ApiResourceState<T>, action: ApiResourceAction<T>): ApiResourceState<T>;`
  - `export function apiErrorMessage(reason: unknown, fallback: string): string;`
  - `export function useApiResource<T>(path: string | null): ApiResource<T> & { reload: () => void };`
  - `export function useRole(): { role: import("../components/app-shell").PublicRole | undefined; loading: boolean };`

- [ ] **Step 1: Write the failing tests in `apps/web/tests/api-resource.test.ts`**

  Cover:
  - `initialResourceState` with a cached value returns `data`, `refreshing: true`, `loading: false`, `error: ""`;
  - without a cached value it returns `data: null`, `loading: true`, `refreshing: false`;
  - a `"start"` action with cached data resets `error` and sets `refreshing`;
  - a matching `"success"` sets data and clears `loading`/`refreshing`;
  - a `"success"` or `"failure"` with a non-matching `requestId` returns the same state object;
  - a `"failure"` keeps existing `data`, sets `error`, and clears both flags;
  - `apiErrorMessage(new Error("down"), "fallback")` returns `"down"` and `apiErrorMessage(null, "fallback")` returns `"fallback"`;
  - source inspection of `use-api-resource.ts` contains `useSyncExternalStore`, `subscribeCache`, `cacheVersion`, `getCached`, `skipCacheRead: true`, and `requestRef`.

- [ ] **Step 2: Run the tests and confirm they fail**

  Run: `pnpm --filter @inema/web exec vitest run tests/api-resource.test.ts`
  Expected: FAIL with missing modules.

- [ ] **Step 3: Implement `apps/web/src/lib/api-resource.ts`**

  Define the pure types and reducer above. `"start"` seeds `cached` into `data` and sets `loading: cached === null`, `refreshing: cached !== null`. `"success"` and `"failure"` ignore actions whose `requestId !== state.requestId`. `"failure"` preserves `state.data`. Keep this file free of React imports.

- [ ] **Step 4: Implement `apps/web/src/lib/use-api-resource.ts`**

  Use `useSyncExternalStore(subscribeCache, cacheVersion, cacheVersion)` so cache clears re-seed the reducer. Derive `cached` with `useMemo` from `path`, the cache version, and a `reloadToken`. Use `useReducer(resourceReducer, cached, (value) => initialResourceState(value))`. In an effect on `[path, version, reloadToken]`, increment `requestRef.current`, dispatch `"start"` with the current cached value, then call `apiFetch<T>(path, undefined, { skipCacheRead: true })` and dispatch `"success"`/`"failure"` only while not cancelled. Return the public `ApiResource<T>` fields plus `reload`, which increments `reloadToken`. When `path` is `null`, do not fetch and return an empty, non-loading resource.

- [ ] **Step 5: Implement `apps/web/src/lib/use-role.ts`**

  Call `useApiResource<{ user: { role: PublicRole } }>("/auth/me")` and return `{ role: resource.data?.user.role, loading: resource.loading }`. Use `import type` for `PublicRole` so no component code is pulled into the lib layer.

- [ ] **Step 6: Run the tests and confirm they pass**

  Run: `pnpm --filter @inema/web exec vitest run tests/api-resource.test.ts`
  Expected: PASS.

- [ ] **Step 7: Commit**

  `git add apps/web/src/lib/api-resource.ts apps/web/src/lib/use-api-resource.ts apps/web/src/lib/use-role.ts apps/web/tests/api-resource.test.ts`
  `git commit -m "feat(web): add shared API resource state"`

---

### Task 3: Route loader, DataState, and Products header label

**Files:**
- Create: `apps/web/src/app/loading.tsx`
- Create: `apps/web/src/lib/data-state.ts`
- Modify: `apps/web/src/components/ui.tsx`
- Modify: `apps/web/src/lib/copy.ts`
- Modify: `apps/web/src/app/products/page.tsx`
- Test: `apps/web/tests/data-state.test.ts`

**Interfaces:**
- Consumes: `ApiResource` from Task 2; `EmptyState`, `ErrorState`, `Skeleton` from `components/ui.tsx`.
- Produces:
  - `export type DataStateStatus = "skeleton" | "content" | "error" | "empty";`
  - `export function dataStateStatus<T>(state: Pick<ApiResource<T>, "data" | "error" | "loading">): DataStateStatus;`
  - `DataState<T>({ state, emptyText, emptyAction, skeleton, children }: { state: ApiResource<T> & { reload: () => void }; emptyText: string; emptyAction?: React.ReactNode; skeleton?: React.ReactNode; children: (data: T) => React.ReactNode; }): React.JSX.Element`

- [ ] **Step 1: Write the failing tests in `apps/web/tests/data-state.test.ts`**

  Cover:
  - `data` present → `"content"` even when `error` is non-empty;
  - no data + `loading: true` → `"skeleton"`;
  - no data + non-empty `error` → `"error"`;
  - no data + not loading + no error → `"empty"`;
  - source inspection: `loading.tsx` contains `use client`, `Skeleton` or `animate-pulse`, and `copy.screens.loadingPage`;
  - source inspection: `ui.tsx` DataState uses `dataStateStatus`, `state.refreshing`, `copy.screens.updating`, `ErrorState`, `EmptyState`, and calls `state.reload` from Retry;
  - source inspection: `products/page.tsx` contains `copy.navigation.templates`, `href="/templates"`, and `<Icon name="recipes"`;
  - source inspection: `products/page.tsx` no longer contains `copy.templates.title`.

- [ ] **Step 2: Run the tests and confirm they fail**

  Run: `pnpm --filter @inema/web exec vitest run tests/data-state.test.ts`
  Expected: FAIL with missing `data-state.ts` and missing copy keys.

- [ ] **Step 3: Implement the pure helper and copy strings**

  Create `apps/web/src/lib/data-state.ts` with only `dataStateStatus`. In `copy.ts`, add `screens.loadingPage: "Opening page"`, `screens.updating: "Updating"`, and `screens.retry: "Retry"`. Change `ErrorState` in `ui.tsx` to use `copy.screens.retry`.

- [ ] **Step 4: Implement `DataState` and `loading.tsx`**

  In `ui.tsx`, `DataState` renders `children(state.data)` with a small `Updating` status line when `refreshing` and a non-blocking `ErrorState` with `state.reload` when `error`; for `"skeleton"` it renders the supplied skeleton or `<Skeleton className="h-28" />`; for `"error"` it renders `ErrorState`; for `"empty"` it renders `EmptyState` with `emptyText` and `emptyAction`. Create `loading.tsx` as a client component with a centered skeleton block, `role="status"`, `aria-live="polite"`, and an `sr-only` `copy.screens.loadingPage` label, using only `mist`, `surface`, and existing radii.

- [ ] **Step 5: Fix the Products header link**

  In `products/page.tsx`, replace `copy.templates.title` with `copy.navigation.templates` and add `<Icon name="recipes" size={16} />` inside the `Link`, keeping `href="/templates"` and `min-h-12`.

- [ ] **Step 6: Run the tests and confirm they pass**

  Run: `pnpm --filter @inema/web exec vitest run tests/data-state.test.ts`
  Expected: PASS.

- [ ] **Step 7: Commit**

  `git add apps/web/src/app/loading.tsx apps/web/src/lib/data-state.ts apps/web/src/components/ui.tsx apps/web/src/lib/copy.ts apps/web/src/app/products/page.tsx apps/web/tests/data-state.test.ts`
  `git commit -m "feat(web): add visible loading and data states"`

---

### Task 4: Navigation progress in AppShell

**Files:**
- Create: `apps/web/src/lib/navigation-progress.ts`
- Modify: `apps/web/src/components/app-shell.tsx`
- Modify: `apps/web/src/lib/copy.ts`
- Test: `apps/web/tests/navigation-progress.test.ts`

**Interfaces:**
- Consumes: `copy.screens.navigating` and `AppShell`.
- Produces:
  - `export type NavigationClick = { currentPathname: string; href: string; target?: string | null; download?: string | null; button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean };`
  - `export function shouldShowProgress(click: NavigationClick): boolean;`

- [ ] **Step 1: Write the failing tests in `apps/web/tests/navigation-progress.test.ts`**

  Cover:
  - plain same-origin different path with button 0 and no modifiers → `true`;
  - different `search` on the same pathname → `true`;
  - `metaKey`, `ctrlKey`, `shiftKey`, `altKey`, or `button !== 0` → `false`;
  - `target="_blank"`, any `download` value, `href="#section"`, hash-only same-path, same path and search, empty href, external URL → `false`;
  - source inspection: `app-shell.tsx` contains `addEventListener("click"`, capture flag `true`, `setNavigating`, `usePathname`, an 8000ms timeout, and `role="progressbar"`.

- [ ] **Step 2: Run the tests and confirm they fail**

  Run: `pnpm --filter @inema/web exec vitest run tests/navigation-progress.test.ts`
  Expected: FAIL with missing helper and copy key.

- [ ] **Step 3: Implement the helper**

  In `navigation-progress.ts`, use `new URL(href, "http://local")` to compare origin and pathname/search/hash. Treat missing `href` as false. Treat `download !== null && download !== undefined` as a download. Do not use DOM globals in this file.

- [ ] **Step 4: Wire the progress bar into AppShell**

  Add `copy.screens.navigating: "Opening page"`. In `AppShell`, add `navigating` state and a `useRef` timeout. Attach a capture-phase document click listener that finds the closest anchor via `event.target instanceof Element`, reads `href`, `target`, and `download`, calls `shouldShowProgress` with the current pathname, then shows progress and arms an 8000ms safety timeout. Clear progress and timeout on `pathname` change and on unmount. Render a fixed 1px `leaf-soft` top bar with a `leaf` fill and `role="progressbar"` `aria-label={copy.screens.navigating}` while active. Do not change role navigation or the bottom nav.

- [ ] **Step 5: Run the tests and confirm they pass**

  Run: `pnpm --filter @inema/web exec vitest run tests/navigation-progress.test.ts`
  Expected: PASS.

- [ ] **Step 6: Commit**

  `git add apps/web/src/lib/navigation-progress.ts apps/web/src/components/app-shell.tsx apps/web/src/lib/copy.ts apps/web/tests/navigation-progress.test.ts`
  `git commit -m "feat(web): show route navigation progress"`

---

### Task 5: Static-only PWA asset caching

**Files:**
- Modify: `apps/web/public/sw.js`
- Modify: `apps/web/tests/task14.test.ts`

**Interfaces:**
- Consumes: existing `/sw.js` registration in `providers.tsx`.
- Produces: no new TypeScript APIs; service worker cache name `inema-app-shell-v2`.

- [ ] **Step 1: Write the failing test**

  In `task14.test.ts`, replace `expect(worker).not.toContain("/api/")` with assertions that the worker contains `inema-app-shell-v2`, `startsWith("/api/")`, `startsWith("/_next/static/")`, `startsWith("/brand/")`, `caches.match(request)`, `cache.put(request`, and `/favicon.ico` inside `APP_SHELL`. Keep the existing manifest, icon, registration, `cache.addAll`, and `fetch(request)` assertions.

- [ ] **Step 2: Run the test and confirm it fails**

  Run: `pnpm --filter @inema/web exec vitest run tests/task14.test.ts`
  Expected: FAIL on the new worker assertions.

- [ ] **Step 3: Update the service worker**

  Bump `CACHE_NAME` to `inema-app-shell-v2`, add `/favicon.ico` to `APP_SHELL`, and delete every old `inema-app-shell-*` cache on activate. In `fetch`, return early for non-GET, cross-origin, and `url.pathname.startsWith("/api/")` requests. Keep navigations network-first with cached `/` fallback. For same-origin paths starting with `/_next/static/` or `/brand/`, or matching `/favicon.ico` or `/manifest.webmanifest`, use cache-first with `event.waitUntil` background revalidation. Never call `cache.put` for navigations or API responses. Keep production-only registration unchanged.

- [ ] **Step 4: Run the test and confirm it passes**

  Run: `pnpm --filter @inema/web exec vitest run tests/task14.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**

  `git add apps/web/public/sw.js apps/web/tests/task14.test.ts`
  `git commit -m "feat(web): cache static PWA assets only"`

---

### Task 6: Migrate admin and stock screens to shared resource state

**Files:**
- Modify: `apps/web/src/app/products/page.tsx`
- Modify: `apps/web/src/app/products/new/page.tsx`
- Modify: `apps/web/src/app/templates/page.tsx`
- Modify: `apps/web/src/app/stock/page.tsx`
- Modify: `apps/web/src/app/stock/[id]/page.tsx`
- Modify: `apps/web/src/app/stock/prices/page.tsx`
- Modify: `apps/web/src/app/users/page.tsx`
- Modify: `apps/web/src/app/audit/page.tsx`
- Modify: `apps/web/src/app/settings/page.tsx`
- Test: `apps/web/tests/api-resource-admin.test.ts`

**Interfaces:**
- Consumes: `useApiResource`, `useRole`, `DataState`, `dataStateStatus` from Tasks 2–3.
- Produces: no new exported APIs; each screen renders one `DataState` per primary resource.

- [ ] **Step 1: Write the failing source tests**

  `apps/web/tests/api-resource-admin.test.ts` asserts, for every file in the list above that currently loads GET data, that the source contains `useApiResource` and `DataState`, and no longer contains a `useEffect` that calls `load()` for its primary data. Assert exact endpoint strings are retained: `/products`, `/batch-templates`, `/ingredients`, `/stock/movements?ingredientId=`, `/users`, `/audit`, `/reports/settings`. Assert role-gated files contain `useRole`.

- [ ] **Step 2: Run the tests and confirm they fail**

  Run: `pnpm --filter @inema/web exec vitest run tests/api-resource-admin.test.ts`
  Expected: FAIL on all migrated files.

- [ ] **Step 3: Migrate the screens**

  For each screen, replace the primary `useState`/`useEffect` GET load with `useApiResource<T>(path)`, replace `role` state fetches with `useRole()`, render the primary region through `DataState` with the existing copy and empty-action link, and use `state.reload` for Retry. Keep existing filters, sheets, mutations, role gates, and per-row detail `apiFetch` calls. While `useRole().loading` is true, render the existing skeleton. For role-dependent paths, pass `null` until the role is known. Do not change endpoints or payload shapes.

- [ ] **Step 4: Run the tests and confirm they pass**

  Run: `pnpm --filter @inema/web exec vitest run tests/api-resource-admin.test.ts`
  Expected: PASS.

- [ ] **Step 5: Run the full gate**

  Run: `pnpm lint && pnpm typecheck && pnpm test`
  Expected: all three pass with no new skips. Fix unused imports and strict-type errors introduced by the migration.

- [ ] **Step 6: Commit**

  `git add apps/web/src/app apps/web/tests/api-resource-admin.test.ts`
  `git commit -m "feat(web): use shared resource state on admin screens"`

---

### Task 7: Migrate production screens to shared resource state

**Files:**
- Modify: `apps/web/src/app/production/page.tsx`
- Modify: `apps/web/src/app/production/new/page.tsx`
- Modify: `apps/web/src/app/production/[id]/page.tsx`
- Modify: `apps/web/src/app/recipes/[id]/page.tsx`
- Test: `apps/web/tests/api-resource-production.test.ts`

**Interfaces:**
- Consumes: same as Task 6.
- Produces: no new exported APIs.

- [ ] **Step 1: Write the failing source tests**

  Assert `useApiResource`, `DataState`, and `useRole` appear in the three production screens; `/recipes/[id]` needs `useApiResource` and `DataState` but not `useRole`. Assert endpoint strings `/production`, `/batch-templates`, `/products`, `/ingredients`, `/production-requests`, and `/recipes/${params.id}/cost` remain. Assert no primary GET still uses a `useEffect` that calls `load()`.

- [ ] **Step 2: Run the tests and confirm they fail**

  Run: `pnpm --filter @inema/web exec vitest run tests/api-resource-production.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Migrate the screens**

  Apply the Task 6 migration rules. Keep the four batch modes, preview POST, low-stock warning, send-to-shop role gate, date edit, guarded delete, and admin-only profit rendering exactly as they are. Batch templates and previous-batch lists become cached reads; preview and save remain POSTs that clear the cache centrally.

- [ ] **Step 4: Run the tests and confirm they pass**

  Run: `pnpm --filter @inema/web exec vitest run tests/api-resource-production.test.ts`
  Expected: PASS.

- [ ] **Step 5: Run the full gate**

  Run: `pnpm lint && pnpm typecheck && pnpm test`
  Expected: all three pass.

- [ ] **Step 6: Commit**

  `git add apps/web/src/app/production apps/web/src/app/recipes apps/web/tests/api-resource-production.test.ts`
  `git commit -m "feat(web): use shared resource state on production screens"`

---

### Task 8: Migrate home and shop screens to shared resource state

**Files:**
- Modify: `apps/web/src/app/page.tsx`
- Modify: `apps/web/src/app/shop/page.tsx`
- Modify: `apps/web/src/app/shop/stock/page.tsx`
- Modify: `apps/web/src/app/requests/page.tsx`
- Modify: `apps/web/src/app/transfers/page.tsx`
- Modify: `apps/web/src/app/reports/page.tsx`
- Test: `apps/web/tests/api-resource-shop.test.ts`

**Interfaces:**
- Consumes: same as Task 6.
- Produces: no new exported APIs.

- [ ] **Step 1: Write the failing source tests**

  Assert all six files contain `useApiResource` and `DataState`; the five role-aware files contain `useRole`. Assert endpoint strings `/reports/dashboard/today`, `/shop/sales?date=`, `/shop/reconcile/`, `/shop/balance/`, `/production-requests`, `/shop-transfers`, and `/reports/summary?from=` remain where used. Assert no primary GET still uses a `useEffect` that calls `load()`.

- [ ] **Step 2: Run the tests and confirm they fail**

  Run: `pnpm --filter @inema/web exec vitest run tests/api-resource-shop.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Migrate the screens**

  Apply the Task 6 migration rules. Keep admin-only profit, role-specific Home actions, transfer-never-revenue copy, missing-price handling, and per-product balance lookups unchanged. `/reports*` reads remain uncached by design but still use the shared state model and `DataState`.

- [ ] **Step 4: Run the tests and confirm they pass**

  Run: `pnpm --filter @inema/web exec vitest run tests/api-resource-shop.test.ts`
  Expected: PASS.

- [ ] **Step 5: Run the full gate**

  Run: `pnpm lint && pnpm typecheck && pnpm test`
  Expected: all three pass.

- [ ] **Step 6: Commit**

  `git add apps/web/src/app apps/web/tests/api-resource-shop.test.ts`
  `git commit -m "feat(web): use shared resource state on shop screens"`

---

### Task 9: Final verification, smoke check, and handoff

**Files:**
- Modify: `STATUS.md`
- Modify: `docs/AGENT_COORDINATION.md`

**Interfaces:**
- Consumes: all prior tasks.

- [ ] **Step 1: Run the complete gate from the worktree root**

  Run: `pnpm lint && pnpm typecheck && pnpm test`
  Expected: all pass; record the per-package counts in the handoff lines. Confirm no new skipped tests.

- [ ] **Step 2: Smoke-check the running app**

  With API on port 4000 and web on port 3000, use the existing admin cookie at `/tmp/opencode/bakery-cookie.txt` and assert 200 for `/`, `/products`, `/templates`, `/production/new`, `/shop`, `/manifest.webmanifest`, and `/sw.js`. Confirm `/sw.js` serves the `inema-app-shell-v2` worker. If a dev server is not running, start `pnpm dev` before this check. Note that the service worker registers in production only, so owner verification of offline/static caching happens after deployment.

- [ ] **Step 3: Append handoff records**

  Add exactly one line to `STATUS.md` and one line to the Progress log in `docs/AGENT_COORDINATION.md` in the established format. State what changed, the gate result, the smoke result, that no schema/API/auth changes were made, and that real-device 360px PWA/loader confirmation remains owner-owned.

- [ ] **Step 4: Commit the handoff**

  `git add STATUS.md docs/AGENT_COORDINATION.md`
  `git commit -m "chore(release): record stable v1 handoff"`

- [ ] **Step 5: Fast-forward the main checkout without touching local work**

  In `/home/hirwapie/Desktop/Dev Work/Bakery`, verify `git status --short` still shows only the known uncommitted `apps/api/src/db/seed.ts`, `apps/web/tsconfig.tsbuildinfo`, and untracked `apps/api/vitest.config.ts`; then run `git merge --ff-only <worktree-head>`. Do not discard, stash, or overwrite those local files. Do not push, create a branch, or remove the worktree.
