import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { z } from "zod";
import { errorHandler } from "./middleware/error.js";
import { requestId } from "./middleware/requestId.js";
import { validate } from "./middleware/validate.js";
import { authRouter } from "./routes/auth.js";
import { createDb } from "./db/client.js";
import { ingredientsRouter } from "./routes/ingredients.js";
import { recipesRouter } from "./routes/recipes.js";
import { productsRouter } from "./routes/products.js";
import { batchTemplatesRouter } from "./routes/batch-templates.js";
import { adminProductsRouter } from "./routes/products-admin.js";
import { stockRouter } from "./routes/stock.js";
import { productionRouter } from "./routes/production.js";
import { salesRouter } from "./routes/sales.js";
import { reportsRouter } from "./routes/reports.js";
import { requestsRouter } from "./routes/requests.js";
import { transfersRouter } from "./routes/transfers.js";
import { shopRouter } from "./routes/shop.js";
import { usersRouter } from "./routes/users.js";
import { auditRouter } from "./routes/audit.js";
import { dbLogin, loadPublicUserById, type Login } from "./services/auth.js";
import type { Request } from "express";
import { randomUUID } from "node:crypto";

export type AppAuthOptions = {
  sessionSecret: string;
  production: boolean;
  login?: Login;
};

export function createApp(
  webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000",
  auth: AppAuthOptions = {
    sessionSecret: process.env.SESSION_SECRET ?? "test-session-secret-that-is-at-least-32-chars",
    production: process.env.NODE_ENV === "production"
  }
) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({ origin: webOrigin, credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser(auth.sessionSecret));
  app.use(requestId);
  app.use(pinoHttp({
    genReqId: (request) => {
      const existing = request.headers["x-request-id"];
      return typeof existing === "string" ? existing : (request as Request & { id?: string }).id ?? randomUUID();
    },
    customProps: (request) => ({ requestId: (request as Request & { id?: string }).id })
  }));

  app.get("/health", (_request, response) => response.json({ ok: true }));
  app.get("/api/v1/health", (_request, response) => response.json({ ok: true }));
  const database = process.env.DATABASE_URL ? createDb() : undefined;
  app.locals.databaseClient = database?.client;
  if (database) app.locals.sessionUserLoader = (id: number) => loadPublicUserById(database.db, id);
  const login = auth.login ?? (database ? dbLogin(database.db) : async () => {
    throw Object.assign(new Error("Set up the database and seed an admin before signing in."), { code: "UNAUTHENTICATED", status: 401 });
  });
  app.use("/api/v1/auth", authRouter({ ...auth, login }));
  app.use("/api/v1/ingredients", ingredientsRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/products", adminProductsRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/products", productsRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/prices", productsRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/recipes", recipesRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/batch-templates", batchTemplatesRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/stock", stockRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/production", productionRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/sales", salesRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/reports", reportsRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/production-requests", requestsRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/shop-transfers", transfersRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/shop", shopRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/users", usersRouter(database?.db ?? (undefined as never)));
  app.use("/api/v1/audit", auditRouter(database?.db ?? (undefined as never)));
  app.post("/api/v1/_validation-smoke", validate(z.object({
    body: z.object({ value: z.string().min(1) }),
    params: z.object({}),
    query: z.object({})
  })), (_request, response) => response.status(204).send());
  app.use(errorHandler);
  return app;
}
