# PWA speed, route loader and data-state design (v1)

Date: 2026-11-24

## Intent

The owner wants the installed app to feel immediate: tapping a link should show visible progress instead of a blind wait, returning to a previously visited screen should show data quickly instead of refetching from zero, and the Products header should not show an unclear “Batch templates” label that looks stuck and gives no obvious way to navigate.

React Query is explicitly **not** part of this version. It remains a later upgrade.

## Goals

- Show immediate feedback for route changes.
- Show previously fetched read-only data instantly when returning to a screen in the same session, while quietly refreshing it.
- Cache app-shell assets in the service worker; never write business data or role-restricted responses to device storage.
- Give every data screen one consistent state model: `loading`, `refreshing`, `error`, `empty`, `ready`.
- Replace the Products header action label with a clear **Templates** link to `/templates`.
- Keep role guards, cost/profit hiding, and the existing design tokens unchanged.

## Non-goals

- No React Query migration.
- No offline editing queue.
- No caching of `/api/v1/*` responses in Cache Storage or localStorage.
- No caching of `/auth/me`, `/reports*`, `/audit*`, CSV exports, or any POST/PATCH/DELETE response.
- No schema or API changes.

## Constraints

- Existing stack: Next.js App Router, client components, `apiFetch`, TypeScript strict, lucide icons, Tailwind tokens from BUILD_GUIDE 11.2.
- The service worker currently caches only `/` and icons; navigation is network-only and the worker registers in production only.
- Most screens call `apiFetch` from `useEffect` with local `useState`, so returning to a screen always shows a skeleton until the request completes.
- `/templates` is already in the admin sidebar and More sheet, and the header link currently uses `copy.templates.title` = “Batch templates”.

## Decisions after design review

1. **Mutation invalidation:** every successful non-GET request clears the in-memory cache centrally in `apiFetch`. A save must never leave pre-save data on screen for 30 seconds.
2. **Cache identity:** the cache is per-tab and keyed by the `id|role|active` values from `/auth/me`. Entries written before identity resolves are discarded when the real key arrives; identity changes clear the cache.
3. **Refresh failure with cached data:** keep the stale data visible and show a non-blocking error banner with Retry. Only a screen with no data at all replaces its skeleton with `ErrorState`.
4. **Expired entries:** an entry stays useful for instant painting for up to 5 minutes even after its 30-second freshness window. Every mount still triggers a background refresh, so the stale data is a bridge, not the final state.

## Approaches considered

1. **Safe in-session speed-up (chosen).** Keep an in-memory GET cache inside the web client, add a shared resource hook, add a route-level loader and top progress bar, and expand the service worker to cache static assets only. This fixes repeat-screen speed and visible state without persisting sensitive data.
2. **Aggressive offline cache (rejected).** Cache visited HTML pages and API responses in the service worker. Faster offline, but stale role-scoped data and cost/profit fields could survive a logout or role change. Not acceptable for v1.
3. **Full React Query migration now (rejected for v1).** Best long-term data model, but larger than the owner’s requested stable v1 and explicitly deferred.

## Design

### 1. In-memory GET cache

Create `apps/web/src/lib/api-cache.ts` and use it from `apiFetch`.

- Cache only successful same-origin `GET /api/v1/...` responses.
- Exclude `/auth/me`, `/reports`, `/audit`, export URLs, and any request with a non-GET method.
- Store the parsed JSON value in a module-level `Map`, keyed by `sessionKey + path`. `sessionKey` is derived from `/auth/me` as `id|role|active`; entries saved before identity resolves are discarded when the real key arrives.
- Treat an entry as fresh for 30 seconds, but keep it available as stale for instant painting for up to 5 minutes. Every mount still starts a background refresh.
- Expose `getCached<T>(path)` returning `{ value, stale } | null`, `setCached(path, value)`, `clearApiCache()`, `cacheVersion()`, and `setSessionKey(id, role, active)`.
- Clear on login, logout, 401 redirect, identity change, and **every successful non-GET request** (POST/PATCH/DELETE) so a save can never show pre-save data. Central invalidation in `apiFetch` is deliberate: saves are infrequent and correctness beats a few extra refetches.
- `apiFetch` reads the cache by default for cacheable GETs. `useApiResource` passes `{ skipCacheRead: true }` on its background request so the refresh always reaches the network; direct user-triggered lookups keep the fast cached read.
- Nothing is persisted: a reload starts empty.

