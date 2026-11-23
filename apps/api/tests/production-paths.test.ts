import { describe, expect, it } from "vitest";
import {
  batchTemplateItems,
  batchTemplateOutputs,
  batchTemplates,
  ingredients,
  productionBatchItems,
  productionBatchOutputs,
  productionBatches,
  productTiers,
  products,
  productionRequests,
  shopTransfers,
  stockMovements
} from "../src/db/schema.js";
import {
  deleteBatch,
  logBatch,
  mergeBatchLines,
  previewBatch,
  updateBatchDate
} from "../src/services/production.js";

type Row = Record<string, unknown>;

function fakeDb(options: {
  select?: (table: unknown) => Row[];
  insert?: (table: unknown, values: Row) => void;
  update?: (table: unknown, values: Row) => void;
  remove?: (table: unknown) => void;
}) {
  let id = 100;
  const db = {
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
    select: () => ({ from: (table: unknown) => ({ where: async () => options.select?.(table) ?? [] }) }),
    insert: (table: unknown) => ({
      values: (values: Row | Row[]) => {
        const rows = Array.isArray(values) ? values : [values];
        for (const row of rows) options.insert?.(table, row);
        return { returning: async () => rows.map((row) => ({ id: id++, ...row })) };
      }
    }),
    update: (table: unknown) => ({
      set: (values: Row) => ({
        where: () => ({
          returning: async () => {
            options.update?.(table, values);
            return [{ id: 1, ...values }];
          }
        })
      })
    }),
    delete: (table: unknown) => ({
      where: () => ({
        returning: async () => {
          options.remove?.(table);
          return [{ id: 1 }];
        }
      })
    }),
    execute: async () => undefined
  };
  return db as never;
}

const sourceBatch: Row = {
  id: 7,
  batchDate: "2026-11-22",
  recipeId: null,
  productId: 1,
  mode: "custom",
  ingredientCostRwf: "500",
  overheadCostRwf: "500",
  totalProductionCostRwf: "1000",
  costComplete: true,
  saleTierId: 2,
  salePriceRwf: "100",
  saleUnits: 10,
  profitRwf: "0"
};

const sourceItems: Row[] = [
  { id: 1, batchId: 7, ingredientId: 1, qtyBase: "100", overrideUnitCostRwfSnapshot: null, note: null }
];
const sourceOutputs: Row[] = [{ id: 1, batchId: 7, tierId: 2, productId: 1, priceRwfSnapshot: "120", units: 10 }];
const ingredientRows: Row[] = [
  { id: 1, name: "Flour", baseUnit: "gram", currentStock: "1000", lowStockThreshold: "50", unitCostRwf: "2" },
  { id: 2, name: "Eggs", baseUnit: "piece", currentStock: "100", lowStockThreshold: "10", unitCostRwf: "1" }
];
const tierRow: Row = { id: 2, productId: 1, label: "Standard", priceRwf: "100" };
const productRow: Row = { id: 1, name: "Bread", active: true, priceRwf: "120" };

describe("batch line and sale helpers", () => {
  it("merges edited and added lines without mutating the source batch", () => {
    const base = [{ ingredientId: 1, qtyBase: "100", overrideUnitCostRwf: null, note: null }];
    const merged = mergeBatchLines(base, [
      { ingredientId: 1, qtyBase: "120", overrideUnitCostRwf: "2.5", note: "extra" },
      { ingredientId: 2, qtyBase: "25", overrideUnitCostRwf: null, note: null }
    ]);
    expect(merged).toEqual([
      { ingredientId: 1, qtyBase: "120", overrideUnitCostRwf: "2.5", note: "extra" },
      { ingredientId: 2, qtyBase: "25", overrideUnitCostRwf: null, note: null }
    ]);
    expect(base[0].qtyBase).toBe("100");
  });

});

const breadTemplate: Row = { id: 3, name: "Bread batch", overheadCostRwf: "200", actorUserId: null };
const breadTemplateItems: Row[] = [
  { id: 1, templateId: 3, ingredientId: 1, qtyBase: "400", note: null }
];
const breadTemplateOutputs: Row[] = [
  { id: 1, templateId: 3, productId: 1, units: 2 },
  { id: 2, templateId: 3, productId: 2, units: 3 }
];
const productRows: Row[] = [
  { id: 1, name: "Sandwich", active: true, priceRwf: "1500" },
  { id: 2, name: "Cake big", active: true, priceRwf: "500" },
  { id: 3, name: "Amandazi ipaki", active: true, priceRwf: null }
];
const flourRow: Row = { id: 1, name: "Flour", baseUnit: "gram", currentStock: "100000", lowStockThreshold: "50", unitCostRwf: "2" };

