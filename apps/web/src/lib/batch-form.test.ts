import { describe, expect, it } from "vitest";
import {
  batchOutputSummary,
  buildBatchPayload,
  formatBatchProfit,
  outputsFromTemplate,
  type BatchFormValues,
  type ProductPriceRow
} from "./batch-form";
import { copy } from "./copy";

describe("batchOutputSummary", () => {
  const products: ProductPriceRow[] = [
    { id: 1, name: "Cake big", priceRwf: "500" },
    { id: 2, name: "Sandwich", priceRwf: "1500" }
  ];

  it("sums price x units with Decimal and keeps two decimal places", () => {
    expect(batchOutputSummary([
      { productId: "1", units: "3" },
      { productId: "2", units: "2", priceRwf: "1400" }
    ], products)).toEqual({ expectedSaleRwf: "4300", expectedSale: "RWF 4,300" });
  });

  it("shows N/A when any output has no price", () => {
    expect(batchOutputSummary([
      { productId: "1", units: "2" },
      { productId: "3", units: "1" }
    ], products)).toEqual({ expectedSaleRwf: null, expectedSale: copy.screens.zeroRevenue });
  });

  it("uses a per-output override only for that batch", () => {
    expect(batchOutputSummary([{ productId: "1", units: "2", priceRwf: "450" }], products).expectedSaleRwf).toBe("900");
    expect(products[0].priceRwf).toBe("500");
  });

  it("never prints NaN or Infinity for invalid units", () => {
    const summary = batchOutputSummary([{ productId: "1", units: "abc" }], products);
    expect(summary.expectedSale).toBe(copy.screens.zeroRevenue);
    expect(summary.expectedSale).not.toMatch(/NaN|Infinity/);
  });
});

describe("outputsFromTemplate", () => {
  it("prefills product-keyed outputs and leaves price to the product's current price", () => {
    expect(outputsFromTemplate([
      { productId: 7, units: 2 },
      { productId: 3, units: 5 }
    ])).toEqual([
      { productId: "7", units: "2" },
      { productId: "3", units: "5" }
    ]);
  });
});

describe("buildBatchPayload", () => {
  const base: BatchFormValues = {
    path: "scratch",
    productId: "3",
    batchDate: "2026-11-23",
    lines: [{ ingredientId: "12", qtyBase: "500", note: "Extra dough" }],
    outputs: [{ productId: "4", units: "20" }]
  };

  it("builds a scratch payload with product-keyed outputs and no sale tier fields", () => {
    const payload = buildBatchPayload({
      ...base,
      overheadCostRwf: "1500",
      outputs: [{ productId: "4", units: "20", priceRwf: "1400" }]
    });
    expect(payload).toEqual({
      productId: 3,
      batchDate: "2026-11-23",
      overheadCostRwf: "1500",
      lines: [{ ingredientId: 12, qtyBase: "500", note: "Extra dough" }],
      outputs: [{ productId: 4, units: 20, priceRwf: "1400" }]
    });
    expect(payload).not.toHaveProperty("saleTierId");
    expect(payload).not.toHaveProperty("salePriceRwf");
    expect(payload).not.toHaveProperty("saveAsTemplate");
  });

  it("omits blank optional fields and per-output overrides", () => {
    expect(buildBatchPayload({
      ...base,
      batchDate: "",
      overheadCostRwf: "",
      outputs: [{ productId: "4", units: "20", priceRwf: "" }]
    })).toEqual({
      productId: 3,
      lines: [{ ingredientId: 12, qtyBase: "500", note: "Extra dough" }],
      outputs: [{ productId: 4, units: 20 }]
    });
  });

  it("builds a template payload with one named template and priced outputs", () => {
    expect(buildBatchPayload({
      path: "template",
      templateId: "9",
      batchDate: "2026-11-24",
      lines: [{ ingredientId: "12", qtyBase: "1000" }],
      outputs: [
        { productId: "4", units: "2", priceRwf: "1500" },
        { productId: "5", units: "3" }
      ]
    })).toEqual({
      templateId: 9,
      batchDate: "2026-11-24",
      lines: [{ ingredientId: 12, qtyBase: "1000" }],
      outputs: [
        { productId: 4, units: 2, priceRwf: "1500" },
        { productId: 5, units: 3 }
      ]
    });
  });

  it("builds a previous-batch payload from product-keyed outputs", () => {
    const payload = buildBatchPayload({
      path: "previous",
      sourceBatchId: "7",
      lines: [
        { ingredientId: "12", qtyBase: "600" },
        { ingredientId: "15", qtyBase: "0.5", note: "Top up" }
      ],
      outputs: [{ productId: "4", units: "24", priceRwf: "1500" }]
    });
    expect(payload).toEqual({
      sourceBatchId: 7,
      lines: [
        { ingredientId: 12, qtyBase: "600" },
        { ingredientId: 15, qtyBase: "0.5", note: "Top up" }
      ],
      outputs: [{ productId: 4, units: 24, priceRwf: "1500" }]
    });
    expect(payload).not.toHaveProperty("productId");
    expect(payload).not.toHaveProperty("tierId");
  });

  it("rejects a path without its required source", () => {
    expect(() => buildBatchPayload({ ...base, path: "previous", sourceBatchId: "" })).toThrow();
    expect(() => buildBatchPayload({ ...base, path: "template", templateId: "" })).toThrow();
    expect(() => buildBatchPayload({ ...base, productId: "" })).toThrow();
  });

  it("requires positive integer output units with the number error", () => {
    expect(() => buildBatchPayload({ ...base, outputs: [{ productId: "4", units: "0" }] })).toThrow(copy.production.invalidNumber);
    expect(() => buildBatchPayload({ ...base, outputs: [{ productId: "4", units: "1.5" }] })).toThrow(copy.production.invalidNumber);
    expect(() => buildBatchPayload({ ...base, outputs: [{ productId: "4", units: "-2" }] })).toThrow(copy.production.invalidNumber);
  });

  it("rejects a per-output override with more than two decimals", () => {
    expect(() => buildBatchPayload({ ...base, outputs: [{ productId: "4", units: "2", priceRwf: "1500.999" }] })).toThrow(copy.production.invalidNumber);
  });
});

describe("formatBatchProfit", () => {
  it("formats a frozen profit snapshot and shows N/A for a missing one", () => {
    expect(formatBatchProfit("3500")).toBe("RWF 3,500");
    expect(formatBatchProfit("-250.5")).toBe("RWF -251");
    expect(formatBatchProfit(null)).toBe(copy.screens.zeroRevenue);
    expect(formatBatchProfit("not-a-number")).toBe(copy.screens.zeroRevenue);
  });
});
