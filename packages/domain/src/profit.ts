import { Decimal } from "decimal.js";

export function batchSaleSummary(
  outputs: Array<{ priceRwf: string | null | undefined; units: number | string }>,
  totalCostRwf: string
) {
  if (outputs.some((output) => output.priceRwf === null || output.priceRwf === undefined)) {
    return { expectedSaleRwf: null, profitRwf: null };
  }
  const expected = outputs.reduce(
    (sum, output) => sum.plus(new Decimal(output.priceRwf as string).times(new Decimal(output.units))),
    new Decimal(0)
  ).toDecimalPlaces(2);
  return {
    expectedSaleRwf: expected.toString(),
    profitRwf: expected.minus(new Decimal(totalCostRwf)).toDecimalPlaces(2).toString()
  };
}

export function batchProfit(input: { salePriceRwf: string | null | undefined; units: number | string; totalCostRwf: string }) {
  if (input.salePriceRwf === null || input.salePriceRwf === undefined) return null;
  const price = new Decimal(input.salePriceRwf);
  if (!price.isFinite() || price.lte(0)) return null;
  const units = new Decimal(input.units);
  if (units.lte(0)) return null;
  return price.times(units).minus(input.totalCostRwf);
}