function productsFirstDb(overrides: {
  products?: Row[];
  ingredients?: Row[];
  insert?: (table: unknown, values: Row) => void;
} = {}) {
  return fakeDb({
    select: (table) => {
      if (table === batchTemplates) return [breadTemplate];
      if (table === batchTemplateItems) return breadTemplateItems;
      if (table === batchTemplateOutputs) return breadTemplateOutputs;
      if (table === products) return overrides.products ?? productRows;
      if (table === ingredients) return overrides.ingredients ?? [flourRow];
      return [];
    },
    insert: (table, values) => overrides.insert?.(table, values)
  });
}

describe("product-first batch logging", () => {
  it("prefills lines and product outputs when a named template is picked", async () => {
    const preview = await previewBatch(productsFirstDb(), "default", { templateId: 3 });
    expect(preview.lines).toHaveLength(1);
    expect(preview.lines[0].ingredientId).toBe(1);
    expect(preview.lines[0].qtyBase.toString()).toBe("400");
    expect(preview.outputs).toEqual([
      { productId: 1, units: 2, priceRwf: "1500" },
      { productId: 2, units: 3, priceRwf: "500" }
    ]);
  });

  it("freezes expected sale and profit from every priced output", async () => {
    const inserted: Array<{ table: unknown; values: Row }> = [];
    const result = await logBatch(productsFirstDb({ insert: (table, values) => inserted.push({ table, values }) }), { templateId: 3 });
    expect(result.batchId).toBeGreaterThan(0);
    const batch = inserted.find((row) => row.table === productionBatches)?.values;
    expect(batch).toMatchObject({
      expectedSaleRwf: "4500",
      profitRwf: "3500",
      totalProductionCostRwf: "1000",
      saleTierId: null
    });
    expect(inserted.filter((row) => row.table === productionBatchOutputs).map((row) => row.values)).toMatchObject([
      { productId: 1, units: 2, priceRwfSnapshot: "1500" },
      { productId: 2, units: 3, priceRwfSnapshot: "500" }
    ]);
  });

  it("leaves expected sale and profit null when an output price is missing", async () => {
    const inserted: Array<{ table: unknown; values: Row }> = [];
    await logBatch(productsFirstDb({ insert: (table, values) => inserted.push({ table, values }) }), {
      productId: 3,
      lines: [{ ingredientId: 1, qtyBase: "100" }],
      outputs: [{ productId: 3, units: 5 }]
    });
    const batch = inserted.find((row) => row.table === productionBatches)?.values;
    expect(batch).toMatchObject({ expectedSaleRwf: null, profitRwf: null });
    expect(inserted.find((row) => row.table === productionBatchOutputs)?.values).toMatchObject({ priceRwfSnapshot: null });
  });

  it("does not rewrite a saved batch when a product price changes later", async () => {
    const inserted: Array<{ table: unknown; values: Row }> = [];
    await logBatch(productsFirstDb({ insert: (table, values) => inserted.push({ table, values }) }), { templateId: 3 });
    const changedProducts = productRows.map((row) => row.id === 2 ? { ...row, priceRwf: "999" } : row);
    const later = await previewBatch(productsFirstDb({ products: changedProducts }), "default", { templateId: 3 });
    expect(later.outputs).toMatchObject([{ priceRwf: "1500" }, { priceRwf: "999" }]);
    expect(inserted.find((row) => row.table === productionBatches)?.values).toMatchObject({ expectedSaleRwf: "4500", profitRwf: "3500" });
    expect(inserted.filter((row) => row.table === productionBatchOutputs)[1]?.values.priceRwfSnapshot).toBe("500");
  });

  it("warns on low stock without blocking a batch", async () => {
    const result = await logBatch(productsFirstDb({ ingredients: [{ ...flourRow, currentStock: "10" }] }), { templateId: 3 });
    expect(result.batchId).toBeGreaterThan(0);
    expect(result.warnings).toEqual([{ ingredientId: 1, name: "Flour", need: "400", have: "10" }]);
  });
});

