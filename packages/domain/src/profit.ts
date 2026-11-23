import { Decimal } from "decimal.js";

export function batchProfit(input: { salePriceRwf: string | null | undefined; units: number | string; totalCostRwf: string }) {
  if (input.salePriceRwf === null || input.salePriceRwf === undefined) return null;
  const price = new Decimal(input.salePriceRwf);
  if (!price.isFinite() || price.lte(0)) return null;
  const units = new Decimal(input.units);
  if (units.lte(0)) return null;
  return price.times(units).minus(input.totalCostRwf);
}
