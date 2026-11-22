import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { confirmShopTransfer, createShopTransfer, getShopTransfer, listShopTransfers } from "../services/transfers.js";

const empty = z.object({});
const createSchema = z.object({
  body: z.object({
    batchId: z.number().int().positive(),
    productionRequestId: z.number().int().positive().nullable().optional(),
    tierId: z.number().int().positive(),
    unitsSent: z.number().int().positive()
  }),
  params: empty,
  query: empty
});
const idSchema = z.object({ body: empty, params: z.object({ id: z.coerce.number().int().positive() }), query: empty });

export function transfersRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.get("/", async (_request, response, next) => { try { response.json(await listShopTransfers(db)); } catch (error) { next(error); } });
  router.get("/:id", validate(idSchema), async (request, response, next) => {
    try { response.json(await getShopTransfer(db, Number(request.params.id))); } catch (error) { next(error); }
  });
  router.post("/", requireRole("admin", "worker"), validate(createSchema), async (request, response, next) => {
    try {
      const row = await createShopTransfer(db, { ...request.body, actorUserId: request.user?.id ?? 0 });
      response.status(201).json(row);
    } catch (error) { next(error); }
  });
  router.post("/:id/confirm", requireRole("admin", "alimentation"), validate(idSchema), async (request, response, next) => {
    try { response.json(await confirmShopTransfer(db, Number(request.params.id), request.user?.id ?? 0)); } catch (error) { next(error); }
  });
  return router;
}
