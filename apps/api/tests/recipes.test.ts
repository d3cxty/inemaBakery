import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createRecipe, getRecipeCostPreview } from "../src/services/recipes.js";
import { canonicalProducts, canonicalTiers } from "../src/services/products.js";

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

  it("defines only the six canonical products and D12 tier labels", () => {
    expect(canonicalProducts).toEqual(["Sandwich", "Chapati", "Pain Coupé", "Umundazi", "Isambusa", "Cake"]);
    expect(canonicalTiers).toEqual({
      Sandwich: [{ label: "Standard", priceRwf: "1500" }, { label: "Large", priceRwf: "2000" }],
      Chapati: [{ label: "Standard", priceRwf: "200" }],
      "Pain Coupé": [{ label: "Standard", priceRwf: "1500" }, { label: "Large", priceRwf: "2000" }],
      Umundazi: [{ label: "Standard", priceRwf: "200" }, { label: "Large", priceRwf: "500" }],
      Isambusa: [{ label: "Standard", priceRwf: "700" }],
      Cake: [{ label: "Standard", priceRwf: "300" }, { label: "Large", priceRwf: "500" }]
    });
  });

  it("converts kg/g/pc recipe quantities to base units", async () => {
    const calls: string[] = [];
    const db = {
      transaction: async (callback: (tx: never) => Promise<unknown>) => callback({
        insert: () => ({ values: (values: unknown) => { calls.push(JSON.stringify(values)); return { returning: async () => [{ id: 7 }] }; } }),
        select: () => ({
          from: (table: unknown) => ({
            where: async () => table === undefined ? [] : [{ id: 7, name: "Test", items: [], yields: [] }]
          })
        })
      } as never)
    } as never;

    await createRecipe(db, {
      productId: 1,
      name: "Test",
      items: [
        { ingredientId: 2, qty: "1.5", unit: "kg", ingredientBaseUnit: "gram" },
        { ingredientId: 3, qty: "2", unit: "pc", ingredientBaseUnit: "piece" }
      ]
    });
    expect(calls[1]).toContain('"qtyBase":"1500"');
    expect(calls[1]).toContain('"qtyBase":"2"');
  });

  it("returns incomplete preview and doubles quantities but not overhead at scale 2", async () => {
    let selectIndex = 0;
    const db = {
      select: () => {
        selectIndex += 1;
        const current = selectIndex;
        return {
          from: () => ({
            where: async () => {
              if (current === 1) return [{ id: 9, productId: 1, name: "Test", overheadCostRwf: "500", baseRecipeUnits: 10 }];
              if (current === 2) return [{ ingredientId: 1, qtyBase: "100", overrideUnitCostRwf: null }];
              if (current === 3) return [{ tierId: 1, units: 10 }];
              return [{ id: 1, name: "Ifarini", unitCostRwf: null }];
            }
          })
        };
      }
    } as never;

    await expect(getRecipeCostPreview(db, 9, 2)).resolves.toMatchObject({
      complete: false,
      missingIngredientIds: [1],
      overhead: "500",
      ingredientCost: "0"
    });
  });

  it("returns ingredient names and base units with cost lines", async () => {
    let selectIndex = 0;
    const db = {
      select: () => {
        selectIndex += 1;
        const current = selectIndex;
        return {
          from: () => ({
            where: async () => {
              if (current === 1) return [{ id: 9, productId: 1, name: "Sandwich", overheadCostRwf: "500", baseRecipeUnits: 10 }];
              if (current === 2) return [{ ingredientId: 42, qtyBase: "70", overrideUnitCostRwf: null }];
              if (current === 3) return [{ tierId: 1, units: 10 }];
              return [{ id: 42, name: "Amagi", baseUnit: "piece", unitCostRwf: "60" }];
            }
          })
        };
      }
    } as never;

    const preview = await getRecipeCostPreview(db, 9);
    expect(preview.lines[0]).toMatchObject({ ingredientId: 42, name: "Amagi", baseUnit: "piece", qtyBase: "70" });
    expect(preview.recipeName).toBe("Sandwich");
  });

  it("rejects worker tier updates", async () => {
    const user = { id: 1, phone: "0788123456", role: "worker" as const, active: true };
    const app = createApp("http://localhost:3000", {
      sessionSecret: "test-session-secret-that-is-at-least-32-chars",
      production: false,
      login: async () => ({ token: JSON.stringify(user), user })
    });
    const agent = request.agent(app);
    await agent.post("/api/v1/auth/login").send({ phone: "0788123456", pin: "2468" });
    expect((await agent.post("/api/v1/prices/tiers").send({ productId: 1, label: "Large", priceRwf: "500" })).status).toBe(403);
    expect((await agent.patch("/api/v1/prices/tiers/1").send({ priceRwf: "600" })).status).toBe(403);
  });
});
