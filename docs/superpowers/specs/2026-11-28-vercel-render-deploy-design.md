# Vercel + Render deployment design

Status: awaiting owner approval

## Intent

Put the current pushed `main` commit on public HTTPS URLs: Vercel serves the Next.js web app and Render serves the Express API. The existing Aiven Postgres stays the database.

## Goals

- Deploy `apps/web` on Vercel using the existing `apps/web/vercel.json` and the `/api/*` rewrite to `API_URL`.
- Deploy `apps/api` on Render from the existing `apps/api/Dockerfile`.
- Keep secrets out of git; values are entered in the hosting dashboards.
- Keep all current auth, role, cost, and data-storage behavior unchanged.

## Non-goals / anti-goals

- No new database, no Render-hosted Postgres migration, no schema change.
- No React Query, offline business data caching, or device-stored cost/profit data.
- No custom domain unless requested later.
- No plaintext PIN or session secret in the repo or chat.

## Constraints

- The web app never touches the database. Only Vercel needs `API_URL`; only Render needs database/session secrets.
- API env vars: `DATABASE_URL`, `SESSION_SECRET`, `WEB_ORIGIN`, `NODE_ENV=production`. Render injects `PORT`; do not hard-code it.
- The Dockerfile currently runs `pnpm --filter @inema/api db:migrate` on startup. It does **not** seed automatically.
- The first admin requires a one-time `db:seed` with `SEED_ADMIN_PHONE` and `SEED_ADMIN_PIN`; the PIN must be removed after seeding.
- `APP_PIN` is stale and must not be supplied. `TEST_DATABASE_URL` is test-only.

## Approaches considered

1. **Render Blueprint + Vercel CLI deploy (chosen)** — Add a small `render.yaml` describing the API service, then use both CLIs after owner login. Fastest path to live URLs while keeping Render infrastructure reviewable in git.
2. **Dashboard-created services** — No repo changes; the owner clicks through both dashboards and I verify. Less automation and more manual work, so not chosen.
3. **Full infra-as-code** — Add `render.yaml` plus a root-level `vercel.json` and deploy docs. More repeatable, but delays the first live deploy with extra files to review, so not chosen.

## Chosen design

- Add root `render.yaml` defining one Render web service:
  - Docker runtime using `apps/api/Dockerfile` and repo root context.
  - Health check at `/api/v1/health`.
  - `NODE_ENV=production` set in the file.
  - `DATABASE_URL`, `SESSION_SECRET`, and `WEB_ORIGIN` declared as manually supplied values (`sync: false`), never as literals.
- Log in: owner runs `vercel login` and `render login` when asked; each opens a browser.
- Deploy order:
  1. Create the Render service from the Blueprint and enter API secrets in Render.
  2. Deploy the API and record its public HTTPS URL.
  3. Link `apps/web` to Vercel, set `API_URL` to the Render URL, and deploy the web app.
  4. Set Render `WEB_ORIGIN` to the final Vercel URL and redeploy/refresh the API if needed.
  5. Run the one-time admin seed only after the owner confirms the phone and PIN approach.
- Verification: API `/api/v1/health` returns 200; web loads and logs in; `/api/*` rewrites reach Render; CORS accepts only the final `WEB_ORIGIN`; no role-restricted cost or profit data is exposed to worker/alimentation.

## Left to the owner

- Approve this design.
- Provide the first admin phone number and approve generating a PIN locally into a file.
- Enter `DATABASE_URL`, `SESSION_SECRET`, and `SEED_ADMIN_PIN` in the Render dashboard when prompted.
- Confirm whether to use generated Vercel/Render URLs or supply custom domains later.
