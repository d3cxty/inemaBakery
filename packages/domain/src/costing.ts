import { Decimal } from "decimal.js";

export type CostItem = { ingredientId: number; qtyBase: Decimal.Value; unitCost: Decimal.Value | null; overrideUnitCost?: Decimal.Value | null };

export function effectiveUnitCost(override: Decimal.Value | null, ingredientUnitCost: Decimal.Value | null) {
  return override === null ? (ingredientUnitCost === null ? null : new Decimal(ingredientUnitCost)) : new Decimal(override);
}
export function lineCost(qtyBase: Decimal.Value, cost: Decimal.Value | null) { return cost === null ? null : new Decimal(qtyBase).times(cost); }
export function batchCost(items: CostItem[], overheadRwf: Decimal.Value) {
  const missingIngredientIds: number[] = [];
  let ingredientCost = new Decimal(0);
  for (const item of items) {
    const cost = effectiveUnitCost(item.overrideUnitCost ?? null, item.unitCost);
    const line = lineCost(item.qtyBase, cost);
    if (line === null) missingIngredientIds.push(item.ingredientId);
    else ingredientCost = ingredientCost.plus(line);
  }
  return { ingredientCost, totalCost: ingredientCost.plus(overheadRwf), complete: missingIngredientIds.length === 0, missingIngredientIds };
}
export function perUnitCost(totalCost: Decimal.Value, totalUnits: number) {
  if (totalUnits <= 0) throw new Error("total units must be greater than zero");
  return new Decimal(totalCost).dividedBy(totalUnits);
}
export function tierUnitCosts(totalCost: Decimal.Value, tiers: Array<{ tierId: number; units: number; priceRwf: Decimal.Value }>) {
  const revenue = tiers.reduce((sum, tier) => sum.plus(new Decimal(tier.units).times(tier.priceRwf)), new Decimal(0));
  if (revenue.isZero()) throw new Error("tier revenue must be greater than zero");
  return new Map(tiers.map((tier) => [tier.tierId, new Decimal(totalCost).times(new Decimal(tier.units).times(tier.priceRwf).dividedBy(revenue)).dividedBy(tier.units)]));
}
export function profit(revenue: Decimal.Value, cost: Decimal.Value) {
  const revenueDecimal = new Decimal(revenue);
  const grossProfit = revenueDecimal.minus(cost);
  return { grossProfit, marginPct: safePercent(grossProfit, revenueDecimal) };
}
export function safePercent(numerator: Decimal.Value, denominator: Decimal.Value): Decimal | null {
  const denominatorDecimal = new Decimal(denominator);
  return denominatorDecimal.isZero() ? null : new Decimal(numerator).dividedBy(denominatorDecimal).times(100);
}
export function weightedAverageCost(stock: Decimal.Value, oldCost: Decimal.Value | null, qtyAdded: Decimal.Value, purchaseTotal: Decimal.Value) {
  const currentStock = new Decimal(stock);
  const added = new Decimal(qtyAdded);
  if (added.lte(0)) throw new Error("quantity added must be greater than zero");
  if (currentStock.isZero() || oldCost === null) return new Decimal(purchaseTotal).dividedBy(added);
  return currentStock.times(oldCost).plus(purchaseTotal).dividedBy(currentStock.plus(added));
}
