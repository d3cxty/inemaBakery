import { describe, expect, it } from "vitest";
import { importPrices, renameIngredient } from "../src/services/ingredients.js";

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

  it("maps a duplicate ingredient name to a conflict", async () => {
    const row = { id: 1, name: "Old", currentStock: "10", unitCostRwf: "2" };
    const db = {
      select: () => ({ from: () => ({ where: async () => [row] }) }),
      update: () => ({ set: () => ({ where: () => ({ returning: async () => { throw { code: "23505" }; } }) }) })
    } as never;
    await expect(renameIngredient(db, 1, "Taken")).rejects.toMatchObject({ code: "CONFLICT" });
  });
});
