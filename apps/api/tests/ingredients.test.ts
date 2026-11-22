import { describe, expect, it } from "vitest";
import { importPrices, renameIngredient, updateIngredient } from "../src/services/ingredients.js";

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
