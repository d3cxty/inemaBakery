import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { getProductionBatch, listProductionBatches, logBatch, previewBatch, type BatchMode } from "../services/production.js";

const empty = z.object({});
const lineSchema = z.object({ ingredientId: z.number().int().positive(), qtyBase: z.string(), overrideUnitCostRwf: z.string().nullable().optional(), note: z.string().nullable().optional() });
const modeSchema = z.enum(["default", "inline_override", "custom", "reverse_calculator"]);
const previewSchema = z.object({ body: empty, params: empty, query: z.object({ mode: modeSchema.optional(), recipeId: z.coerce.number().int().positive(), scale: z.string().optional(), targetUnits: z.coerce.number().int().positive().optional(), lines: z.string().optional() }) });
const batchSchema = z.object({ body: z.object({ mode: modeSchema.optional(), recipeId: z.number().int().positive(), batchDate: z.string().optional(), scale: z.string().optional(), targetUnits: z.number().int().positive().optional(), saveAsTemplate: z.boolean().optional(), lines: z.array(lineSchema).optional(), outputs: z.array(z.object({ tierId: z.number().int().positive(), units: z.number().int().positive() })).optional() }), params: empty, query: empty });
export function productionRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth, requireRole("admin", "worker"));
  router.get("/preview", validate(previewSchema), async (request, response, next) => { try {
    response.json(await previewBatch(db, (request.query.mode ?? "default") as BatchMode, { recipeId: Number(request.query.recipeId), scale: typeof request.query.scale === "string" ? request.query.scale : undefined, targetUnits: typeof request.query.targetUnits === "number" ? request.query.targetUnits : undefined }));
  } catch (error) { next(error); } });
  router.post("/preview", validate(batchSchema), async (request, response, next) => { try {
    response.json(await previewBatch(db, request.body.mode ?? "default", request.body));
  } catch (error) { next(error); } });
  router.post("/", validate(batchSchema), async (request, response, next) => {
    try { response.status(201).json(await logBatch(db, request.body)); }
    catch (error) { next(error); }
  });
  router.get("/", async (_request, response, next) => { try { response.json(await listProductionBatches(db)); } catch (error) { next(error); } });
  router.get("/:id", validate(z.object({ body: empty, params: z.object({ id: z.coerce.number().int().positive() }), query: empty })), async (request, response, next) => {
    try { response.json(await getProductionBatch(db, Number(request.params.id))); } catch (error) { next(error); }
  });
  return router;
}
