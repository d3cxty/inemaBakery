import { batchCost } from "@inema/domain";
import { eq } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { ingredients, productTiers, products, recipeItems, recipeYields, recipes } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
export async function listProducts(db: Db) { return db.select().from(products); }
export async function listRecipes(db: Db) { return db.select().from(recipes); }
export async function getRecipe(db: Db, id: number) {
  const [recipe] = await db.select().from(recipes).where(eq(recipes.id, id));
  if (!recipe) throw new Error("Recipe not found");
  const [items, yields] = await Promise.all([
    db.select().from(recipeItems).where(eq(recipeItems.recipeId, id)),
    db.select().from(recipeYields).where(eq(recipeYields.recipeId, id))
  ]);
  return { ...recipe, items, yields };
}
export async function createRecipe(db: Db, input: { productId: number; name: string; overheadLabel?: string; overheadCostRwf?: string; items?: Array<{ ingredientId: number; qtyBase: string; overrideUnitCostRwf?: string; note?: string }>; yields?: Array<{ tierId: number; units: number }> }) {
  return db.transaction(async (tx) => {
    const [recipe] = await tx.insert(recipes).values({ productId: input.productId, name: input.name, overheadLabel: input.overheadLabel, overheadCostRwf: input.overheadCostRwf ?? "0" }).returning();
    if (input.items?.length) await tx.insert(recipeItems).values(input.items.map((item) => ({ ...item, recipeId: recipe.id })));
    if (input.yields?.length) await tx.insert(recipeYields).values(input.yields.map((yieldRow) => ({ ...yieldRow, recipeId: recipe.id })));
    return getRecipe(tx as never as Db, recipe.id);
  });
}
export async function getRecipeCostPreview(db: Db, id: number) {
  const recipe = await getRecipe(db, id);
  const ingredientRows = await Promise.all(recipe.items.map(async (item) => {
    const [ingredient] = await db.select().from(ingredients).where(eq(ingredients.id, item.ingredientId));
    return { ingredientId: item.ingredientId, qtyBase: item.qtyBase, unitCost: ingredient?.unitCostRwf ?? null, overrideUnitCost: item.overrideUnitCostRwf };
  }));
  return batchCost(ingredientRows, recipe.overheadCostRwf);
}
export async function deleteRecipe(db: Db, id: number) { await db.delete(recipes).where(eq(recipes.id, id)); }
export async function updateRecipe(db: Db, id: number, input: Parameters<typeof createRecipe>[1]) {
  return db.transaction(async (tx) => {
    const [recipe] = await tx.update(recipes).set({ productId: input.productId, name: input.name, overheadLabel: input.overheadLabel, overheadCostRwf: input.overheadCostRwf ?? "0" }).where(eq(recipes.id, id)).returning();
    if (!recipe) throw new Error("Recipe not found");
    await tx.delete(recipeItems).where(eq(recipeItems.recipeId, id));
    await tx.delete(recipeYields).where(eq(recipeYields.recipeId, id));
    if (input.items?.length) await tx.insert(recipeItems).values(input.items.map((item) => ({ ...item, recipeId: id })));
    if (input.yields?.length) await tx.insert(recipeYields).values(input.yields.map((yieldRow) => ({ ...yieldRow, recipeId: id })));
    return getRecipe(tx as never as Db, id);
  });
}
