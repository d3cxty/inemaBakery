import { resolvePurchaseUnit, unitCost } from "@inema/domain";
import { eq, ilike } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { ingredients } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
export class IngredientNotFoundError extends Error {}

export async function listIngredients(db: Db, search?: string) {
  return db.select().from(ingredients).where(search ? ilike(ingredients.name, `%${search}%`) : undefined);
}
export async function createIngredient(db: Db, input: { name: string; purchaseUnitType: Parameters<typeof resolvePurchaseUnit>[0]; size?: string; packetBase?: "g" | "ml" | "pc"; purchasePriceRwf?: string; startingStock?: string }) {
  const resolved = resolvePurchaseUnit(input.purchaseUnitType, { size: input.size, packetBase: input.packetBase });
  const cost = input.purchasePriceRwf === undefined ? null : unitCost(input.purchasePriceRwf, resolved.baseQtyPerPurchaseUnit);
  const [created] = await db.insert(ingredients).values({
    name: input.name, baseUnit: resolved.baseUnit, purchaseUnitType: input.purchaseUnitType,
    baseQtyPerPurchaseUnit: resolved.baseQtyPerPurchaseUnit.toString(), purchasePriceRwf: input.purchasePriceRwf,
    unitCostRwf: cost?.toString(), currentStock: input.startingStock ?? "0"
  }).returning();
  return created;
}
export async function updateIngredientPrice(db: Db, id: number, price: string) {
  const [ingredient] = await db.select().from(ingredients).where(eq(ingredients.id, id));
  if (!ingredient) throw new IngredientNotFoundError("Ingredient not found");
  const cost = unitCost(price, ingredient.baseQtyPerPurchaseUnit);
  const [updated] = await db.update(ingredients).set({ purchasePriceRwf: price, unitCostRwf: cost?.toString(), updatedAt: new Date() }).where(eq(ingredients.id, id)).returning();
  return updated;
}
export async function bulkUpdatePrices(db: Db, rows: Array<{ ingredientId: number; purchasePriceRwf: string }>) {
  return db.transaction(async (tx) => {
    const updated = [];
    for (const row of rows) {
      const [ingredient] = await tx.select().from(ingredients).where(eq(ingredients.id, row.ingredientId));
      if (!ingredient) throw new IngredientNotFoundError("Ingredient not found");
      const cost = unitCost(row.purchasePriceRwf, ingredient.baseQtyPerPurchaseUnit);
      const [updatedIngredient] = await tx.update(ingredients).set({
        purchasePriceRwf: row.purchasePriceRwf, unitCostRwf: cost?.toString(), updatedAt: new Date()
      }).where(eq(ingredients.id, row.ingredientId)).returning();
      updated.push(updatedIngredient);
    }
    return updated;
  });
}
