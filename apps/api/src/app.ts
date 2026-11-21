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
import { stockRouter } from "./routes/stock.js";
import { productionRouter } from "./routes/production.js";
import { salesRouter } from "./routes/sales.js";
import { reportsRouter } from "./routes/reports.js";

export function createApp(
  webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000",
  auth = {
    appPin: process.env.APP_PIN ?? "1234",
    sessionSecret: process.env.SESSION_SECRET ?? "test-session-secret-that-is-at-least-32-chars",
    production: process.env.NODE_ENV === "production"
  }
) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({ origin: webOrigin, credentials: true }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser(auth.sessionSecret));
  app.use(requestId);
  app.use(pinoHttp());

  app.get("/health", (_request, response) => response.json({ ok: true }));
  app.get("/api/v1/health", (_request, response) => response.json({ ok: true }));
  app.use("/api/v1/auth", authRouter(auth));
  if (process.env.DATABASE_URL) app.use("/api/v1/ingredients", ingredientsRouter(createDb().db));
  if (process.env.DATABASE_URL) app.use("/api/v1/recipes", recipesRouter(createDb().db));
  if (process.env.DATABASE_URL) app.use("/api/v1/stock", stockRouter(createDb().db));
  if (process.env.DATABASE_URL) app.use("/api/v1/production", productionRouter(createDb().db));
  if (process.env.DATABASE_URL) app.use("/api/v1/sales", salesRouter(createDb().db));
  if (process.env.DATABASE_URL) app.use("/api/v1/reports", reportsRouter(createDb().db));
  app.post("/api/v1/_validation-smoke", validate(z.object({
    body: z.object({ value: z.string().min(1) }),
    params: z.object({}),
    query: z.object({})
  })), (_request, response) => response.status(204).send());
  app.use(errorHandler);
  return app;
}
