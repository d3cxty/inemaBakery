import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { InsufficientStockError, logBatch, previewProduction } from "../services/production.js";

const empty = z.object({});
const previewSchema = z.object({ body: empty, params: empty, query: z.object({ recipeId: z.coerce.number().int().positive(), scale: z.string().default("1") }) });
const batchSchema = z.object({ body: z.object({ recipeId: z.number().int().positive(), batchDate: z.string(), scale: z.string().optional(), outputs: z.array(z.object({ tierId: z.number().int().positive(), units: z.number().int().positive() })).min(1) }), params: empty, query: empty });
export function productionRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth, requireRole("admin", "worker"));
  router.get("/preview", validate(previewSchema), async (request, response, next) => { try { response.json(await previewProduction(db, Number(request.query.recipeId), String(request.query.scale))); } catch (error) { next(error); } });
  router.post("/", validate(batchSchema), async (request, response, next) => {
    try { response.status(201).json(await logBatch(db, request.body)); }
    catch (error) { if (error instanceof InsufficientStockError) { response.status(409).json({ error: { code: error.code, message: error.message, details: error.shortfalls } }); return; } next(error); }
  });
  return router;
}
