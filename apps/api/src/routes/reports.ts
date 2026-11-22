import { Router } from "express";
import { z } from "zod";
import type { createDb } from "../db/client.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { byProduct, exportReport, getSettings, kigaliDate, summary, tiers, updateSettings, usage, ingredientCostShare } from "../services/reports.js";
import { ingredients, sales } from "../db/schema.js";
import { sql } from "drizzle-orm";

const range = z.object({ body: z.object({}), params: z.object({}), query: z.object({ from: z.string().date(), to: z.string().date() }) });
const settingsSchema = z.object({ body: z.object({ defaultLowStockThreshold: z.string().min(1).nullable() }), params: z.object({}), query: z.object({}) });
const exportRange = z.object({ body: z.object({}), params: z.object({}), query: z.object({ from: z.string().date(), to: z.string().date(), format: z.enum(["csv", "json"]).optional() }) });
const csv = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;

export function reportsRouter(db: ReturnType<typeof createDb>["db"]) {
  const router = Router();
  router.use(requireAuth, requireRole("admin"));
  router.get("/summary", validate(range), async (request, response, next) => { try { response.json(await summary(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/tiers", validate(range), async (request, response, next) => { try { response.json(await tiers(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/by-product", validate(range), async (request, response, next) => { try { response.json(await byProduct(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/by-tier", validate(range), async (request, response, next) => { try { response.json(await tiers(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/ingredient-cost-share", validate(range), async (request, response, next) => { try { response.json(await ingredientCostShare(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/dashboard/today", async (_request, response, next) => { try { const today = kigaliDate(); const [report, lowStock] = await Promise.all([summary(db, today, today), db.select({ id: ingredients.id, name: ingredients.name, currentStock: ingredients.currentStock, lowStockThreshold: ingredients.lowStockThreshold }).from(ingredients).where(sql`${ingredients.lowStockThreshold} is not null and ${ingredients.currentStock} <= ${ingredients.lowStockThreshold}`)]); response.json({ ...report, lowStock, priceMissing: (await db.select({ count: sql<number>`count(*)` }).from(ingredients).where(sql`${ingredients.unitCostRwf} is null`))[0]?.count ?? 0 }); } catch (error) { next(error); } });
  router.get("/unsold", validate(range), async (request, response, next) => { try { response.json((await tiers(db, String(request.query.from), String(request.query.to))).filter((row) => row.unsoldUnits > 0).map((row) => ({ tierId: row.tierId, productName: row.productName, label: row.label, units: row.unsoldUnits, value: row.unsoldValue }))); } catch (error) { next(error); } });
  router.get("/usage", validate(range), async (request, response, next) => { try { response.json(await usage(db, String(request.query.from), String(request.query.to))); } catch (error) { next(error); } });
  router.get("/settings", async (_request, response, next) => { try { response.json(await getSettings(db)); } catch (error) { next(error); } });
  router.patch("/settings", validate(settingsSchema), async (request, response, next) => { try { response.json(await updateSettings(db, request.body.defaultLowStockThreshold)); } catch (error) { next(error); } });
  router.get("/export", validate(exportRange), async (request, response, next) => {
    try {
      const from = String(request.query.from);
      const to = String(request.query.to);
      const format = request.query.format ?? "json";
      const report = await exportReport(db, from, to);
      if (format === "json") {
        response.json(report);
        return;
      }
      const rows: unknown[][] = [["row_type", "name", "tier", "units_produced", "units_sold", "revenue", "production_cost", "wastage_impact", "gross_profit", "margin_pct", "cost_to_revenue_pct", "ingredient", "cost_share_pct"]];
      rows.push(["summary", "", "", "", "", report.summary.revenue, report.summary.productionCost, report.summary.wastageImpact, report.summary.grossProfit, report.summary.marginPct, report.summary.costToRevenuePct, "", ""]);
      for (const row of report.products) rows.push(["product", row.productName, "", row.unitsProduced, row.unitsSold, row.revenue, row.productionCost, row.wastageImpact, row.grossProfit, row.marginPct, "", "", ""]);
      for (const row of report.tiers) rows.push(["tier", row.productName, row.label, row.unitsProduced, row.unitsSold, row.revenue, row.cost, row.unsoldValue, "", row.marginPct, "", "", ""]);
      for (const row of report.ingredients) rows.push(["ingredient", "", "", "", "", "", "", "", "", "", "", row.name, row.sharePct]);
      const body = rows.map((row) => row.map(csv).join(",")).join("\n");
      response.type("text/csv").attachment(`inema-bakery-report-${from}-${to}.csv`).send(body);
    } catch (error) { next(error); }
  });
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
