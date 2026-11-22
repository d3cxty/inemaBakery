import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole, stripCostFields } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { adjustStock, listMovements, logWastage, restock } from "../services/stock.js";

const empty = z.object({});
const purchaseUnit = z.enum(["kg", "g", "sack", "packet", "litre", "ml", "piece", "tray"]);
const restockSchema = z.object({ body: z.object({ ingredientId: z.number().int().positive(), qty: z.string(), purchaseUnit, unitPriceRwf: z.string(), valuationMode: z.enum(["weighted_average", "latest", "manual"]).optional(), manualUnitCostRwf: z.string().nullable().optional() }), params: empty, query: empty });
const adjustSchema = z.object({ body: z.object({ ingredientId: z.number().int().positive(), newQtyBase: z.string(), reason: z.string().min(1) }), params: empty, query: empty });
const wastageSchema = z.object({ body: z.object({ ingredientId: z.number().int().positive(), qtyBase: z.string(), reason: z.string().min(1) }), params: empty, query: empty });
export function stockRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.post("/restock", requireRole("admin"), validate(restockSchema), async (request, response, next) => { try { response.json(await restock(db, { ...request.body, actorUserId: request.user?.id ?? null })); } catch (error) { next(error); } });
  router.post("/adjust", requireRole("admin"), validate(adjustSchema), async (request, response, next) => { try { response.json(await adjustStock(db, request.body.ingredientId, request.body.newQtyBase, request.body.reason, request.user?.id ?? null)); } catch (error) { next(error); } });
  router.post("/wastage", requireRole("admin", "worker"), validate(wastageSchema), async (request, response, next) => { try { response.json(await logWastage(db, request.body.ingredientId, request.body.qtyBase, request.body.reason, request.user?.id ?? null)); } catch (error) { next(error); } });
  router.get("/movements", requireRole("admin", "worker"), async (request, response, next) => { try { const payload = await listMovements(db, Number(request.query.ingredientId)); response.json(stripCostFields(payload, request.user?.role ?? "worker") as unknown); } catch (error) { next(error); } });
  return router;
}
