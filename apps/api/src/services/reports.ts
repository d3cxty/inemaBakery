import { sql } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { productionBatches, sales } from "../db/schema.js";
import { profit } from "@inema/domain";

type Db = ReturnType<typeof createDb>["db"];
export async function summary(db: Db, from: string, to: string) {
  const rows = await db.select({ revenue: sql<string>`coalesce(sum(${sales.totalRevenueRwf}), 0)` }).from(sales).where(sql`${sales.saleDate} between ${from} and ${to}`);
  const costs = await db.select({ cost: sql<string>`coalesce(sum(${productionBatches.totalProductionCostRwf}), 0)` }).from(productionBatches).where(sql`${productionBatches.batchDate} between ${from} and ${to}`);
  const revenue = rows[0]?.revenue ?? "0";
  const cost = costs[0]?.cost ?? "0";
  const result = profit(revenue, cost);
  return { revenue, cost, grossProfit: result.grossProfit.toString(), marginPct: result.marginPct?.toString() ?? null };
}
export async function tiers(db: Db, from: string, to: string) {
  return db.select({ tierId: sales.tierId, unitsSold: sql<number>`sum(${sales.unitsSold})`, revenue: sql<string>`sum(${sales.totalRevenueRwf})` }).from(sales).where(sql`${sales.saleDate} between ${from} and ${to}`).groupBy(sales.tierId);
}
