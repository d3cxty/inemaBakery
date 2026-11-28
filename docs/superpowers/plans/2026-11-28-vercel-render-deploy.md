# Vercel + Render Deploy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the pushed `main` commit live with Vercel serving the Next.js web app and Render serving the Express API against the existing Aiven database.

**Architecture:** Add a root `render.yaml` Blueprint for the Docker API service, deploy Vercel first to obtain the exact web origin, deploy Render with that origin as `WEB_ORIGIN`, then update Vercel’s `API_URL` to the Render URL and redeploy. Secrets are supplied only through hosting dashboards or mode-600 local files, never in git.

**Tech Stack:** Vercel CLI 67.0.0, Render CLI 2.39.0, pnpm 10.12.4, Next.js, Express, Docker, Aiven Postgres.

**Spec:** `docs/superpowers/specs/2026-11-28-vercel-render-deploy-design.md`

## Global Constraints

- Current pushed `main` is `de43850` plus the design/plan doc commits; do not rewrite history or force-push.
- Aiven remains the database. Do not create Render Postgres or change the schema.
- Vercel hosts only `apps/web`; Render hosts only `apps/api`.
- No plaintext `DATABASE_URL`, `SESSION_SECRET`, `SEED_ADMIN_PIN`, or PIN may enter git or logs.
- API env vars: `DATABASE_URL`, `SESSION_SECRET`, `WEB_ORIGIN`, `NODE_ENV=production`; Render injects `PORT`, so do not set it.
- `APP_PIN` is stale and must not be supplied. `TEST_DATABASE_URL` is test-only.
- Render plan is **free** (owner-selected): the API may sleep when idle and need a cold start.
- Vercel project name is `inema-bakery`; Render service name is `inema-bakery-api`.
- Existing auth, role, cost, and data-storage behavior must remain unchanged.

## Review Focus

- Wrong `WEB_ORIGIN` would break login/CORS → Task 3 verifies the exact Vercel URL is supplied, and Task 4 checks the CORS header from that origin.
- Missing `DATABASE_URL` would make auth unavailable → Task 3 checks the manual env file contains a non-empty value before approval, and Task 4 checks `/api/v1/health` through the Vercel rewrite.
- A stale `API_URL` would send the web app to localhost → Task 4 updates it to the real Render URL and redeploys before smoke tests.
- A missing/weak `SESSION_SECRET` would fall back to a test secret in production → Task 2 generates a 32+ character value outside the repo and Task 3 declares it `sync: false`.
- Seeding with the wrong phone/PIN would lock the owner out → Task 5 requires owner confirmation before seeding and verifies admin login afterward.

---

### Task 1: Add and validate the Render Blueprint

**Files:**
- Create: `render.yaml`
- Test: `apps/api/tests/render-blueprint.test.ts`

**Interfaces:**
- Consumes: `apps/api/Dockerfile`, `GET /api/v1/health`.
- Produces: root Blueprint that Task 3 gives to `render ea blueprints create`.

- [ ] **Step 1: Write the failing test**

```ts
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const blueprint = readFileSync(fileURLToPath(new URL("../../render.yaml", import.meta.url)), "utf8");

describe("render blueprint", () => {
  it("defines the Docker API service without storing secrets", () => {
    expect(blueprint).toContain("name: inema-bakery-api");
    expect(blueprint).toContain("runtime: docker");
    expect(blueprint).toContain("dockerfilePath: ./apps/api/Dockerfile");
    expect(blueprint).toContain("dockerContext: .");
    expect(blueprint).toContain("plan: free");
    expect(blueprint).toContain("healthCheckPath: /api/v1/health");
    for (const key of ["DATABASE_URL", "SESSION_SECRET", "WEB_ORIGIN"]) {
      expect(blueprint).toContain(`key: ${key}`);
    }
    expect(blueprint).not.toContain("value:");
    expect(blueprint).not.toContain("postgres://");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm --filter @inema/api test -- render-blueprint.test.ts`
Expected: FAIL because `render.yaml` does not exist yet.

- [ ] **Step 3: Create `render.yaml` with exactly this content**

