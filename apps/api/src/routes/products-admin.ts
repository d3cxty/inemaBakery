import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { createProduct, deleteProduct, deleteTier, updateProduct } from "../services/products-admin.js";

const empty = z.object({});
const createSchema = z.object({
  body: z.object({ name: z.string().trim().min(1).max(100), active: z.boolean().optional() }),
  params: empty,
  query: empty
});
const updateSchema = z.object({
  body: z.object({ name: z.string().trim().min(1).max(100).optional(), active: z.boolean().optional() })
    .refine((body) => Object.keys(body).length > 0, { message: "At least one product field is required" }),
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: empty
});
const detailSchema = z.object({ body: empty, params: z.object({ id: z.coerce.number().int().positive() }), query: empty });

export function adminProductsRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.post("/", requireRole("admin"), validate(createSchema), async (request, response, next) => {
    try { response.status(201).json(await createProduct(db, request.body)); } catch (error) { next(error); }
  });
  router.delete("/tiers/:id", requireRole("admin"), validate(detailSchema), async (request, response, next) => {
    try { response.json(await deleteTier(db, Number(request.params.id))); } catch (error) { next(error); }
  });
  router.patch("/:id", requireRole("admin"), validate(updateSchema), async (request, response, next) => {
    try { response.json(await updateProduct(db, Number(request.params.id), request.body)); } catch (error) { next(error); }
  });
  router.delete("/:id", requireRole("admin"), validate(detailSchema), async (request, response, next) => {
    try { response.json(await deleteProduct(db, Number(request.params.id))); } catch (error) { next(error); }
  });
  return router;
}
