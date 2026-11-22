import crypto from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db/client.js";
import { ingredients, productionBatchItems, productionBatches, products, recipeItems, recipes, stockMovements } from "../src/db/schema.js";
import { getProductionBatch, InsufficientStockError, resolveBatchLines } from "../src/services/production.js";

describe("Task 7 production modes", () => {
  it("exposes structured insufficient-stock details", () => {
    const error = new InsufficientStockError([{ ingredientId: 1, name: "Ifarini", need: "100", have: "20" }]);
    expect(error.code).toBe("INSUFFICIENT_STOCK");
    expect(error.shortfalls[0].need).toBe("100");
  });

  it("keeps default recipe quantities and customizes only inline or custom modes", () => {
    const recipeLines = [{ ingredientId: 1, qtyBase: "100", overrideUnitCostRwf: null, note: null }];
    expect(resolveBatchLines("default", recipeLines, { scale: "2" }).map((line) => line.qtyBase)).toEqual(["200"]);

    const inline = resolveBatchLines("inline_override", recipeLines, {
      scale: "1",
      lines: [{ ingredientId: 1, qtyBase: "150", overrideUnitCostRwf: "3.25" }]
    });
    expect(inline).toEqual([{ ingredientId: 1, qtyBase: "150", overrideUnitCostRwf: "3.25", note: null }]);
    expect(recipeLines[0].qtyBase).toBe("100");

    const custom = resolveBatchLines("custom", recipeLines, {
      lines: [{ ingredientId: 2, qtyBase: "25", overrideUnitCostRwf: null }]
    });
    expect(custom).toEqual([{ ingredientId: 2, qtyBase: "25", overrideUnitCostRwf: null, note: null }]);
  });

  it("includes ingredient names and base units in batch detail lines", async () => {
    let selectIndex = 0;
    const db = {
      select: () => {
        selectIndex += 1;
        const current = selectIndex;
        return {
          from: () => ({
            where: async () => {
              if (current === 1) return [{ id: 3, batchDate: "2026-11-22", mode: "default", totalProductionCostRwf: "1000", costComplete: true }];
              if (current === 2) return [{ ingredientId: 42, qtyBase: "70", lineCostRwfSnapshot: "300" }];
              if (current === 3) return [{ tierId: 11, units: 13 }];
              if (current === 4) return [{ id: 42, name: "Amagi", baseUnit: "piece" }];
              return [{ id: 11, label: "Standard" }];
            }
          })
        };
      }
    } as never;

    const batch = await getProductionBatch(db, 3);
    expect(batch.items[0]).toMatchObject({ ingredientId: 42, name: "Amagi", baseUnit: "piece", qtyBase: "70" });
    expect(batch.outputs[0]).toMatchObject({ tierId: 11, label: "Standard" });
  });

  it("reverse-calculates target scale while keeping overhead separate", () => {
    const lines = resolveBatchLines("reverse_calculator", [{ ingredientId: 1, qtyBase: "100", overrideUnitCostRwf: null, note: null }], {
      baseRecipeUnits: 13,
      targetUnits: 26
    });
    expect(lines[0].qtyBase).toBe("200");
  });
});

const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testUrl)("Task 7 production ledger integration", () => {
  it("writes low/negative-stock batches, snapshots, movements, and frozen costs", async () => {
    if (!testUrl) throw new Error("TEST_DATABASE_URL is required");
    const { db, client } = createDb(testUrl);
    const suffix = crypto.randomUUID();
    const name = `Batch Ingredient ${suffix}`;

    try {
      const [ingredient] = await db.insert(ingredients).values({
        name,
        baseUnit: "gram",
        purchaseUnitType: "kg",
        baseQtyPerPurchaseUnit: "1000",
        purchasePriceRwf: "2000",
        unitCostRwf: "2",
        currentStock: "50",
        lowStockThreshold: "100"
      }).returning();
      const [product] = await db.insert(products).values({ name: `Batch Product ${suffix}` }).returning();
      const [recipe] = await db.insert(recipes).values({
        productId: product.id,
        name: `Batch Recipe ${suffix}`,
        overheadLabel: "Umuriro/Gas",
        overheadCostRwf: "500",
        baseRecipeUnits: 13
      }).returning();
      await db.insert(recipeItems).values({ recipeId: recipe.id, ingredientId: ingredient.id, qtyBase: "100", overrideUnitCostRwf: null });

      const batch = await import("../src/services/production.js").then(({ logBatch }) => logBatch(db, {
        mode: "inline_override",
        recipeId: recipe.id,
        batchDate: "2026-11-22",
        outputs: [],
        lines: [{ ingredientId: ingredient.id, qtyBase: "150", overrideUnitCostRwf: "3" }],
        actorUserId: null
      }));

      expect(batch.warnings).toHaveLength(1);
      const [savedBatch] = await db.select().from(productionBatches).where(eq(productionBatches.id, batch.batchId));
      expect(savedBatch.mode).toBe("override");
      expect(savedBatch.overheadCostRwf).toBe("500");
      expect(savedBatch.ingredientCostRwf).toBe("450.00");

      const batchLines = await db.select().from(productionBatchItems).where(eq(productionBatchItems.batchId, batch.batchId));
      expect(batchLines).toHaveLength(1);
      expect(batchLines[0].qtyBase).toBe("150.0000");
      expect(batchLines[0].overrideUnitCostRwfSnapshot).toBe("3.000000");

      const movements = await db.select().from(stockMovements).where(eq(stockMovements.referenceId, batch.batchId));
      expect(movements).toHaveLength(1);
      expect(movements[0].qtyDelta).toBe("-150.0000");
      expect(movements[0].unitCostAtMoveRwf).toBe("2.000000");

      await db.update(ingredients).set({ unitCostRwf: "9" }).where(eq(ingredients.id, ingredient.id));
      const [frozen] = await db.select().from(stockMovements).where(eq(stockMovements.id, movements[0].id));
      expect(frozen.unitCostAtMoveRwf).toBe("2.000000");
      expect(await db.execute(sql`SELECT 1`)).toBeTruthy();

      const afterRecipe = await db.select().from(recipeItems).where(eq(recipeItems.recipeId, recipe.id));
      expect(afterRecipe[0].qtyBase).toBe("100.0000");
      expect(afterRecipe[0].overrideUnitCostRwf).toBeNull();
    } finally {
      await db.delete(productionBatchItems).where(sql`${productionBatchItems.batchId} IN (SELECT id FROM production_batches WHERE recipe_id IN (SELECT id FROM recipes WHERE name LIKE ${`Batch Recipe %`}))`);
      await db.delete(productionBatches).where(sql`${productionBatches.recipeId} IN (SELECT id FROM recipes WHERE name LIKE ${`Batch Recipe %`}))`);
      await db.delete(recipeItems).where(sql`${recipeItems.recipeId} IN (SELECT id FROM recipes WHERE name LIKE ${`Batch Recipe %`})`);
      await db.delete(recipes).where(sql`${recipes.name} LIKE ${`Batch Recipe %`}`);
      await db.delete(stockMovements).where(sql`${stockMovements.ingredientId} IN (SELECT id FROM ingredients WHERE name = ${name})`);
      await db.delete(ingredients).where(eq(ingredients.name, name));
      await db.delete(products).where(sql`${products.name} LIKE ${`Batch Product %`}`);
      await client.end();
    }
  });
});
