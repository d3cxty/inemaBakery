import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { createTier, listProducts, listTiers, updateTier } from "../services/products.js";

const empty = z.object({});
const tierSchema = z.object({
  body: z.object({
    productId: z.number().int().positive(),
    label: z.enum(["Standard", "Large"]),
    priceRwf: z.string().regex(/^\d+(\.\d+)?$/),
    effectiveDate: z.string().date().optional()
  }),
  params: empty,
  query: empty
});
const tierPatchSchema = z.object({
  body: z.object({
    label: z.enum(["Standard", "Large"]).optional(),
    priceRwf: z.string().regex(/^\d+(\.\d+)?$/).optional(),
    effectiveDate: z.string().date().optional()
  }).refine((body) => Object.keys(body).length > 0, { message: "At least one tier field is required" }),
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: empty
});

export function productsRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", async (_request, response, next) => {
    try { response.json(await listProducts(db)); } catch (error) { next(error); }
  });
  router.get("/tiers", async (_request, response, next) => {
    try { response.json(await listTiers(db)); } catch (error) { next(error); }
  });
  router.post("/tiers", requireRole("admin"), validate(tierSchema), async (request, response, next) => {
    try { response.status(201).json(await createTier(db, request.body)); } catch (error) { next(error); }
  });
  router.patch("/tiers/:id", requireRole("admin"), validate(tierPatchSchema), async (request, response, next) => {
    try { response.json(await updateTier(db, Number(request.params.id), request.body)); } catch (error) { next(error); }
  });
  return router;
}
