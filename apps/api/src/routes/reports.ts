import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { getSettings, summary, tiers, updateSettings, usage } from "../services/reports.js";
import { ingredients, sales } from "../db/schema.js";
import { sql } from "drizzle-orm";

const range = z.object({ body: z.object({}), params: z.object({}), query: z.object({ from: z.string().date(), to: z.string().date() }) });
const settingsSchema = z.object({ body: z.object({ defaultLowStockThreshold: z.string().min(1).nullable() }), params: z.object({}), query: z.object({}) });
const csv = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;

export function reportsRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth, requireRole("admin"));
  router.get("/summary", validate(range), async (request, response, next) => { try { response.json(await summary(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/tiers", validate(range), async (request, response, next) => { try { response.json(await tiers(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/dashboard/today", async (_request, response, next) => { try { const today = new Date().toISOString().slice(0, 10); const [report, lowStock] = await Promise.all([summary(db, today, today), db.select({ id: ingredients.id, name: ingredients.name, currentStock: ingredients.currentStock, lowStockThreshold: ingredients.lowStockThreshold }).from(ingredients).where(sql`${ingredients.lowStockThreshold} is not null and ${ingredients.currentStock} <= ${ingredients.lowStockThreshold}`)]); response.json({ ...report, lowStock, priceMissing: (await db.select({ count: sql<number>`count(*)` }).from(ingredients).where(sql`${ingredients.unitCostRwf} is null`))[0]?.count ?? 0 }); } catch (error) { next(error); } });
  router.get("/unsold", validate(range), async (request, response, next) => { try { response.json((await tiers(db, String(request.query.from), String(request.query.to))).filter((row) => row.unsoldUnits > 0).map((row) => ({ tierId: row.tierId, productName: row.productName, label: row.label, units: row.unsoldUnits, value: row.unsoldValue }))); } catch (error) { next(error); } });
  router.get("/usage", validate(range), async (request, response, next) => { try { response.json(await usage(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/settings", async (_request, response, next) => { try { response.json(await getSettings(db)); } catch (error) { next(error); } });
  router.patch("/settings", validate(settingsSchema), async (request, response, next) => { try { response.json(await updateSettings(db, request.body.defaultLowStockThreshold)); } catch (error) { next(error); } });
  router.get("/export/all.csv", async (_request, response, next) => {
    try {
      const rows = await db.select().from(sales);
      const header = "type,sale_date,tier_id,units_sold,unit_price_rwf,total_revenue_rwf,payment_method";
      const body = rows.map((row) => ["sale", row.saleDate, row.tierId, row.unitsSold, row.unitPriceRwf, row.totalRevenueRwf, row.paymentMethod].map(csv).join(","));
      response.type("text/csv").attachment("inema-bakery-export.csv").send([header, ...body].join("\n"));
    } catch (error) { next(error); }
  });
  return router;
}
