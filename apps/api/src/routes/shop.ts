import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { endOfDay, getShopBalance, getShopSales, reconcile, replaceShopSales } from "../services/shop.js";

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const salesQuery = z.object({ body: z.object({}), params: z.object({}), query: z.object({ date: dateString }) });
const daySchema = z.object({
  body: z.object({
    rows: z.array(z.object({
      tierId: z.number().int().positive(),
      unitsSold: z.number().int().nonnegative(),
      paymentMethod: z.enum(["cash", "momo", "credit"])
    }))
  }),
  params: z.object({ date: dateString }),
  query: z.object({})
});
const endOfDaySchema = z.object({
  body: z.object({
    date: dateString,
    countedCashRwf: z.union([z.number().nonnegative(), z.string().regex(/^\d+(\.\d{1,2})?$/)]),
    countedMomoRwf: z.union([z.number().nonnegative(), z.string().regex(/^\d+(\.\d{1,2})?$/)]),
    reason: z.string().max(500).nullable().optional(),
    rows: z.array(z.object({
      tierId: z.number().int().positive(),
      unsoldUnits: z.number().int().nonnegative().optional(),
      leftoverUnits: z.number().int().nonnegative().optional(),
      wastageUnits: z.number().int().nonnegative().optional()
    })).default([])
  }),
  params: z.object({}),
  query: z.object({})
});

export function shopRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth, requireRole("admin", "alimentation"));

  router.get("/sales", validate(salesQuery), async (request, response, next) => {
    try { response.json(await getShopSales(db, String(request.query.date))); } catch (error) { next(error); }
  });

  router.put("/sales/day/:date", validate(daySchema), async (request, response, next) => {
    try {
      response.json(await replaceShopSales(db, String(request.params.date), request.body.rows, request.user?.id ?? 0));
    } catch (error) { next(error); }
  });

  router.post("/end-of-day", validate(endOfDaySchema), async (request, response, next) => {
    try {
      response.json(await endOfDay(db, {
        date: request.body.date,
        countedCashRwf: request.body.countedCashRwf,
        countedMomoRwf: request.body.countedMomoRwf,
        reason: request.body.reason ?? undefined,
        rows: request.body.rows,
        actorUserId: request.user?.id ?? 0
      }));
    } catch (error) { next(error); }
  });

  router.get("/balance/:tierId", async (request, response, next) => {
    try {
      const tierId = Number(request.params.tierId);
      if (!Number.isInteger(tierId) || tierId <= 0) {
        response.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid tier id" } });
        return;
      }
      response.json(await getShopBalance(db, tierId));
    } catch (error) { next(error); }
  });

  router.get("/reconcile/:date", async (request, response, next) => {
    try {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(request.params.date))) {
        response.status(400).json({ error: { code: "VALIDATION_ERROR", message: "Invalid date" } });
        return;
      }
      response.json(await reconcile(db, String(request.params.date)));
    } catch (error) { next(error); }
  });

  return router;
}
