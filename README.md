# INEMA BAKERY

INEMA BAKERY is a mobile-first bakery operations tool for ingredients,
recipes, stock, production, daily sales, and reports. The web client is a
Next.js app, the API is Express, and the shared domain package contains
Decimal.js business calculations and Zod schemas.

## Requirements

- Node.js 22+
- Corepack with pnpm 10.12.4
- Docker and Docker Compose for local PostgreSQL

## Local setup

```sh
corepack enable
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
docker compose up -d postgres
pnpm db:migrate
pnpm db:seed
pnpm dev
```

The web app runs at `http://localhost:3000`, and the API runs at
`http://localhost:4000`. The development PIN is configured by `APP_PIN` in
`apps/api/.env`; replace the example value before sharing the application.

## Environment

API variables:

- `DATABASE_URL`: PostgreSQL connection string.
- `APP_PIN`: 4-6 digit bakery PIN.
- `SESSION_SECRET`: at least 32 random characters.
- `WEB_ORIGIN`: exact browser origin allowed by CORS.
- `PORT`: API port, normally `4000`.
- `NODE_ENV`: `development` or `production`.

Web variables:

- `API_URL`: server-side API origin used by the Next rewrite, normally
  `http://localhost:4000`.

In production, set `API_URL` to the public API origin and configure the API
`WEB_ORIGIN` to the public web origin. The API cookie is secure in production.
Do not commit either `.env` file.

## Commands

```sh
pnpm dev          # run API and web together
pnpm build        # build all packages
pnpm check        # lint, typecheck, and tests
pnpm db:generate  # generate a Drizzle migration
pnpm db:migrate   # apply migrations
pnpm db:seed      # idempotent seed data
```

The API can be built into a production container with:

```sh
docker build -f apps/api/Dockerfile .
```

The Next app can be deployed from `apps/web` on Vercel. Its existing
`next.config.ts` rewrite maps browser `/api/*` requests to `API_URL`.

## Importing cleaned prices

Open **Prices** and choose **Import CSV**. The first row must contain these
columns:

```csv
name,purchase_price_rwf
Ifarini,1180
Amavuta,3055
```

The import first shows matched, changed, and unmatched rows. Review the
preview, then apply it. Names must match existing ingredients exactly;
unmatched rows are reported without changing stock. You can also use
**Export CSV** to download the current price list, edit the
`purchase_price_rwf` column, and import it again.

Prices are nullable. Leaving a price blank keeps the ingredient marked
“price missing”; it does not turn the value into zero.

## Database backups

See [docs/RESTORE.md](docs/RESTORE.md) for the nightly backup workflow,
required GitHub secrets, and a tested restore command sequence.
