import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { createRecipe, deleteRecipe, getRecipe, getRecipeCostPreview, listRecipes, updateRecipe } from "../services/recipes.js";

const empty = z.object({});
const idSchema = z.object({ body: empty, params: z.object({ id: z.coerce.number().int().positive() }), query: empty });
const costSchema = z.object({ body: empty, params: z.object({ id: z.coerce.number().int().positive() }), query: z.object({ scale: z.coerce.number().positive().optional() }) });
const createSchema = z.object({ body: z.object({ productId: z.number().int().positive(), name: z.string().min(1), overheadLabel: z.string().optional(), overheadCostRwf: z.string().optional(), items: z.array(z.object({ ingredientId: z.number().int().positive(), qtyBase: z.string().optional(), qty: z.string().optional(), unit: z.enum(["kg", "g", "gram", "pc", "piece", "fraction", "flat"]).optional(), ingredientBaseUnit: z.enum(["gram", "piece", "fraction", "flat"]).optional(), overrideUnitCostRwf: z.string().optional(), note: z.string().optional() }).refine((item) => item.qtyBase !== undefined || item.qty !== undefined, { message: "Item quantity is required" })).optional(), yields: z.array(z.object({ tierId: z.number().int().positive(), units: z.number().int().positive() })).optional() }), params: empty, query: empty });
export function recipesRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", requireRole("admin", "worker"), async (_request, response, next) => { try { response.json(await listRecipes(db)); } catch (error) { next(error); } });
  router.post("/", requireRole("admin"), validate(createSchema), async (request, response, next) => { try { response.status(201).json(await createRecipe(db, request.body)); } catch (error) { next(error); } });
  router.put("/:id", requireRole("admin"), validate(createSchema.extend({ params: z.object({ id: z.coerce.number().int().positive() }) })), async (request, response, next) => { try { response.json(await updateRecipe(db, Number(request.params.id), request.body)); } catch (error) { next(error); } });
  router.delete("/:id", requireRole("admin"), validate(idSchema), async (request, response, next) => { try { await deleteRecipe(db, Number(request.params.id)); response.status(204).send(); } catch (error) { next(error); } });
  router.get("/:id", requireRole("admin", "worker"), validate(idSchema), async (request, response, next) => { try { response.json(await getRecipe(db, Number(request.params.id))); } catch (error) { next(error); } });
  router.get("/:id/cost", requireRole("admin", "worker"), validate(costSchema), async (request, response, next) => { try { const scale = typeof request.query.scale === "number" ? request.query.scale : 1; response.json(await getRecipeCostPreview(db, Number(request.params.id), scale)); } catch (error) { next(error); } });
  return router;
}
