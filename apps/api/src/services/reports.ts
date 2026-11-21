import { eq, sql } from "drizzle-orm";
import { Decimal } from "decimal.js";
import type { createDb } from "../db/client.js";
import {
  ingredients,
  productTiers,
  productionBatchOutputs,
  productionBatches,
  sales,
  settings,
  stockMovements
} from "../db/schema.js";
import { profit } from "@inema/domain";

type Db = ReturnType<typeof createDb>["db"];
type TierTotals = { tierId: number; label: string; productName: string; unitsProduced: number; unitsSold: number; revenue: string; cost: string; unsoldUnits: number; unsoldValue: string; marginPct: string | null };

function inRange(column: unknown, from: string, to: string) {
  return sql`${column} between ${from} and ${to}`;
}

export function calculateTierCost(totalCost: string, outputs: Array<{ tierId: number; units: number; price: string }>) {
  const totalRevenue = outputs.reduce((sum, output) => sum.plus(new Decimal(output.units).times(output.price)), new Decimal(0));
  return outputs.map((output) => ({
    tierId: output.tierId,
    cost: totalRevenue.isZero() ? new Decimal(0) : new Decimal(totalCost).times(new Decimal(output.units).times(output.price)).div(totalRevenue)
  }));
}

export async function tierReport(db: Db, from: string, to: string): Promise<TierTotals[]> {
  const [batches, outputs, tierRows, soldRows] = await Promise.all([
    db.select().from(productionBatches).where(inRange(productionBatches.batchDate, from, to)),
    db.select().from(productionBatchOutputs),
    db.select({ id: productTiers.id, label: productTiers.label, price: productTiers.priceRwf, productName: sql<string>`(select name from products where products.id = ${productTiers.productId})` }).from(productTiers),
    db.select({ tierId: sales.tierId, units: sql<number>`coalesce(sum(${sales.unitsSold}), 0)`, revenue: sql<string>`coalesce(sum(${sales.totalRevenueRwf}), 0)` }).from(sales).where(inRange(sales.saleDate, from, to)).groupBy(sales.tierId)
  ]);
  const tierById = new Map(tierRows.map((row) => [row.id, row]));
  const soldById = new Map(soldRows.map((row) => [row.tierId, row]));
  const result = new Map<number, TierTotals>();
  for (const batch of batches) {
    const batchOutputs = outputs.filter((output) => output.batchId === batch.id).map((output) => {
      const tier = tierById.get(output.tierId);
      return { tierId: output.tierId, units: output.units, price: tier?.price ?? "0" };
    });
    const allocations = calculateTierCost(batch.totalProductionCostRwf, batchOutputs);
    for (const output of batchOutputs) {
      const tier = tierById.get(output.tierId);
      if (!tier) continue;
      const current = result.get(output.tierId) ?? { tierId: output.tierId, label: tier.label, productName: tier.productName, unitsProduced: 0, unitsSold: 0, revenue: "0", cost: "0", unsoldUnits: 0, unsoldValue: "0", marginPct: null };
      current.unitsProduced += output.units;
      current.cost = new Decimal(current.cost).plus(allocations.find((allocation) => allocation.tierId === output.tierId)?.cost ?? 0).toDecimalPlaces(2).toString();
      result.set(output.tierId, current);
    }
  }
  for (const row of result.values()) {
    const sold = soldById.get(row.tierId);
    row.unitsSold = Number(sold?.units ?? 0);
    row.revenue = String(sold?.revenue ?? "0");
    row.unsoldUnits = Math.max(0, row.unitsProduced - row.unitsSold);
    row.unsoldValue = new Decimal(row.unsoldUnits).times(tierById.get(row.tierId)?.price ?? "0").toString();
    const soldCost = row.unitsProduced === 0 ? new Decimal(0) : new Decimal(row.cost).times(row.unitsSold).div(row.unitsProduced);
    row.marginPct = profit(row.revenue, soldCost.toString()).marginPct?.toString() ?? null;
  }
  return [...result.values()];
}

export async function summary(db: Db, from: string, to: string) {
  const rows = await db.select({ revenue: sql<string>`coalesce(sum(${sales.totalRevenueRwf}), 0)` }).from(sales).where(inRange(sales.saleDate, from, to));
  const report = await tierReport(db, from, to);
  const cost = report.reduce((sum, row) => sum.plus(new Decimal(row.cost).times(row.unitsSold).div(Math.max(1, row.unitsProduced))), new Decimal(0));
  const revenue = rows[0]?.revenue ?? "0";
  const result = profit(revenue, cost.toDecimalPlaces(2).toString());
  return { revenue, cost: cost.toDecimalPlaces(2).toString(), grossProfit: result.grossProfit.toString(), marginPct: result.marginPct?.toString() ?? null, incompleteCost: report.some((row) => row.cost === "0" && row.unitsProduced > 0) };
}

export async function tiers(db: Db, from: string, to: string) {
  return tierReport(db, from, to);
}

export async function usage(db: Db, from: string, to: string) {
  const rows = await db.select({
    ingredientId: stockMovements.ingredientId,
    name: ingredients.name,
    quantity: sql<string>`abs(sum(${stockMovements.qtyDelta}))`,
    cost: sql<string>`coalesce(sum(${stockMovements.totalCostRwf}), sum(abs(${stockMovements.qtyDelta}) * coalesce(${stockMovements.unitCostAtMoveRwf}, 0)))`
  }).from(stockMovements).innerJoin(ingredients, eq(ingredients.id, stockMovements.ingredientId))
    .where(sql`${stockMovements.movementType} = 'production_use' and ${stockMovements.createdAt}::date between ${from} and ${to}`)
    .groupBy(stockMovements.ingredientId, ingredients.name);
  return rows;
}

export async function getSettings(db: Db) {
  const [row] = await db.select().from(settings).where(eq(settings.key, "defaultLowStockThreshold"));
  return { defaultLowStockThreshold: row?.value ?? null };
}

export async function updateSettings(db: Db, value: string | null) {
  await db.insert(settings).values({ key: "defaultLowStockThreshold", value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  return getSettings(db);
}
