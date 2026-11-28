FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY packages/domain/package.json packages/domain/package.json
RUN pnpm install --frozen-lockfile
COPY apps/api apps/api
COPY packages/domain packages/domain
RUN pnpm --filter @inema/domain build
RUN pnpm --filter @inema/api build

FROM node:22-alpine
WORKDIR /app
RUN corepack enable
COPY --from=build /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml ./
COPY --from=build /app/apps/api/package.json apps/api/package.json
COPY --from=build /app/packages/domain/package.json packages/domain/package.json
RUN pnpm install --frozen-lockfile
COPY --from=build /app/apps/api/drizzle.config.ts apps/api/drizzle.config.ts
COPY --from=build /app/apps/api/src/db apps/api/src/db
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/packages/domain/dist packages/domain/dist
ENV NODE_ENV=production
EXPOSE 4000
CMD ["sh", "-c", "pnpm --filter @inema/api db:migrate && node apps/api/dist/index.js"]
