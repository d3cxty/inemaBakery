import { describe, expect, it } from "vitest";
import {
  productionBatchOutputs,
  productionBatches,
  productionRequests,
  productTiers,
  products,
  recipeItems,
  recipes,
  recipeYields,
  sales,
  shopStock,
  shopTransfers
} from "../src/db/schema.js";
import { createProduct, deleteProduct, deleteTier, updateProduct } from "../src/services/products-admin.js";
import { getProductDetail } from "../src/services/products.js";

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
      values: (values: Row) => {
        options.insert?.(table, values);
        return { returning: async () => [{ id: id++, ...values }] };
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
    })
  };
  return db as never;
}

describe("product admin service", () => {
  it("creates a product with a default active state", async () => {
    const inserted: Row[] = [];
    const db = fakeDb({ insert: (_table, values) => inserted.push(values) });
    await expect(createProduct(db, { name: "Cake" })).resolves.toMatchObject({ id: 100, name: "Cake", active: true });
    expect(inserted).toEqual([{ name: "Cake", active: true }]);
  });

  it("maps duplicate names to a conflict", async () => {
    const db = fakeDb({ insert: () => { throw Object.assign(new Error("duplicate"), { code: "23505" }); } });
    await expect(createProduct(db, { name: "Cake" })).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
  });

  it("updates name and active state without touching tiers", async () => {
    const updated: Row[] = [];
    const db = fakeDb({
      select: (table) => table === products ? [{ id: 3, name: "Cake", active: true }] : [],
      update: (_table, values) => updated.push(values)
    });
    await expect(updateProduct(db, 3, { name: "Gâteau", active: false })).resolves.toMatchObject({ id: 1, name: "Gâteau", active: false });
    expect(updated).toEqual([{ name: "Gâteau", active: false }]);
  });

  it("refuses to delete products with batches or tiers", async () => {
    for (const table of [productionBatches, productionRequests, shopStock, productTiers]) {
      const db = fakeDb({ select: (candidate) => candidate === table ? [{ id: 1 }] : [] });
      await expect(deleteProduct(db, 3)).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
    }
  });

  it("deletes an otherwise unused product", async () => {
    let removed = 0;
    const db = fakeDb({ remove: () => { removed += 1; } });
    await expect(deleteProduct(db, 3)).resolves.toEqual({ id: 1 });
    expect(removed).toBe(1);
  });
});

describe("tier admin service", () => {
  it("refuses to delete a tier with commercial history", async () => {
    const tables = [sales, productionBatchOutputs, shopTransfers, productionRequests, shopStock, recipeYields, productionBatches];
    for (const table of tables) {
      const db = fakeDb({ select: (candidate) => candidate === table ? [{ id: 1 }] : [] });
      await expect(deleteTier(db, 5)).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
    }
  });

  it("deletes an unused tier", async () => {
    let removed = 0;
    const db = fakeDb({ remove: () => { removed += 1; } });
    await expect(deleteTier(db, 5)).resolves.toEqual({ id: 1 });
    expect(removed).toBe(1);
  });
});

describe("product and recipe are one record", () => {
  it("creates a product with its price, overhead and base-unit ingredient lines", async () => {
    const inserted: Array<[unknown, Row]> = [];
    const db = fakeDb({ insert: (table, values) => inserted.push([table, values]) });
    await createProduct(db, {
      name: "Cake big", priceRwf: "500", overheadCostRwf: "250",
      ingredients: [
        { ingredientId: 1, qtyBase: "200" },
        { ingredientId: 2, qtyBase: "3", note: "per cake" }
      ]
    });
    expect(inserted.find(([table]) => table === products)?.[1]).toMatchObject({ name: "Cake big", priceRwf: "500" });
    expect(inserted.find(([table]) => table === recipes)?.[1]).toMatchObject({ productId: 100, overheadCostRwf: "250" });
    const lineRows = inserted.find(([table]) => table === recipeItems)?.[1] as Row[];
    expect(lineRows).toHaveLength(2);
    expect(lineRows[1]).toMatchObject({ ingredientId: 2, qtyBase: "3", note: "per cake" });
  });

  it("clears a price to null without inventing zero", async () => {
    const updated: Row[] = [];
    const db = fakeDb({
      select: (table) => table === products ? [{ id: 3, name: "Cake", active: true }] : [],
      update: (_table, values) => updated.push(values)
    });
    await updateProduct(db, 3, { priceRwf: null });
    expect(updated).toEqual([{ priceRwf: null }]);
  });

  it("reads a product detail with its recipe lines and overhead", async () => {
    const db = fakeDb({
      select: (table) => {
        if (table === products) return [{ id: 3, name: "Cake", active: true, priceRwf: "300" }];
        if (table === recipes) return [{ id: 9, productId: 3, overheadCostRwf: "100" }];
        if (table === recipeItems) return [{ recipeId: 9, ingredientId: 4, qtyBase: "250", note: "flour" }];
        return [];
      }
    });
    await expect(getProductDetail(db, 3)).resolves.toMatchObject({
      id: 3, name: "Cake", priceRwf: "300", overheadCostRwf: "100",
      ingredients: [{ ingredientId: 4, qtyBase: "250", note: "flour" }]
    });
  });
});
