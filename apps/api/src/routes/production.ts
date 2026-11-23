import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole, stripCostFields } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import {
  deleteBatch,
  getProductionBatch,
  listProductionBatches,
  logBatch,
  previewBatch,
  updateBatchDate,
  type BatchMode
} from "../services/production.js";

const empty = z.object({});
const decimalString = z.string().regex(/^\d+(\.\d+)?$/);
const moneyString = z.string().regex(/^\d+(\.\d{1,2})?$/);
const lineSchema = z.object({
  ingredientId: z.number().int().positive(),
  qtyBase: decimalString,
  overrideUnitCostRwf: decimalString.nullable().optional(),
  note: z.string().max(200).nullable().optional()
});
const outputSchema = z.object({
  productId: z.number().int().positive(),
  units: z.number().int().positive(),
  priceRwf: moneyString.nullable().optional()
});
const modeSchema = z.enum(["default", "inline_override", "custom", "reverse_calculator"]);
const previewSchema = z.object({
  body: empty,
  params: empty,
  query: z.object({ mode: modeSchema.optional(), recipeId: z.coerce.number().int().positive(), scale: decimalString.optional(), targetUnits: z.coerce.number().int().positive().optional(), lines: z.string().optional() })
});
const batchFields = z.object({
  mode: modeSchema.optional(),
  templateId: z.number().int().positive().optional(),
  sourceBatchId: z.number().int().positive().optional(),
  recipeId: z.number().int().positive().optional(),
  productId: z.number().int().positive().optional(),
  batchDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  scale: decimalString.optional(),
  targetUnits: z.number().int().positive().optional(),
  overheadCostRwf: decimalString.optional(),
  lines: z.array(lineSchema).optional(),
  outputs: z.array(outputSchema).optional()
}).strict().refine((body) => Boolean(body.templateId || body.sourceBatchId || body.recipeId || body.productId), {
  message: "Choose a product, a template, a recipe or a previous batch", path: ["templateId"]
}).refine((body) => [body.templateId, body.sourceBatchId, body.recipeId, body.productId].filter(Boolean).length <= 1, {
  message: "Use one batch path at a time", path: ["templateId"]
}).refine((body) => Boolean(body.templateId || body.sourceBatchId || body.recipeId) || ((body.lines?.length ?? 0) > 0 && (body.outputs?.length ?? 0) > 0), {
  message: "A new batch needs lines and outputs", path: ["lines"]
});
const batchSchema = z.object({ body: batchFields, params: empty, query: empty });
const detailSchema = z.object({ body: empty, params: z.object({ id: z.coerce.number().int().positive() }), query: empty });
const dateSchema = z.object({
  body: z.object({ batchDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict(),
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: empty
});

export function productionRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth, requireRole("admin", "worker"));

  router.get("/preview", validate(previewSchema), async (request, response, next) => { try {
    const preview = await previewBatch(db, (request.query.mode ?? "default") as BatchMode, {
      recipeId: Number(request.query.recipeId),
      scale: typeof request.query.scale === "string" ? request.query.scale : undefined,
      targetUnits: typeof request.query.targetUnits === "number" ? request.query.targetUnits : undefined
    });
    response.json(stripCostFields(preview, request.user?.role ?? "worker"));
  } catch (error) { next(error); } });
  router.post("/preview", validate(batchSchema), async (request, response, next) => { try {
    const preview = await previewBatch(db, request.body.mode ?? "default", request.body);
    response.json(stripCostFields(preview, request.user?.role ?? "worker"));
  } catch (error) { next(error); } });
  router.post("/", validate(batchSchema), async (request, response, next) => {
    try {
      const result = await logBatch(db, { ...request.body, actorUserId: request.user?.id ?? null });
      response.status(201).json(stripCostFields(result, request.user?.role ?? "worker"));
    } catch (error) { next(error); }
  });
  router.get("/", async (request, response, next) => { try {
    response.json(stripCostFields(await listProductionBatches(db), request.user?.role ?? "worker"));
  } catch (error) { next(error); } });
  router.get("/:id", validate(detailSchema), async (request, response, next) => {
    try { response.json(stripCostFields(await getProductionBatch(db, Number(request.params.id)), request.user?.role ?? "worker")); } catch (error) { next(error); }
  });
  router.patch("/:id", validate(dateSchema), async (request, response, next) => {
    try { response.json(stripCostFields(await updateBatchDate(db, Number(request.params.id), request.body.batchDate, request.user?.id ?? null), request.user?.role ?? "worker")); } catch (error) { next(error); }
  });
  router.delete("/:id", requireRole("admin"), validate(detailSchema), async (request, response, next) => {
    try { response.json(await deleteBatch(db, Number(request.params.id))); } catch (error) { next(error); }
  });
  return router;
}
