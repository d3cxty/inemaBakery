import { describe, expect, it } from "vitest";
import { createRecipe } from "../src/services/recipes.js";

describe("recipe service", () => {
  it("writes recipe, items, and yields in one transaction", async () => {
    const calls: string[] = [];
    const db = {
      transaction: async (callback: (tx: never) => Promise<unknown>) => callback({
        insert: () => ({ values: (values: unknown) => { calls.push(JSON.stringify(values)); return { returning: async () => [{ id: 7 }] }; } }),
        select: () => ({ from: () => ({ where: async () => [{ id: 7, name: "Test", items: [], yields: [] }] }) })
      } as never)
    } as never;
    await expect(createRecipe(db, { productId: 1, name: "Test", items: [{ ingredientId: 2, qtyBase: "10" }], yields: [{ tierId: 3, units: 4 }] })).resolves.toBeDefined();
    expect(calls).toHaveLength(3);
  });
});
