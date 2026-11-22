import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { createProductionRequest, getProductionRequest, listProductionRequests, patchProductionRequest } from "../services/requests.js";

const empty = z.object({});
const createSchema = z.object({
  body: z.object({
    productId: z.number().int().positive(),
    tierId: z.number().int().positive(),
    quantity: z.number().int().positive(),
    notes: z.string().max(500).nullable().optional()
  }),
  params: empty,
  query: empty
});
const patchSchema = z.object({
  body: z.object({
    status: z.enum(["pending", "in_progress", "fulfilled", "cancelled"]),
    batchId: z.number().int().positive().optional()
  }).refine((body) => body.status !== "fulfilled" || typeof body.batchId === "number", {
    message: "A fulfilled production request requires a batchId",
    path: ["batchId"]
  }),
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: empty
});

export function requestsRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", async (request, response, next) => {
    try { response.json(await listProductionRequests(db, request.user?.id ?? 0, request.user?.role ?? "alimentation")); }
    catch (error) { next(error); }
  });
  router.get("/:id", validate(z.object({ body: empty, params: z.object({ id: z.coerce.number().int().positive() }), query: empty })), async (request, response, next) => {
    try {
      response.json(await getProductionRequest(db, Number(request.params.id), {
        userId: request.user?.id ?? 0,
        role: request.user?.role ?? "alimentation"
      }));
    } catch (error) { next(error); }
  });
  router.post("/", requireRole("admin", "alimentation"), validate(createSchema), async (request, response, next) => {
    try {
      const row = await createProductionRequest(db, { ...request.body, actorUserId: request.user?.id ?? 0 });
      response.status(201).json(row);
    } catch (error) { next(error); }
  });
  router.patch("/:id", requireRole("admin", "worker"), validate(patchSchema), async (request, response, next) => {
    try {
      const row = await patchProductionRequest(db, Number(request.params.id), { ...request.body, actorUserId: request.user?.id ?? 0 });
      response.json(row);
    } catch (error) { next(error); }
  });
  return router;
}