```yaml
services:
  - type: web
    name: inema-bakery-api
    runtime: docker
    plan: free
    dockerfilePath: ./apps/api/Dockerfile
    dockerContext: .
    healthCheckPath: /api/v1/health
    envVars:
      - key: NODE_ENV
        value: production
      - key: DATABASE_URL
        sync: false
      - key: SESSION_SECRET
        sync: false
      - key: WEB_ORIGIN
        sync: false
```

The three `sync: false` vars are filled at Blueprint approval time; no secret value goes in the file.

- [ ] **Step 4: Verify the test and Blueprint schema**

Run: `pnpm --filter @inema/api test -- render-blueprint.test.ts && render blueprints validate render.yaml && pnpm check`
Expected: test passes, Render reports the Blueprint valid, and the full gate stays green.

- [ ] **Step 5: Commit and push**

```bash
git add render.yaml apps/api/tests/render-blueprint.test.ts
git commit -m "chore(deploy): add Render API blueprint"
git push origin main
```

---

### Task 2: Link and deploy the Vercel web app

**Files:**
- Local only: `.vercel/` created by `vercel link` (must remain gitignored).

**Interfaces:**
- Consumes: `apps/web/vercel.json`, `apps/web/next.config.ts`.
- Produces: Vercel web URL used as `WEB_ORIGIN` in Task 3, and a linked `apps/web` directory for Task 4.

- [ ] **Step 1: Ask the owner to log in**

Ask the owner to run `vercel login` in their terminal and complete the browser flow.
Verify with: `vercel whoami`
Expected: the `d3cxty` account (or the owner’s chosen team) is shown.

- [ ] **Step 2: Create and link the project**

Run from the worktree root:

```bash
vercel project create inema-bakery
vercel link --cwd apps/web --yes --project inema-bakery
```

If the project already exists, skip `create` and link to it.

- [ ] **Step 3: Add a placeholder `API_URL`**

```bash
vercel env add API_URL --environment production --value https://inema-bakery-api.onrender.com --yes
```

Task 4 replaces this with the real Render URL.

- [ ] **Step 4: Deploy the web app**

Run: `vercel deploy apps/web --prod --yes --verify`
Record the resulting HTTPS URL as `WEB_URL`.

- [ ] **Step 5: Smoke-test the web shell**

Run: `curl -sS -o /dev/null -w '%{http_code}\n' "$WEB_URL/login"`
Expected: `200`.

Run: `curl -sS -o /dev/null -w '%{http_code}\n' "$WEB_URL/manifest.webmanifest"`
Expected: `200`.

---

### Task 3: Create the Render Blueprint service with manual secrets

**Files:**
- Local only: `~/.render/state/manual-env-vars/<blueprintID>.json` and `/tmp/opencode/inema-deploy-secrets.env` (mode 600, deleted after use).

**Interfaces:**
- Consumes: `render.yaml` from Task 1, `WEB_URL` from Task 2.
- Produces: Render API service ID, API URL, and a deployed API using the exact `WEB_ORIGIN`.

- [ ] **Step 1: Ask the owner to log in**

Ask the owner to run `render login` in their terminal and complete the browser flow.
Verify with: `render whoami`
Expected: the owner’s Render account is shown.

- [ ] **Step 2: Generate the session secret outside the repo**

```bash
umask 077
printf 'SESSION_SECRET=%s\n' "$(openssl rand -base64 48)" > /tmp/opencode/inema-deploy-secrets.env
```

Expected: file exists with mode 600 and does not appear in `git status`.

- [ ] **Step 3: Create the Blueprint from the pushed repo**

```bash
export PATH="$HOME/.local/bin:$HOME/.npm-global/bin:$PATH"
render ea blueprints create --repo git@github.com:d3cxty/inemaBakery.git --branch main --path render.yaml --name inema-bakery --output json
```

Record the `blueprintID` from the JSON output. Render writes a manual env vars file at `~/.render/state/manual-env-vars/<blueprintID>.json`; record that path as `MANUAL_ENV_FILE`. It contains `DATABASE_URL`, `SESSION_SECRET`, and `WEB_ORIGIN`.

- [ ] **Step 4: Fill the manual env values locally**

Ask the owner to put the Aiven `DATABASE_URL` into the generated manual env vars file on this machine. Do not print it. Copy the generated `SESSION_SECRET` from `/tmp/opencode/inema-deploy-secrets.env` into the same file, and set `WEB_ORIGIN` to the exact `WEB_URL` from Task 2.

