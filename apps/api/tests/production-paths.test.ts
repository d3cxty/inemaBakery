import { describe, expect, it } from "vitest";
import {
  ingredients,
  productionBatchItems,
  productionBatchOutputs,
  productionBatches,
  productTiers,
  products,
  productionRequests,
  recipeItems,
  recipeYields,
  recipes,
  shopTransfers,
  stockMovements
} from "../src/db/schema.js";
import {
  deleteBatch,
  logBatch,
  mergeBatchLines,
  previewBatch,
  resolveSaleSnapshot,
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
const sourceOutputs: Row[] = [{ id: 1, batchId: 7, tierId: 2, units: 10 }];
const ingredientRows: Row[] = [
  { id: 1, name: "Flour", baseUnit: "gram", currentStock: "1000", lowStockThreshold: "50", unitCostRwf: "2" },
  { id: 2, name: "Eggs", baseUnit: "piece", currentStock: "100", lowStockThreshold: "10", unitCostRwf: "1" }
];
const tierRow: Row = { id: 2, productId: 1, label: "Standard", priceRwf: "100" };
const productRow: Row = { id: 1, name: "Bread" };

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

  it("freezes the selected tier price so later tier edits cannot change profit", () => {
    const first = resolveSaleSnapshot({ outputs: [{ tierId: 2, units: 10 }], tierPriceRwf: "150", totalCostRwf: "200" });
    expect(first).toMatchObject({ saleTierId: 2, salePriceRwf: "150", saleUnits: 10, profitRwf: "1300" });
    const later = resolveSaleSnapshot({
      outputs: [{ tierId: 2, units: 10 }],
      tierPriceRwf: "999",
      salePriceRwf: first.salePriceRwf,
      totalCostRwf: "200"
    });
    expect(later).toEqual(first);
    expect(resolveSaleSnapshot({ outputs: [], totalCostRwf: "200" })).toMatchObject({ salePriceRwf: null, profitRwf: null });
  });
});

describe("two-path batch service", () => {
  it("copies a previous batch with extra lines and snapshots profit", async () => {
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
      lines: [{ ingredientId: 2, qtyBase: "25", overrideUnitCostRwf: null, note: null }],
      salePriceRwf: "120"
    });

    expect(result.batchId).toBeGreaterThan(0);
    const batch = inserted.find((row) => row.table === productionBatches)?.values;
    expect(batch).toMatchObject({
      productId: 1,
      recipeId: null,
      mode: "custom",
      salePriceRwf: "120",
      saleUnits: 10,
      profitRwf: "475"
    });
    expect(inserted.filter((row) => row.table === productionBatchItems)).toHaveLength(2);
    expect(inserted.find((row) => row.table === productionBatchOutputs)?.values).toMatchObject({ tierId: 2, units: 10 });
    expect(updated.some((row) => row.table === productionBatches)).toBe(false);
    expect(sourceBatch.salePriceRwf).toBe("100");
  });

  it("creates a scratch batch with a reusable template and snapshots tier price", async () => {
    const inserted: Array<{ table: unknown; values: Row }> = [];
    const db = fakeDb({
      select: (table) => {
        if (table === ingredients) return ingredientRows;
        if (table === productTiers) return [tierRow];
        if (table === products) return [productRow];
        return [];
      },
      insert: (table, values) => inserted.push({ table, values })
    });

    await logBatch(db, {
      productId: 1,
      lines: [{ ingredientId: 1, qtyBase: "100", overrideUnitCostRwf: null, note: null }],
      outputs: [{ tierId: 2, units: 10 }],
      overheadCostRwf: "50",
      saleTierId: 2,
      saveAsTemplate: true
    });

    const batch = inserted.find((row) => row.table === productionBatches)?.values;
    expect(batch).toMatchObject({ mode: "custom", salePriceRwf: "100", saleUnits: 10, profitRwf: "750" });
    expect(Number(batch?.recipeId)).toBeGreaterThan(0);
    expect(inserted.find((row) => row.table === recipes)?.values).toMatchObject({ productId: 1 });
    expect(inserted.filter((row) => row.table === recipeItems)).toHaveLength(1);
    expect(inserted.filter((row) => row.table === recipeYields)).toHaveLength(1);
  });

  it("warns on low stock without blocking a batch", async () => {
    const db = fakeDb({
      select: (table) => {
        if (table === ingredients) return [{ ...ingredientRows[0], currentStock: "20" }];
        if (table === productTiers) return [tierRow];
        if (table === products) return [productRow];
        return [];
      }
    });
    const preview = await previewBatch(db, "custom", {
      productId: 1,
      lines: [{ ingredientId: 1, qtyBase: "100", overrideUnitCostRwf: null, note: null }],
      outputs: [{ tierId: 2, units: 10 }]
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
