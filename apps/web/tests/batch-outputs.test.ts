import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  batchOutputSummary,
  buildBatchPayload,
  formatBatchProfit,
  outputsFromTemplate
} from "../src/lib/batch-form";
import { copy } from "../src/lib/copy";

const webRoot = resolve(__dirname, "..");
const source = (path: string) => readFileSync(resolve(webRoot, path), "utf8");
const form = source("src/app/production/new/page.tsx");
const detail = source("src/app/production/[id]/page.tsx");

describe("batch output editor", () => {
  it("prefills two named outputs when a template is picked", () => {
    expect(outputsFromTemplate([
      { productId: 11, units: 2 },
      { productId: 12, units: 3 }
    ])).toEqual([
      { productId: "11", units: "2" },
      { productId: "12", units: "3" }
    ]);
    expect(form).toContain('useApiResource<Template[]>(ready ? "/batch-templates" : null)');
    expect(form).toContain("outputsFromTemplate(template.outputs)");
    expect(form).toContain("copy.production.chooseTemplate");
  });

  it("shows template names and previous batch dates in the selectors", () => {
    expect(form).toContain("copy.production.useTemplate");
    expect(form).toContain("copy.production.previousBatch");
    expect(form).toContain("copy.production.fromScratch");
    expect(form).toContain("${copy.production.batchLabel} ${batch.id} · ${batch.batchDate}");
  });

  it("updates expected sale with Decimal and shows N/A when a price is missing", () => {
    const products = [
      { id: 11, priceRwf: "1500" },
      { id: 12, priceRwf: "500" }
    ];
    expect(batchOutputSummary([
      { productId: "11", units: "2" },
      { productId: "12", units: "3" }
    ], products).expectedSale).toBe("RWF 4,500");
    expect(batchOutputSummary([
      { productId: "11", units: "2" },
      { productId: "13", units: "1" }
    ], products).expectedSale).toBe(copy.screens.zeroRevenue);
    expect(form).toContain("batchOutputSummary(values.outputs, products)");
    expect(form).toContain("expectedSale.expectedSale");
  });

  it("keeps sale tier fields out of the form and the payload", () => {
    const payload = buildBatchPayload({
      path: "template",
      templateId: "1",
      batchDate: "2026-11-24",
      lines: [{ ingredientId: "2", qtyBase: "1000" }],
      outputs: [{ productId: "3", units: "4", priceRwf: "1500" }]
    });
    expect(JSON.stringify(payload)).not.toContain("saleTierId");
    expect(JSON.stringify(payload)).not.toContain("salePriceRwf");
    expect(JSON.stringify(payload)).not.toContain("saleUnits");
    expect(form).not.toContain("saleTierId");
    expect(form).not.toContain("salePriceRwf");
    expect(form).not.toContain("saleUnits");
    expect(form).not.toContain("saveAsTemplate");
    expect(form).not.toContain("toTierOptions");
  });

  it("shows expected sale to everyone and profit only to admins on detail", () => {
    expect(formatBatchProfit("3500")).toBe("RWF 3,500");
    expect(formatBatchProfit(null)).toBe(copy.screens.zeroRevenue);
    expect(detail).toContain("batchOutputSummary(batch.outputs, products)");
    expect(detail).toContain("expectedSale.expectedSale");
    expect(detail).toContain("{isAdmin && batch.profitRwf ? (");
    expect(detail).toContain("formatBatchProfit(batch.profitRwf)");
    expect(detail).not.toContain("batch.saleTierId");
  });

  it("keeps live conversions and low-stock warnings while saving stays allowed", () => {
    expect(form).toContain("copy.form.gramConversion");
    expect(form).toContain("copy.screens.lowStockWarning");
    expect(form).toContain('inputMode="decimal"');
    expect(form).toContain('inputMode="numeric"');
  });
});
