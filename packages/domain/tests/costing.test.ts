import { Decimal } from "decimal.js";
import { describe, expect, it } from "vitest";
import { batchCost, profit, safePercent, tierUnitCosts } from "../src/costing.js";

describe("costing", () => {
  it("calculates known and incomplete batch costs", () => {
    const result = batchCost([
      { ingredientId: 1, qtyBase: 4000, unitCost: 1.32 },
      { ingredientId: 2, qtyBase: 270, unitCost: 3.055 },
      { ingredientId: 3, qtyBase: 10, unitCost: null }
    ], 800);
    expect(result.ingredientCost.toString()).toBe("6104.85");
    expect(result.totalCost.toString()).toBe("6904.85");
    expect(result.complete).toBe(false);
    expect(result.missingIngredientIds).toEqual([3]);
  });
  it("allocates cost by tier revenue weight", () => {
    const costs = tierUnitCosts(24007, [{ tierId: 1, units: 40, priceRwf: 500 }, { tierId: 2, units: 85, priceRwf: 200 }]);
    expect(costs.get(1)?.toDecimalPlaces(2).toString()).toBe("324.42");
    expect(costs.get(2)?.toDecimalPlaces(2).toString()).toBe("129.77");
  });
  it("returns null for safe percentages with zero denominators", () => {
    expect(safePercent(10, 0)).toBeNull();
    expect(safePercent(1, 4)?.toString()).toBe("25");
  });
  it("calculates profit and margin", () => {
    const result = profit("127500", "66334.95");
    expect(result.grossProfit.toDecimalPlaces(2).toString()).toBe("61165.05");
    expect(result.marginPct?.toDecimalPlaces(2).toString()).toBe("47.97");
    expect(profit(0, 10).marginPct).toBeNull();
    expect(new Decimal("0.1").plus("0.2").toString()).toBe("0.3");
  });
});
