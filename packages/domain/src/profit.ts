import { Decimal } from "decimal.js";

export function batchProfit(input: { salePriceRwf: string | null | undefined; units: number | string; totalCostRwf: string }) {
  if (input.salePriceRwf === null || input.salePriceRwf === undefined) return null;
  const units = new Decimal(input.units);
  if (units.lte(0)) return null;
  return new Decimal(input.salePriceRwf).times(units).minus(input.totalCostRwf);
}
