import { describe, expect, it } from "vitest";
import { importPrices } from "../src/services/ingredients.js";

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
});
