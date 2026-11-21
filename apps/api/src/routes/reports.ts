import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { summary, tiers } from "../services/reports.js";
import { sales } from "../db/schema.js";

const range = z.object({ body: z.object({}), params: z.object({}), query: z.object({ from: z.string(), to: z.string() }) });
export function reportsRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth);
  router.get("/summary", validate(range), async (request, response, next) => { try { response.json(await summary(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/tiers", validate(range), async (request, response, next) => { try { response.json(await tiers(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/dashboard/today", async (_request, response) => response.json({ revenue: "0", cost: "0", grossProfit: "0", marginPct: null, lowStock: [], priceMissing: 0 }));
  router.get("/unsold", validate(range), async (_request, response) => response.json([]));
  router.get("/usage", validate(range), async (_request, response) => response.json([]));
  router.get("/settings", async (_request, response) => response.json({ defaultLowStockThreshold: null }));
  router.patch("/settings", async (request, response) => response.json({ defaultLowStockThreshold: request.body.defaultLowStockThreshold ?? null }));
  router.get("/export/all.csv", async (_request, response, next) => {
    try {
      const rows = await db.select().from(sales);
      response.type("text/csv").attachment("inema-bakery-export.csv").send(["sale_date,tier_id,units_sold,unit_price_rwf,total_revenue_rwf,payment_method", ...rows.map((row) => `${row.saleDate},${row.tierId},${row.unitsSold},${row.unitPriceRwf},${row.totalRevenueRwf},${row.paymentMethod}`)].join("\n"));
    } catch (error) { next(error); }
  });
  return router;
}
