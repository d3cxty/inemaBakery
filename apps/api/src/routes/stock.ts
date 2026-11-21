import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { adjustStock, listMovements, logWastage, restock } from "../services/stock.js";

const empty = z.object({});
const restockSchema = z.object({ body: z.object({ ingredientId: z.number().int().positive(), qtyBase: z.string(), purchaseTotalRwf: z.string().nullable() }), params: empty, query: empty });
const adjustSchema = z.object({ body: z.object({ ingredientId: z.number().int().positive(), newQtyBase: z.string(), reason: z.string().min(1) }), params: empty, query: empty });
const wastageSchema = z.object({ body: z.object({ ingredientId: z.number().int().positive(), qtyBase: z.string(), reason: z.string().min(1) }), params: empty, query: empty });
export function stockRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.post("/restock", validate(restockSchema), async (request, response, next) => { try { response.json(await restock(db, request.body)); } catch (error) { next(error); } });
  router.post("/adjust", validate(adjustSchema), async (request, response, next) => { try { response.json(await adjustStock(db, request.body.ingredientId, request.body.newQtyBase, request.body.reason)); } catch (error) { next(error); } });
  router.post("/wastage", validate(wastageSchema), async (request, response, next) => { try { response.json(await logWastage(db, request.body.ingredientId, request.body.qtyBase, request.body.reason)); } catch (error) { next(error); } });
  router.get("/movements", async (request, response, next) => { try { response.json(await listMovements(db, Number(request.query.ingredientId))); } catch (error) { next(error); } });
  return router;
}