Verify without printing values:

```bash
node -e 'const f=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); const m=Object.fromEntries(f.map(x=>[x.key,x.value])); for (const k of ["DATABASE_URL","SESSION_SECRET","WEB_ORIGIN"]) if (!m[k]) process.exit(1)' "$MANUAL_ENV_FILE"
```

Expected: exit code 0 with all three keys non-empty.

- [ ] **Step 5: Approve the first sync**

```bash
render ea blueprints approve "$BLUEPRINT_ID" --manual-env-vars-file "$MANUAL_ENV_FILE" --output json
```

Record the `inema-bakery-api` service ID from the output.

- [ ] **Step 6: Verify the API health check**

Find the service’s public URL from `render services --output json`, then run:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' "$API_URL/api/v1/health"
```

Expected: `200`. On the free plan, allow up to a minute for the first cold-start request.

---

### Task 4: Point Vercel at Render and verify the full path

**Files:** No repo files.

**Interfaces:**
- Consumes: `WEB_URL` from Task 2, `API_URL` from Task 3.
- Produces: a working web → API path through the Vercel rewrite.

- [ ] **Step 1: Replace the placeholder `API_URL`**

```bash
vercel env update API_URL --environment production --value "$API_URL" --yes
```

- [ ] **Step 2: Redeploy and verify**

```bash
vercel deploy apps/web --prod --yes --verify
```

- [ ] **Step 3: Test the rewrite and CORS**

Run: `curl -sS "$WEB_URL/api/v1/health"`
Expected: the API health JSON, not a Next.js page.

Run: `curl -sS -D - -o /dev/null -H "Origin: $WEB_URL" "$API_URL/api/v1/health"`
Expected: `access-control-allow-origin: $WEB_URL`.

---

### Task 5: Seed the first admin, clean up, and hand off

**Files:**
- Modify: `STATUS.md`, `docs/AGENT_COORDINATION.md`.
- Local only: `/tmp/opencode/inema-seed.env` (mode 600, deleted after use).

**Interfaces:**
- Consumes: `DATABASE_URL` from Task 3, `API_URL` from Task 3.
- Produces: first admin login and a recorded handoff.

- [ ] **Step 1: Confirm the seeding details with the owner**

Ask the owner for the canonical `078...` admin phone and for the same `DATABASE_URL` used in Task 3. Generate a PIN and write all three values into a mode-600 local file:

```bash
umask 077
ADMIN_PIN="$(openssl rand -base64 12 | tr -dc '0-9' | head -c 6)"
printf 'DATABASE_URL=%s\nSEED_ADMIN_PHONE=%s\nSEED_ADMIN_PIN=%s\n' "$DATABASE_URL" "$ADMIN_PHONE" "$ADMIN_PIN" > /tmp/opencode/inema-seed.env
```

Do not print the PIN. Do not seed until the owner explicitly confirms.

- [ ] **Step 2: Run the one-time seed**

```bash
set -a
. /tmp/opencode/inema-seed.env
set +a
pnpm --filter @inema/api db:seed
```

Expected: seed completes without error. This is the only production write of the first admin.

- [ ] **Step 3: Verify admin login through the live API**

```bash
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H 'Content-Type: application/json' \
  -d "{\"phone\":\"$SEED_ADMIN_PHONE\",\"pin\":\"$SEED_ADMIN_PIN\"}" \
  "$API_URL/api/v1/auth/login"
```

Expected: `200`. Then ask the owner to sign in through `WEB_URL` and confirm admin navigation is visible.

- [ ] **Step 4: Remove local secret files**

Delete `/tmp/opencode/inema-deploy-secrets.env`, `/tmp/opencode/inema-seed.env`, and the manual Render env vars file. Confirm nothing secret is in `git status`.

- [ ] **Step 5: Record the handoff and commit**

Append one line to `STATUS.md` and one line to `docs/AGENT_COORDINATION.md` with the live URLs, the free-plan caveat, the seeded admin phone, and the decision that Aiven remains the database. Do not include the PIN.

```bash
git add STATUS.md docs/AGENT_COORDINATION.md
git commit -m "docs(deploy): record Vercel and Render handoff"
```
