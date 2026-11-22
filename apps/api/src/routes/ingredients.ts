import { ingredientUpdateSchema, ingredientWriteSchema } from "@inema/domain";
import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRole, stripCostFields } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { bulkUpdatePrices, createIngredient, deleteIngredient, getIngredient, importPrices, listIngredients, updateIngredient, updateIngredientPrice } from "../services/ingredients.js";
import type { createDb } from "../db/client.js";

const createSchema = z.object({ body: ingredientWriteSchema, params: z.object({}), query: z.object({}) });
const updateSchema = z.object({
  body: ingredientUpdateSchema,
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: z.object({})
});
const priceSchema = z.object({ body: z.object({ purchasePriceRwf: z.string().regex(/^\d+(\.\d+)?$/) }), params: z.object({ id: z.coerce.number().int().positive() }), query: z.object({}) });
const listSchema = z.object({ body: z.object({}), params: z.object({}), query: z.object({ search: z.string().optional(), filter: z.enum(["low", "missing-price"]).optional() }) });
const detailSchema = z.object({ body: z.object({}), params: z.object({ id: z.coerce.number().int().positive() }), query: z.object({}) });
const bulkSchema = z.object({ body: z.object({ rows: z.array(z.object({ ingredientId: z.number().int().positive(), purchasePriceRwf: z.string().regex(/^\d+(\.\d+)?$/) })).min(1) }), params: z.object({}), query: z.object({}) });
const importSchema = z.object({ body: z.object({ csv: z.string().min(1).max(1_048_576) }), params: z.object({}), query: z.object({ preview: z.enum(["true", "false"]).default("true") }) });

export function ingredientsRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", requireRole("admin", "worker", "alimentation"), validate(listSchema), async (request, response, next) => {
    try { const payload = await listIngredients(db, typeof request.query.search === "string" ? request.query.search : undefined, request.query.filter === "low" || request.query.filter === "missing-price" ? request.query.filter : undefined); response.json(stripCostFields(payload, request.user?.role ?? "worker") as unknown); } catch (error) { next(error); }
  });
  router.post("/", requireRole("admin"), validate(createSchema), async (request, response, next) => {
    try { response.status(201).json(await createIngredient(db, request.body)); } catch (error) { next(error); }
  });
  router.get("/:id", requireRole("admin", "worker", "alimentation"), validate(detailSchema), async (request, response, next) => {
    try { const payload = await getIngredient(db, Number(request.params.id)); response.json(stripCostFields(payload, request.user?.role ?? "worker") as unknown); } catch (error) { next(error); }
  });
  router.patch("/:id/price", requireRole("admin"), validate(priceSchema), async (request, response, next) => {
    try { response.json(await updateIngredientPrice(db, Number(request.params.id), request.body.purchasePriceRwf)); } catch (error) { next(error); }
  });
  router.patch("/:id", requireRole("admin"), validate(updateSchema), async (request, response, next) => {
    try { response.json(await updateIngredient(db, Number(request.params.id), request.body)); } catch (error) { next(error); }
  });
  router.delete("/:id", requireRole("admin"), validate(detailSchema), async (request, response, next) => {
    try { response.json(await deleteIngredient(db, Number(request.params.id))); } catch (error) { next(error); }
  });
  router.post("/prices/bulk", requireRole("admin"), validate(bulkSchema), async (request, response, next) => {
    try { response.json(await bulkUpdatePrices(db, request.body.rows)); } catch (error) { next(error); }
  });
  router.get("/prices/export.csv", async (_request, response, next) => {
    try {
      const rows = await listIngredients(db);
      const csv = ["name,purchase_unit_type,purchase_price_rwf", ...rows.map((row) => `${row.name},${row.purchaseUnitType},${row.purchasePriceRwf ?? ""}`)].join("\n");
      response.type("text/csv").attachment("prices.csv").send(csv);
    } catch (error) { next(error); }
  });
  router.post("/prices/import", requireRole("admin"), validate(importSchema), async (request, response, next) => {
    try { response.json(await importPrices(db, request.body.csv, request.query.preview !== "false")); } catch (error) { next(error); }
  });
  return router;
}
