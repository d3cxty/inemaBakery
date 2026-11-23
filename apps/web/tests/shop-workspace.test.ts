import { describe, expect, it } from "vitest";
import { buildEndOfDayPayload, calculateSalesTotal, canRecordSales, getShopSections, isValidCount } from "../src/lib/shop-workspace";

describe("shop workspace", () => {
  it("hides sales from workers but keeps requests and transfers", () => {
    expect(canRecordSales("worker")).toBe(false);
    expect(canRecordSales("admin")).toBe(true);
    expect(canRecordSales("alimentation")).toBe(true);
    expect(getShopSections("worker").map((section) => section.href)).toEqual(["/requests", "/transfers"]);
    expect(getShopSections("alimentation").map((section) => section.href)).toEqual(["/requests", "/transfers", "/shop/stock"]);
    expect(getShopSections("admin").map((section) => section.href)).toEqual(["/requests", "/transfers", "/shop/stock"]);
  });

  it("builds end-of-day rows keyed by productId with separate counts and no revenue", () => {
    expect(buildEndOfDayPayload("2026-11-22", "", "", [{ productId: 11, unsoldUnits: 0, leftoverUnits: 2, wastageUnits: 0 }])).toEqual({
      date: "2026-11-22", countedCashRwf: "0", countedMomoRwf: "0",
      rows: [{ productId: 11, unsoldUnits: 0, leftoverUnits: 2, wastageUnits: 0 }]
    });
  });

  it("totals sold units from two product prices", () => {
    const products = [{ id: 1, priceRwf: "300" }, { id: 2, priceRwf: "500" }];
    expect(calculateSalesTotal(products, { 1: 2, 2: 3 })).toBe("2100");
    expect(calculateSalesTotal(products, {})).toBe("0");
  });

  it("does not count missing product prices as zero sales", () => {
    const products = [{ id: 1, priceRwf: "1500" }, { id: 2, priceRwf: null }];
    expect(calculateSalesTotal(products, { 1: 2, 2: 9 })).toBe("3000");
  });

  it("accepts empty counted amounts as zero but rejects malformed amounts", () => {
    expect(isValidCount("")).toBe(true);
    expect(isValidCount("12500")).toBe(true);
    expect(isValidCount("12.5")).toBe(true);
    expect(isValidCount("12.345")).toBe(false);
    expect(isValidCount("abc")).toBe(false);
  });

  it("keeps a reason when one is given and never adds sale revenue", () => {
    expect(buildEndOfDayPayload("2026-11-22", "12500", "0", [], "Short by one loaf")).toEqual({
      date: "2026-11-22", countedCashRwf: "12500", countedMomoRwf: "0",
      reason: "Short by one loaf", rows: []
    });
  });
});