### 2. Shared resource state hook

Create `apps/web/src/lib/use-api-resource.ts` with a strict, generic state model:

```ts
type ApiResource<T> = {
  data: T | null;
  error: string;
  loading: boolean;   // no data yet
  refreshing: boolean; // data shown from cache, fresh request in flight
  reload: () => void;
};
```

Behaviour:

- Seed `data` synchronously from the in-memory cache so returning screens paint immediately.
- Start a fresh request on mount/URL change and mark `refreshing` when cached data exists.
- Ignore stale responses using a request sequence number.
- Keep stale data visible on refresh failure and show the error through the existing `ErrorState`.
- Use `useSyncExternalStore` to react to cache clears (login/logout/role change).

Every screen's primary GET loads use this hook instead of hand-rolled `useState`/`useEffect` fetch logic. Screens with multiple independent requests compose several `ApiResource` values; no combined object with mixed meanings. User-triggered lookups such as opening an edit sheet or previewing a detail remain direct `apiFetch` calls, but still benefit from the in-memory cache.

### 3. Loaders and visual state

- Add `apps/web/src/app/loading.tsx` with a small centered spinner/skeleton built from existing tokens, so a route change is visible immediately.
- Add `NavigationProgress` to `AppShell`:
  - listens for internal anchor clicks via `onClickCapture`;
  - ignores modified clicks, new tabs, downloads, hash-only links and same-path links;
  - shows a thin top progress bar while the route is pending;
  - clears on pathname change with an 8-second safety timeout and cleanup.
- Introduce a small `DataState` component in `components/ui.tsx` that takes `state`, `emptyText`, `emptyAction`, and a render function. It renders skeleton → error → empty → content in the same order on every screen.
- `DataState` contract: `state`, `emptyText`, optional `emptyAction` and `skeleton`, plus a render function for ready data.
  - `data !== null`: render the data, add a subtle `Updating…` indicator while `refreshing`, and add a non-blocking error banner with Retry if a refresh failed.
  - `data === null && loading`: render the skeleton.
  - `data === null && error`: render `ErrorState` with Retry.
  - `data === null && !loading && !error`: render `EmptyState` with the invitation and optional action.
- Add copy strings to `lib/copy.ts`: `screens.loadingPage`, `screens.updating`, and reuse the existing `screens.retryLoad`.

### 4. Service worker

Update `public/sw.js`:

- Bump cache name to `inema-app-shell-v2` and delete the old `inema-app-shell-*` cache on activate.
- Precache `/`, `/manifest.webmanifest`, `/brand/icon-192.png`, `/brand/icon-512.png`, `/brand/icon.svg`, `/favicon.ico`.
- Cache same-origin static asset requests whose path starts with `/_next/static/`, `/brand/`, or matches `/favicon.ico` / `/manifest.webmanifest`; use cache-first with background revalidate.
- Leave navigations network-first with the cached `/` as offline fallback.
- Never intercept `/api/` or cross-origin requests.
- Keep production-only registration in `providers.tsx` to avoid stale Next dev chunks.

### 5. Products header

In `apps/web/src/app/products/page.tsx`, replace the admin `copy.templates.title` header link text with `copy.navigation.templates` (“Templates”), add a lucide icon, and keep `href="/templates"` plus an accessible title. This makes the destination clear and matches the sidebar/More menu wording.

### 6. Tests

New/updated tests:

- `api-cache.test.ts`: GET cached, TTL respected, mutations/auth/reports excluded, clear works, no persistence globals used.
- `use-api-resource.test.ts`: cached data shown before fetch resolves, refreshing flag, stale response ignored, error keeps stale data.
- `task14.test.ts`: worker caches static assets, still excludes `/api/`, cache version bumped.
- `sheet-behaviour.test.ts` / `navigation.test.ts`: progress listener ignores modified/new-tab/hash links.
- `products-ui.test.ts`: header uses `copy.navigation.templates` and links to `/templates`.

Run `pnpm lint && pnpm typecheck && pnpm test` before claiming completion.

## Rollout

Ship as one release commit after the full gate is green. No API, database, or auth changes. Owner confirms the visible loader and repeat-screen speed on a real 360px device after deployment; source-level responsive constraints are covered by tests.
