import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { bulkUpdatePrices, createIngredient, getIngredient, importPrices, listIngredients, updateIngredientPrice } from "../services/ingredients.js";
import type { createDb } from "../db/client.js";

const createSchema = z.object({ body: z.object({
  name: z.string().min(1).max(100), purchaseUnitType: z.enum(["kg", "g", "sack", "packet", "litre", "ml", "piece", "tray"]),
  size: z.string().optional(), packetBase: z.enum(["g", "ml", "pc"]).optional(), purchasePriceRwf: z.string().optional(), startingStock: z.string().optional()
}), params: z.object({}), query: z.object({}) });
const priceSchema = z.object({ body: z.object({ purchasePriceRwf: z.string().regex(/^\d+(\.\d+)?$/) }), params: z.object({ id: z.coerce.number().int().positive() }), query: z.object({}) });
const listSchema = z.object({ body: z.object({}), params: z.object({}), query: z.object({ search: z.string().optional(), filter: z.enum(["low", "missing-price"]).optional() }) });
const detailSchema = z.object({ body: z.object({}), params: z.object({ id: z.coerce.number().int().positive() }), query: z.object({}) });
const bulkSchema = z.object({ body: z.object({ rows: z.array(z.object({ ingredientId: z.number().int().positive(), purchasePriceRwf: z.string().regex(/^\d+(\.\d+)?$/) })).min(1) }), params: z.object({}), query: z.object({}) });
const importSchema = z.object({ body: z.object({ csv: z.string().min(1) }), params: z.object({}), query: z.object({ preview: z.enum(["true", "false"]).default("true") }) });

export function ingredientsRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", validate(listSchema), async (request, response, next) => {
    try { response.json(await listIngredients(db, typeof request.query.search === "string" ? request.query.search : undefined, request.query.filter === "low" || request.query.filter === "missing-price" ? request.query.filter : undefined)); } catch (error) { next(error); }
  });
  router.post("/", validate(createSchema), async (request, response, next) => {
    try { response.status(201).json(await createIngredient(db, request.body)); } catch (error) { next(error); }
  });
  router.get("/:id", validate(detailSchema), async (request, response, next) => {
    try { response.json(await getIngredient(db, Number(request.params.id))); } catch (error) { next(error); }
  });
  router.patch("/:id/price", validate(priceSchema), async (request, response, next) => {
    try { response.json(await updateIngredientPrice(db, Number(request.params.id), request.body.purchasePriceRwf)); } catch (error) { next(error); }
  });
  router.post("/prices/bulk", validate(bulkSchema), async (request, response, next) => {
    try { response.json(await bulkUpdatePrices(db, request.body.rows)); } catch (error) { next(error); }
  });
  router.get("/prices/export.csv", async (_request, response, next) => {
    try {
      const rows = await listIngredients(db);
      const csv = ["name,purchase_unit_type,purchase_price_rwf", ...rows.map((row) => `${row.name},${row.purchaseUnitType},${row.purchasePriceRwf ?? ""}`)].join("\n");
      response.type("text/csv").attachment("prices.csv").send(csv);
    } catch (error) { next(error); }
  });
  router.post("/prices/import", validate(importSchema), async (request, response, next) => {
    try { response.json(await importPrices(db, request.body.csv, request.query.preview !== "false")); } catch (error) { next(error); }
  });
  return router;
}
