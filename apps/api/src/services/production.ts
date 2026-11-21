import { batchCost } from "@inema/domain";
import { and, eq, inArray } from "drizzle-orm";
import { Decimal } from "decimal.js";
import type { createDb } from "../db/client.js";
import { ingredients, productionBatchOutputs, productionBatches, recipeItems, recipes, stockMovements } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
export class InsufficientStockError extends Error {
  code = "INSUFFICIENT_STOCK";
  constructor(public shortfalls: Array<{ ingredientId: number; name: string; need: string; have: string }>) { super("Insufficient stock"); }
}
export async function previewProduction(db: Db, recipeId: number, scale: string) {
  const [recipe] = await db.select().from(recipes).where(eq(recipes.id, recipeId));
  if (!recipe) throw new Error("Recipe not found");
  const items = await db.select().from(recipeItems).where(eq(recipeItems.recipeId, recipeId));
  const rows = await Promise.all(items.map(async (item) => {
    const [ingredient] = await db.select().from(ingredients).where(eq(ingredients.id, item.ingredientId));
    const need = new Decimal(item.qtyBase).times(scale);
    return { ingredientId: item.ingredientId, name: ingredient?.name ?? "Unknown", need: need.toString(), have: ingredient?.currentStock ?? "0", shortfall: Decimal.max(0, need.minus(ingredient?.currentStock ?? "0")).toString() };
  }));
  return rows;
}
export async function logBatch(db: Db, input: { recipeId: number; batchDate: string; outputs: Array<{ tierId: number; units: number }>; scale?: string }) {
  const scale = input.scale ?? "1";
  return db.transaction(async (tx) => {
    const [recipe] = await tx.select().from(recipes).where(eq(recipes.id, input.recipeId));
    if (!recipe) throw new Error("Recipe not found");
    const items = await tx.select().from(recipeItems).where(eq(recipeItems.recipeId, input.recipeId));
    const ids = items.map((item) => item.ingredientId);
    const rows = await tx.select().from(ingredients).where(inArray(ingredients.id, ids));
    const byId = new Map(rows.map((row) => [row.id, row]));
    const shortfalls = items.flatMap((item) => {
      const ingredient = byId.get(item.ingredientId);
      const need = new Decimal(item.qtyBase).times(scale);
      return ingredient && new Decimal(ingredient.currentStock).gte(need) ? [] : [{ ingredientId: item.ingredientId, name: ingredient?.name ?? "Unknown", need: need.toString(), have: ingredient?.currentStock ?? "0" }];
    });
    if (shortfalls.length) throw new InsufficientStockError(shortfalls);
    const cost = batchCost(items.map((item) => ({ ingredientId: item.ingredientId, qtyBase: new Decimal(item.qtyBase).times(scale).toString(), unitCost: byId.get(item.ingredientId)?.unitCostRwf ?? null, overrideUnitCost: item.overrideUnitCostRwf })), recipe.overheadCostRwf);
    const [batch] = await tx.insert(productionBatches).values({ batchDate: input.batchDate, recipeId: recipe.id, productId: recipe.productId, ingredientCostRwf: cost.ingredientCost.toDecimalPlaces(2).toString(), overheadCostRwf: recipe.overheadCostRwf, totalProductionCostRwf: cost.totalCost.toDecimalPlaces(2).toString(), costComplete: cost.complete }).returning();
    await tx.insert(productionBatchOutputs).values(input.outputs.map((output) => ({ ...output, batchId: batch.id })));
    for (const item of items) {
      const qty = new Decimal(item.qtyBase).times(scale);
      const ingredient = byId.get(item.ingredientId);
      await tx.insert(stockMovements).values({ ingredientId: item.ingredientId, movementType: "production_use", qtyDelta: qty.negated().toString(), unitCostAtMoveRwf: ingredient?.unitCostRwf, referenceType: "production_batch", referenceId: batch.id });
      await tx.update(ingredients).set({ currentStock: new Decimal(ingredient?.currentStock ?? "0").minus(qty).toString(), updatedAt: new Date() }).where(eq(ingredients.id, item.ingredientId));
    }
    return batch;
  });
}
