import { describe, expect, it } from "vitest";
import { batchProfitSummary, buildBatchPayload, type BatchFormValues } from "./batch-form";
import { copy } from "./copy";

describe("batchProfitSummary", () => {
  it("shows the frozen profit snapshot instead of recomputing from live prices", () => {
    expect(batchProfitSummary({ profitRwf: "1234.56", salePriceRwf: "1500", saleUnits: 40 })).toEqual({
      profit: "RWF 1,235",
      salePrice: "RWF 1,500",
      saleUnits: "40"
    });
  });

  it("shows a missing price and N/A instead of a zero profit", () => {
    expect(batchProfitSummary({ profitRwf: "0", salePriceRwf: null, saleUnits: 40 })).toEqual({
      profit: "N/A",
      salePrice: "price missing",
      saleUnits: "40"
    });
  });

  it("shows N/A for zero sale units even when a price is present", () => {
    expect(batchProfitSummary({ profitRwf: "0", salePriceRwf: "1500", saleUnits: 0 })).toEqual({
      profit: "N/A",
      salePrice: "RWF 1,500",
      saleUnits: "0"
    });
  });

  it("never prints NaN or Infinity for an invalid profit snapshot", () => {
    const summary = batchProfitSummary({ profitRwf: "not-a-number", salePriceRwf: "1500", saleUnits: 2 });
    expect(summary.profit).toBe("N/A");
    expect(summary.profit).not.toMatch(/NaN|Infinity/);
  });

  it("keeps a negative profit visible", () => {
    expect(batchProfitSummary({ profitRwf: "-250.5", salePriceRwf: "1500", saleUnits: 1 }).profit).toBe("RWF -251");
  });
});

describe("buildBatchPayload", () => {
  const base: BatchFormValues = {
    path: "scratch",
    productId: "3",
    batchDate: "2026-11-23",
    lines: [{ ingredientId: "12", qtyBase: "500", note: "Extra dough" }],
    outputs: [{ tierId: "4", units: "20" }]
  };

  it("builds a scratch payload with explicit lines and outputs", () => {
    expect(buildBatchPayload({ ...base, overheadCostRwf: "1500", saleTierId: "4", salePriceRwf: "1500", saleUnits: "20", saveAsTemplate: true })).toEqual({
      productId: 3,
      batchDate: "2026-11-23",
      overheadCostRwf: "1500",
      saleTierId: 4,
      salePriceRwf: "1500",
      saleUnits: 20,
      saveAsTemplate: true,
      lines: [{ ingredientId: 12, qtyBase: "500", note: "Extra dough" }],
      outputs: [{ tierId: 4, units: 20 }]
    });
  });

  it("allows zero sale units but rejects negative counts", () => {
    expect(buildBatchPayload({ ...base, saleUnits: "0" }).saleUnits).toBe(0);
    expect(() => buildBatchPayload({ ...base, saleUnits: "-1" })).toThrow();
  });

  it("builds a previous-batch payload without a product or recipe id", () => {
    const payload = buildBatchPayload({
      path: "previous",
      sourceBatchId: "7",
      lines: [
        { ingredientId: "12", qtyBase: "600" },
        { ingredientId: "15", qtyBase: "0.5", note: "Top up" }
      ],
      outputs: [{ tierId: "4", units: "24" }]
    });
    expect(payload).toEqual({
      sourceBatchId: 7,
      lines: [
        { ingredientId: 12, qtyBase: "600" },
        { ingredientId: 15, qtyBase: "0.5", note: "Top up" }
      ],
      outputs: [{ tierId: 4, units: 24 }]
    });
    expect(payload).not.toHaveProperty("productId");
    expect(payload).not.toHaveProperty("recipeId");
  });

  it("omits blank optional fields and unsaved template flags", () => {
    expect(buildBatchPayload({ ...base, batchDate: "", overheadCostRwf: "", salePriceRwf: "", saleUnits: "", saleTierId: "", saveAsTemplate: false })).toEqual({
      productId: 3,
      lines: [{ ingredientId: 12, qtyBase: "500", note: "Extra dough" }],
      outputs: [{ tierId: 4, units: 20 }]
    });
  });

  it("rejects a path without its required source", () => {
    expect(() => buildBatchPayload({ ...base, path: "previous", sourceBatchId: "" })).toThrow();
    expect(() => buildBatchPayload({ ...base, productId: "" })).toThrow();
  });

  it("requires positive integer output units with the number error", () => {
    expect(() => buildBatchPayload({ ...base, outputs: [{ tierId: "4", units: "0" }] })).toThrow(copy.production.invalidNumber);
    expect(() => buildBatchPayload({ ...base, outputs: [{ tierId: "4", units: "1.5" }] })).toThrow(copy.production.invalidNumber);
    expect(() => buildBatchPayload({ ...base, outputs: [{ tierId: "4", units: "-2" }] })).toThrow(copy.production.invalidNumber);
  });
});