describe("two-path batch service", () => {
  it("copies a previous batch with extra lines and freezes the product price", async () => {
    const inserted: Array<{ table: unknown; values: Row }> = [];
    const updated: Array<{ table: unknown; values: Row }> = [];
    const db = fakeDb({
      select: (table) => {
        if (table === productionBatches) return [sourceBatch];
        if (table === productionBatchItems) return sourceItems;
        if (table === productionBatchOutputs) return sourceOutputs;
        if (table === ingredients) return ingredientRows;
        if (table === productTiers) return [tierRow];
        if (table === products) return [productRow];
        return [];
      },
      insert: (table, values) => inserted.push({ table, values }),
      update: (table, values) => updated.push({ table, values })
    });

    const result = await logBatch(db, {
      sourceBatchId: 7,
      lines: [{ ingredientId: 2, qtyBase: "25", overrideUnitCostRwf: null, note: null }]
    });

    expect(result.batchId).toBeGreaterThan(0);
    const batch = inserted.find((row) => row.table === productionBatches)?.values;
    expect(batch).toMatchObject({
      productId: 1,
      recipeId: null,
      mode: "custom",
      saleTierId: null,
      expectedSaleRwf: "1200",
      saleUnits: 10,
      profitRwf: "475"
    });
    expect(inserted.filter((row) => row.table === productionBatchItems)).toHaveLength(2);
    expect(inserted.find((row) => row.table === productionBatchOutputs)?.values).toMatchObject({
      productId: 1, units: 10, priceRwfSnapshot: "120"
    });
    expect(updated.some((row) => row.table === productionBatches)).toBe(false);
    expect(sourceBatch.salePriceRwf).toBe("100");
  });

  it("creates a scratch batch with a per-output price override", async () => {
    const inserted: Array<{ table: unknown; values: Row }> = [];
    const db = fakeDb({
      select: (table) => {
        if (table === ingredients) return ingredientRows;
        if (table === products) return [productRow];
        return [];
      },
      insert: (table, values) => inserted.push({ table, values })
    });

    await logBatch(db, {
      productId: 1,
      lines: [{ ingredientId: 1, qtyBase: "100", overrideUnitCostRwf: null, note: null }],
      outputs: [{ productId: 1, units: 10, priceRwf: "100" }],
      overheadCostRwf: "50"
    });

    const batch = inserted.find((row) => row.table === productionBatches)?.values;
    expect(batch).toMatchObject({ mode: "custom", expectedSaleRwf: "1000", saleUnits: 10, profitRwf: "750" });
    expect(inserted.find((row) => row.table === productionBatchOutputs)?.values).toMatchObject({
      productId: 1, priceRwfSnapshot: "100", units: 10
    });
  });

  it("warns on low stock without blocking a batch", async () => {
    const db = fakeDb({
      select: (table) => {
        if (table === ingredients) return [{ ...ingredientRows[0], currentStock: "20" }];
        if (table === products) return [productRow];
        return [];
      }
    });
    const preview = await previewBatch(db, "custom", {
      productId: 1,
      lines: [{ ingredientId: 1, qtyBase: "100", overrideUnitCostRwf: null, note: null }],
      outputs: [{ productId: 1, units: 10 }]
    });
    expect(preview.warnings).toEqual([{ ingredientId: 1, name: "Flour", need: "100", have: "20" }]);
    expect(preview.complete).toBe(true);
  });
});

describe("batch CRUD guards", () => {
  it("updates only the batch date", async () => {
    const updated: Row[] = [];
    const db = fakeDb({ update: (_table, values) => updated.push(values) });
    await expect(updateBatchDate(db, 7, "2026-11-23")).resolves.toMatchObject({ id: 1, batchDate: "2026-11-23", actorUserId: null });
    expect(updated).toEqual([{ batchDate: "2026-11-23", actorUserId: null }]);
  });

  it("refuses to delete a batch with transfers, requests or ledger rows", async () => {
    for (const table of [shopTransfers, productionRequests, stockMovements]) {
      const db = fakeDb({ select: (candidate) => candidate === table ? [{ id: 1 }] : [] });
      await expect(deleteBatch(db, 7)).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
    }
  });

  it("deletes an otherwise unused batch", async () => {
    let removed = 0;
    const db = fakeDb({ remove: () => { removed += 1; } });
    await expect(deleteBatch(db, 7)).resolves.toEqual({ id: 1 });
    expect(removed).toBe(1);
  });
});
