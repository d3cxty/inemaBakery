import { eq, sql } from "drizzle-orm";
import { Decimal } from "decimal.js";
import type { createDb } from "../db/client.js";
import {
  ingredients,
  productTiers,
  productionBatchItems,
  productionBatchOutputs,
  productionBatches,
  sales,
  settings,
  stockMovements
} from "../db/schema.js";
import { profit, safePercent } from "@inema/domain";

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
    const batchOutputs = outputs.filter((output) => output.batchId === batch.id && output.tierId !== null).map((output) => {
      const tierId = output.tierId as number;
      const tier = tierById.get(tierId);
      return { tierId, units: output.units, price: tier?.price ?? "0" };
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
  const productionCost = report.reduce((sum, row) => {
    const soldCost = row.unitsProduced === 0 ? new Decimal(0) : new Decimal(row.cost).times(row.unitsSold).div(row.unitsProduced);
    return sum.plus(soldCost);
  }, new Decimal(0));
  const wastageImpact = report.reduce((sum, row) => {
    const unsoldCost = row.unitsProduced === 0 ? new Decimal(0) : new Decimal(row.cost).times(row.unsoldUnits).div(row.unitsProduced);
    return sum.plus(unsoldCost);
  }, new Decimal(0));
  const revenue = new Decimal(rows[0]?.revenue ?? "0");
  const cost = productionCost.toDecimalPlaces(2);
  const wastage = wastageImpact.toDecimalPlaces(2);
  const result = profit(revenue, cost);
  const marginPct = safePercent(result.grossProfit, revenue);
  const costToRevenuePct = safePercent(cost, revenue);
  return {
    revenue: revenue.toDecimalPlaces(2).toString(),
    productionCost: cost.toString(),
    wastageImpact: wastage.toString(),
    grossProfit: result.grossProfit.toDecimalPlaces(2).toString(),
    marginPct: marginPct?.toDecimalPlaces(2).toString() ?? null,
    costToRevenuePct: costToRevenuePct?.toDecimalPlaces(2).toString() ?? null,
    cost: cost.toString(),
    incompleteCost: report.some((row) => row.cost === "0" && row.unitsProduced > 0)
  };
}

export async function tiers(db: Db, from: string, to: string) {
  return tierReport(db, from, to);
}

export async function byProduct(db: Db, from: string, to: string) {
  const tiersReport = await tierReport(db, from, to);
  const result = new Map<string, { productName: string; unitsProduced: number; unitsSold: number; revenue: string; productionCost: string; wastageImpact: string }>();
  for (const row of tiersReport) {
    const current = result.get(row.productName) ?? { productName: row.productName, unitsProduced: 0, unitsSold: 0, revenue: "0", productionCost: "0", wastageImpact: "0" };
    current.unitsProduced += row.unitsProduced;
    current.unitsSold += row.unitsSold;
    current.revenue = new Decimal(current.revenue).plus(row.revenue).toDecimalPlaces(2).toString();
    const productionCost = row.unitsProduced === 0 ? new Decimal(0) : new Decimal(row.cost).times(row.unitsSold).div(row.unitsProduced);
    const wastageImpact = row.unitsProduced === 0 ? new Decimal(0) : new Decimal(row.cost).times(row.unsoldUnits).div(row.unitsProduced);
    current.productionCost = new Decimal(current.productionCost).plus(productionCost).toDecimalPlaces(2).toString();
    current.wastageImpact = new Decimal(current.wastageImpact).plus(wastageImpact).toDecimalPlaces(2).toString();
    result.set(row.productName, current);
  }
  return [...result.values()].map((row) => {
    const resultProfit = profit(row.revenue, row.productionCost);
    const marginPct = safePercent(resultProfit.grossProfit, row.revenue);
    return { ...row, grossProfit: resultProfit.grossProfit.toDecimalPlaces(2).toString(), marginPct: marginPct?.toDecimalPlaces(2).toString() ?? null };
  });
}

export async function ingredientCostShare(db: Db, from: string, to: string) {
  const rows = await db.select({
    ingredientId: productionBatchItems.ingredientId,
    name: ingredients.name,
    cost: sql<string>`coalesce(sum(${productionBatchItems.lineCostRwfSnapshot}), 0)`
  }).from(productionBatchItems)
    .innerJoin(productionBatches, eq(productionBatches.id, productionBatchItems.batchId))
    .innerJoin(ingredients, eq(ingredients.id, productionBatchItems.ingredientId))
    .where(inRange(productionBatches.batchDate, from, to))
    .groupBy(productionBatchItems.ingredientId, ingredients.name);
  const total = rows.reduce((sum, row) => sum.plus(row.cost), new Decimal(0));
  return rows.map((row) => {
    const cost = new Decimal(row.cost);
    const sharePct = safePercent(cost, total);
    return { ingredientId: row.ingredientId, name: row.name, cost: cost.toDecimalPlaces(2).toString(), sharePct: sharePct?.toDecimalPlaces(2).toString() ?? null };
  });
}

export function kigaliDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export async function exportReport(db: Db, from: string, to: string) {
  const [summaryRow, productRows, tierRows, ingredientRows] = await Promise.all([
    summary(db, from, to), byProduct(db, from, to), tiers(db, from, to), ingredientCostShare(db, from, to)
  ]);
  return {
    summary: summaryRow,
    products: productRows,
    tiers: tierRows,
    ingredients: ingredientRows
  };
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
