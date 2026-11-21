import { weightedAverageCost } from "@inema/domain";
import { Decimal } from "decimal.js";
import { eq } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { ingredients, stockMovements } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
export async function restock(db: Db, input: { ingredientId: number; qtyBase: string; purchaseTotalRwf: string | null }) {
  return db.transaction(async (tx) => {
    const [ingredient] = await tx.select().from(ingredients).where(eq(ingredients.id, input.ingredientId));
    if (!ingredient) throw new Error("Ingredient not found");
    const newCost = input.purchaseTotalRwf === null ? ingredient.unitCostRwf : weightedAverageCost(ingredient.currentStock, ingredient.unitCostRwf, input.qtyBase, input.purchaseTotalRwf).toString();
    await tx.insert(stockMovements).values({ ingredientId: input.ingredientId, movementType: "restock", qtyDelta: input.qtyBase, unitCostAtMoveRwf: newCost, totalCostRwf: input.purchaseTotalRwf });
    const [updated] = await tx.update(ingredients).set({ currentStock: new Decimal(ingredient.currentStock).plus(input.qtyBase).toString(), unitCostRwf: newCost, updatedAt: new Date() }).where(eq(ingredients.id, input.ingredientId)).returning();
    return updated;
  });
}
export async function adjustStock(db: Db, ingredientId: number, newQtyBase: string, reason: string) {
  return db.transaction(async (tx) => {
    const [ingredient] = await tx.select().from(ingredients).where(eq(ingredients.id, ingredientId));
    if (!ingredient) throw new Error("Ingredient not found");
    const delta = new Decimal(newQtyBase).minus(ingredient.currentStock);
    await tx.insert(stockMovements).values({ ingredientId, movementType: "adjustment", qtyDelta: String(delta), note: reason });
    const [updated] = await tx.update(ingredients).set({ currentStock: newQtyBase, updatedAt: new Date() }).where(eq(ingredients.id, ingredientId)).returning();
    return updated;
  });
}
export async function logWastage(db: Db, ingredientId: number, qtyBase: string, reason: string) {
  return db.transaction(async (tx) => {
  const [ingredient] = await tx.select().from(ingredients).where(eq(ingredients.id, ingredientId));
  if (!ingredient) throw new Error("Ingredient not found");
  const next = new Decimal(ingredient.currentStock).minus(qtyBase);
  if (next.isNegative()) throw new Error("Insufficient stock");
  await tx.insert(stockMovements).values({ ingredientId, movementType: "wastage", qtyDelta: new Decimal(qtyBase).negated().toString(), note: reason });
  const [updated] = await tx.update(ingredients).set({ currentStock: next.toString(), updatedAt: new Date() }).where(eq(ingredients.id, ingredientId)).returning();
  return updated;
  });
}
export async function listMovements(db: Db, ingredientId: number) {
  return db.select().from(stockMovements).where(eq(stockMovements.ingredientId, ingredientId));
}
