import { describe, expect, it } from "vitest";
import { stockMovements } from "../src/db/schema.js";
import { createIngredient, deleteIngredient, importPrices, renameIngredient, updateIngredient } from "../src/services/ingredients.js";

describe("ingredient price import", () => {
  it("previews matched, changed, and unmatched rows without applying", async () => {
    const db = {
      select: () => ({
        from: async () => [{ id: 1, name: "Ifarini", purchasePriceRwf: "1180" }]
      })
    } as never;
    const result = await importPrices(db, "name,purchase_unit_type,purchase_price_rwf\nIfarini,kg,1200\nUnknown,kg,100", true);
    expect(result.applied).toBe(false);
    expect(result.changed).toEqual([{ ingredientId: 1, name: "Ifarini", oldPrice: "1180", newPrice: "1200" }]);
    expect(result.unmatched).toEqual([{ name: "Unknown", reason: "Ingredient not found" }]);
  });

  it("renames an ingredient without changing its stock or cost", async () => {
    const row = { id: 1, name: "Old", currentStock: "10", unitCostRwf: "2" };
    const db = {
      select: () => ({ from: () => ({ where: async () => [row] }) }),
      update: () => ({ set: (values: unknown) => ({ where: () => ({ returning: async () => [{ ...row, ...(values as object) }] }) }) })
    } as never;
    await expect(renameIngredient(db, 1, "New")).resolves.toMatchObject({ name: "New", currentStock: "10", unitCostRwf: "2" });
  });

  it("recomputes unit cost from the stored price when the purchase unit changes", async () => {
    const row = {
      id: 1, name: "Ifarini", currentStock: "5000", baseUnit: "gram", purchaseUnitType: "kg",
      baseQtyPerPurchaseUnit: "1000", purchasePriceRwf: "1200", unitCostRwf: "1.2"
    };
    let updatedValues: Record<string, unknown> = {};
    const db = {
      select: () => ({ from: () => ({ where: async () => [row] }) }),
      update: () => ({ set: (values: Record<string, unknown>) => {
        updatedValues = values;
        return { where: () => ({ returning: async () => [{ ...row, ...values }] }) };
      } })
    } as never;
    const result = await updateIngredient(db, 1, { purchaseUnitType: "packet", size: "500", packetBase: "g" });
    expect(result).toMatchObject({
      purchaseUnitType: "packet", baseUnit: "gram", baseQtyPerPurchaseUnit: "500",
      unitCostRwf: "2.4", currentStock: "5000", purchasePriceRwf: "1200"
    });
    expect(updatedValues).not.toHaveProperty("currentStock");
    expect(updatedValues).not.toHaveProperty("purchasePriceRwf");
  });

  it("refuses a purchase unit that would reinterpret stored stock in another base family", async () => {
    const row = {
      id: 2, name: "Eggs", currentStock: "10", baseUnit: "piece", purchaseUnitType: "piece",
      baseQtyPerPurchaseUnit: "1", purchasePriceRwf: "300", unitCostRwf: "300"
    };
    let wrote = false;
    const db = {
      select: () => ({ from: () => ({ where: async () => [row] }) }),
      update: () => ({ set: () => {
        wrote = true;
        return { where: () => ({ returning: async () => [row] }) };
      } })
    } as never;
    await expect(updateIngredient(db, 2, { purchaseUnitType: "kg" })).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
    expect(wrote).toBe(false);
  });

  it("maps a duplicate ingredient name to a conflict", async () => {
    const row = { id: 1, name: "Old", currentStock: "10", unitCostRwf: "2" };
    const db = {
      select: () => ({ from: () => ({ where: async () => [row] }) }),
      update: () => ({ set: () => ({ where: () => ({ returning: async () => { throw { code: "23505" }; } }) }) })
    } as never;
    await expect(renameIngredient(db, 1, "Taken")).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("full ingredient editor", () => {
  it("creates a carton ingredient with derived base quantity, unit cost and threshold", async () => {
    let inserted: Record<string, unknown> = {};
    const db = {
      insert: () => ({ values: (values: Record<string, unknown>) => {
        inserted = values;
        return { returning: async () => [{ id: 7, ...values }] };
      } })
    } as never;
    const result = await createIngredient(db, {
      name: "Eggs", purchaseUnitType: "carton", size: "24", purchasePriceRwf: "7200",
      startingStock: "48", lowStockThreshold: "12"
    });
    expect(result).toMatchObject({
      name: "Eggs", baseUnit: "piece", baseQtyPerPurchaseUnit: "24", unitCostRwf: "300",
      currentStock: "48", lowStockThreshold: "12"
    });
    expect(inserted).not.toHaveProperty("unit_cost_at_move");
  });

  it("edits name, unit, total price and threshold in one call without touching stock", async () => {
    const row = {
      id: 3, name: "Ifarini", currentStock: "5000", baseUnit: "gram", purchaseUnitType: "kg",
      baseQtyPerPurchaseUnit: "1000", purchasePriceRwf: "1200", unitCostRwf: "1.2", lowStockThreshold: null
    };
    let updatedValues: Record<string, unknown> = {};
    const db = {
      select: () => ({ from: () => ({ where: async () => [row] }) }),
      update: () => ({ set: (values: Record<string, unknown>) => {
        updatedValues = values;
        return { where: () => ({ returning: async () => [{ ...row, ...values }] }) };
      } })
    } as never;
    const result = await updateIngredient(db, 3, {
      name: "Ifarini mpya", purchaseUnitType: "packet", size: "500", packetBase: "g",
      purchasePriceRwf: "1500", lowStockThreshold: "250"
    });
    expect(result).toMatchObject({
      name: "Ifarini mpya", purchaseUnitType: "packet", baseQtyPerPurchaseUnit: "500",
      purchasePriceRwf: "1500", unitCostRwf: "3", lowStockThreshold: "250", currentStock: "5000"
    });
    expect(updatedValues).not.toHaveProperty("currentStock");
  });

  it("recomputes cost from the stored base quantity on a price-only edit", async () => {
    const row = {
      id: 4, name: "Tocco", currentStock: "9", baseUnit: "fraction", purchaseUnitType: "packet",
      baseQtyPerPurchaseUnit: "0.1", purchasePriceRwf: "2000", unitCostRwf: "20000", lowStockThreshold: null
    };
    const db = {
      select: () => ({ from: () => ({ where: async () => [row] }) }),
      update: () => ({ set: (values: Record<string, unknown>) => ({ where: () => ({ returning: async () => [{ ...row, ...values }] }) }) })
    } as never;
    await expect(updateIngredient(db, 4, { purchasePriceRwf: "2500" })).resolves.toMatchObject({ unitCostRwf: "25000", currentStock: "9" });
  });
});

describe("deleteIngredient", () => {
  it("refuses to delete an ingredient with stock history", async () => {
    const db = {
      select: () => ({ from: (table: unknown) => ({ where: async () => table === stockMovements ? [{ id: 1 }] : [] }) })
    } as never;
    await expect(deleteIngredient(db, 1)).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
  });

  it("deletes an ingredient with no dependent rows", async () => {
    let deleted = 0;
    const db = {
      select: () => ({ from: () => ({ where: async () => [] }) }),
      delete: () => ({ where: () => ({ returning: async () => { deleted += 1; return [{ id: 1 }]; } }) })
    } as never;
    await expect(deleteIngredient(db, 1)).resolves.toEqual({ id: 1 });
    expect(deleted).toBe(1);
  });
});
