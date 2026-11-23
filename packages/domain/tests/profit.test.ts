import { describe, expect, it } from "vitest";
import { batchProfit, batchSaleSummary } from "../src/profit.js";

describe("batchProfit", () => {
  it("subtracts frozen batch cost from frozen selling price times units", () => {
    expect(batchProfit({ salePriceRwf: "1500", units: 40, totalCostRwf: "42500" })?.toString()).toBe("17500");
  });

  it("handles decimal units and prices without float drift", () => {
    expect(batchProfit({ salePriceRwf: "0.10", units: 3, totalCostRwf: "0.15" })?.toString()).toBe("0.15");
  });

  it("returns null when the selling price is zero (no realized revenue)", () => {
    expect(batchProfit({ salePriceRwf: "0", units: 40, totalCostRwf: "100" })).toBeNull();
    expect(batchProfit({ salePriceRwf: "0.00", units: 40, totalCostRwf: "100" })).toBeNull();
  });

  it("returns null when the selling price is missing", () => {
    expect(batchProfit({ salePriceRwf: null, units: 40, totalCostRwf: "100" })).toBeNull();
  });

  it("returns null when no units were produced", () => {
    expect(batchProfit({ salePriceRwf: "1500", units: 0, totalCostRwf: "100" })).toBeNull();
  });
});

describe("batchSaleSummary", () => {
  it("sums every priced output and subtracts total production cost", () => {
    expect(batchSaleSummary([
      { priceRwf: "1500", units: 2 },
      { priceRwf: "500", units: 3 }
    ], "1000")).toEqual({ expectedSaleRwf: "4500", profitRwf: "3500" });
  });

  it("returns null expected sale and profit when any output price is missing", () => {
    expect(batchSaleSummary([
      { priceRwf: "1500", units: 2 },
      { priceRwf: null, units: 3 }
    ], "1000")).toEqual({ expectedSaleRwf: null, profitRwf: null });
  });

  it("keeps a zero-unit expected total and a negative profit", () => {
    expect(batchSaleSummary([{ priceRwf: "1500", units: 0 }], "100"))
      .toEqual({ expectedSaleRwf: "0", profitRwf: "-100" });
  });
});
