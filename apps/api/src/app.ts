import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { z } from "zod";
import { errorHandler } from "./middleware/error.js";
import { requestId } from "./middleware/requestId.js";
import { validate } from "./middleware/validate.js";

export function createApp(webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000") {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({ origin: webOrigin, credentials: true }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());
  app.use(requestId);
  app.use(pinoHttp());

  app.get("/health", (_request, response) => response.json({ ok: true }));
  app.get("/api/v1/health", (_request, response) => response.json({ ok: true }));
  app.post("/api/v1/_validation-smoke", validate(z.object({
    body: z.object({ value: z.string().min(1) }),
    params: z.object({}),
    query: z.object({})
  })), (_request, response) => response.status(204).send());
  app.use(errorHandler);
  return app;
}
