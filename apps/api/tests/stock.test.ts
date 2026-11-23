import { createDb } from "../src/db/client.js";
import { auditLog, ingredients, stockMovements } from "../src/db/schema.js";
import { adjustStock, calculateRestockUnitCost, logWastage, restock } from "../src/services/stock.js";
import { fakeDb, type FakeWrite } from "./helpers/fake-db.js";
import { eq, sql } from "drizzle-orm";
import { weightedAverageCost } from "@inema/domain";
import { describe, expect, it } from "vitest";

describe("stock valuation", () => {
  it("uses weighted average costing for restock math", () => {
    expect(weightedAverageCost("1000", "2", "500", "1500").toString()).toBe("2.3333333333333333333");
  });

  it("converts 1 kg to 1000 grams", () => {
    expect(calculateRestockUnitCost({
      currentStock: "0",
      currentUnitCostRwf: null,
      qtyBase: "1000",
      purchaseTotalRwf: "2000",
      manualUnitCostRwf: null,
      valuationMode: "weighted_average"
    }).toString()).toBe("2");
  });

  it("supports latest and manual valuation modes", () => {
    const latest = calculateRestockUnitCost({
      currentStock: "1000", currentUnitCostRwf: "2", qtyBase: "500",
      purchaseTotalRwf: "1000", manualUnitCostRwf: null, valuationMode: "latest"
    });
    const manual = calculateRestockUnitCost({
      currentStock: "1000", currentUnitCostRwf: "2", qtyBase: "500",
      purchaseTotalRwf: "1000", manualUnitCostRwf: "1.75", valuationMode: "manual"
    });
    expect(latest.toString()).toBe("2");
    expect(manual.toString()).toBe("1.75");
  });

  it("keeps one immutable restock movement with a frozen unit cost", async () => {
    const writes: FakeWrite[] = [];
    const db = fakeDb({
      select: () => [{
        id: 1, name: "Flour", baseUnit: "gram", baseQtyPerPurchaseUnit: "1000",
        currentStock: "0", unitCostRwf: null, lowStockThreshold: "100"
      }],
      insert: (write) => writes.push(write)
    });
    const result = await restock(db, {
      ingredientId: 1, qty: "1", purchaseUnit: "kg", unitPriceRwf: "2000",
      valuationMode: "weighted_average", actorUserId: null
    });
    expect(result).toMatchObject({ newUnitCost: "2" });
    expect(writes.find((write) => write.table === stockMovements)?.values).toMatchObject({
      movementType: "restock", qtyDelta: "1000", unitCostAtMoveRwf: "2", totalCostRwf: "2000"
    });
    expect(writes.find((write) => write.table === auditLog)?.values).toMatchObject({
      action: "stock.restock", entityType: "stock_movements"
    });
  });
});

const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testUrl)("Task 5 stock ledger integration", () => {
  it("restocks, freezes movement cost, warns for wastage below zero, and writes one movement per change", async () => {
    if (!testUrl) throw new Error("TEST_DATABASE_URL is required");
    const { db, client } = createDb(testUrl);
    const name = `Stock Test ${crypto.randomUUID()}`;

    try {
      const [ingredient] = await db.insert(ingredients).values({
        name,
        baseUnit: "gram",
        purchaseUnitType: "kg",
        baseQtyPerPurchaseUnit: "1000",
        purchasePriceRwf: "2000",
        unitCostRwf: null,
        currentStock: "0",
        lowStockThreshold: "100"
      }).returning();

      const first = await restock(db, {
        ingredientId: ingredient.id,
        qty: "1",
        purchaseUnit: "kg",
        unitPriceRwf: "2000",
        valuationMode: "weighted_average",
        actorUserId: null
      });
      expect(first.newUnitCost).toBe("2");
      expect((await db.select().from(ingredients).where(eq(ingredients.id, ingredient.id)))[0].currentStock).toBe("1000");

      const [firstMovement] = await db.select().from(stockMovements).where(eq(stockMovements.ingredientId, ingredient.id));
      expect(firstMovement.qtyDelta).toBe("1000");
      expect(firstMovement.unitCostAtMoveRwf).toBe("2");

      await restock(db, {
        ingredientId: ingredient.id,
        qty: "0.5",
        purchaseUnit: "kg",
        unitPriceRwf: "3000",
        valuationMode: "weighted_average",
        actorUserId: null
      });
      const afterSecond = await db.select().from(stockMovements).where(eq(stockMovements.ingredientId, ingredient.id));
      expect(afterSecond).toHaveLength(2);

      await db.update(ingredients).set({ unitCostRwf: "9" }).where(eq(ingredients.id, ingredient.id));
      const frozen = await db.select().from(stockMovements).where(eq(stockMovements.ingredientId, ingredient.id));
      expect(frozen.every((movement) => movement.unitCostAtMoveRwf !== "9")).toBe(true);

      const beforeWastage = await db.select().from(stockMovements).where(eq(stockMovements.ingredientId, ingredient.id));
      const wastage = await logWastage(db, ingredient.id, "2000", "spill", null);
      expect(wastage.warning?.shortfall).toBe("500");
      const afterWastage = await db.select().from(stockMovements).where(eq(stockMovements.ingredientId, ingredient.id));
      expect(afterWastage).toHaveLength(beforeWastage.length + 1);

      await adjustStock(db, ingredient.id, "100", "counted stock", null);
      const adjusted = await db.select().from(stockMovements).where(eq(stockMovements.ingredientId, ingredient.id));
      expect(adjusted).toHaveLength(beforeWastage.length + 2);
      expect(await db.execute(sql`SELECT 1`)).toBeTruthy();
    } finally {
      await db.delete(stockMovements).where(sql`${stockMovements.ingredientId} IN (SELECT id FROM ingredients WHERE name = ${name})`);
      await db.delete(ingredients).where(eq(ingredients.name, name));
      await client.end();
    }
  });
});
