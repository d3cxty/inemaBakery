import { batchCost, toBase } from "@inema/domain";
import { Decimal } from "decimal.js";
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
type RecipeItemInput = {
  ingredientId: number;
  qtyBase?: string;
  qty?: string;
  unit?: "kg" | "g" | "gram" | "pc" | "piece" | "fraction" | "flat";
  ingredientBaseUnit?: "gram" | "piece" | "fraction" | "flat";
  overrideUnitCostRwf?: string;
  note?: string;
};

function normalizeItem(item: RecipeItemInput) {
  let qtyBase = item.qtyBase;
  if (item.qty !== undefined && item.unit !== undefined && item.ingredientBaseUnit !== undefined) {
    qtyBase = toBase(item.qty, item.unit as "kg" | "g" | "gram" | "pc" | "piece" | "fraction" | "flat", item.ingredientBaseUnit).toString();
  } else if (item.qty !== undefined && item.unit !== undefined) {
    const baseUnit = item.unit === "kg" || item.unit === "g" || item.unit === "gram" ? "gram"
      : item.unit === "pc" || item.unit === "piece" ? "piece"
      : item.unit;
    qtyBase = toBase(item.qty, item.unit as "kg" | "g" | "gram" | "pc" | "piece" | "fraction" | "flat", baseUnit).toString();
  }
  if (qtyBase === undefined) throw new Error("Item quantity is required");
  return { ingredientId: item.ingredientId, qtyBase, overrideUnitCostRwf: item.overrideUnitCostRwf, note: item.note };
}

export async function createRecipe(db: Db, input: { productId: number; name: string; overheadLabel?: string; overheadCostRwf?: string; items?: RecipeItemInput[]; yields?: Array<{ tierId: number; units: number }> }) {
  return db.transaction(async (tx) => {
    const [recipe] = await tx.insert(recipes).values({ productId: input.productId, name: input.name, overheadLabel: input.overheadLabel, overheadCostRwf: input.overheadCostRwf ?? "0" }).returning();
    if (input.items?.length) await tx.insert(recipeItems).values(input.items.map((item) => ({ ...normalizeItem(item), recipeId: recipe.id })));
    if (input.yields?.length) await tx.insert(recipeYields).values(input.yields.map((yieldRow) => ({ ...yieldRow, recipeId: recipe.id })));
    return getRecipe(tx as never as Db, recipe.id);
  });
}
export async function getRecipeCostPreview(db: Db, id: number, scale = 1) {
  const recipe = await getRecipe(db, id);
  const ingredientRows = await Promise.all(recipe.items.map(async (item) => {
    const [ingredient] = await db.select().from(ingredients).where(eq(ingredients.id, item.ingredientId));
    return {
      ingredientId: item.ingredientId,
      name: ingredient?.name ?? "Unknown ingredient",
      baseUnit: ingredient?.baseUnit ?? "gram",
      qtyBase: item.qtyBase,
      unitCost: ingredient?.unitCostRwf ?? null,
      overrideUnitCost: item.overrideUnitCostRwf
    };
  }));
  if (!Number.isFinite(scale) || scale <= 0) throw Object.assign(new Error("Scale must be greater than zero"), { code: "VALIDATION_ERROR", status: 400 });
  const scaledRows = ingredientRows.map((row) => ({ ...row, qtyBase: new Decimal(row.qtyBase).times(scale).toString() }));
  const cost = batchCost(scaledRows, recipe.overheadCostRwf);
  const lines = scaledRows.map((row) => {
    const unitCost = row.overrideUnitCost ? new Decimal(row.overrideUnitCost) : row.unitCost ? new Decimal(row.unitCost) : null;
    const lineCost = unitCost === null ? null : new Decimal(row.qtyBase).times(unitCost);
    return { ingredientId: row.ingredientId, name: row.name, baseUnit: row.baseUnit, qtyBase: row.qtyBase, unitCost: unitCost?.toString() ?? null, lineCost: lineCost?.toString() ?? null };
  });
  const perTier = recipe.yields.map((yieldRow) => {
    const units = new Decimal(yieldRow.units).times(scale);
    const perUnit = cost.complete ? new Decimal(cost.totalCost).dividedBy(units).toString() : null;
    return { tierId: yieldRow.tierId, units: units.toString(), perUnit };
  });
  return {
    recipeName: recipe.name,
    lines,
    ingredientCost: cost.ingredientCost.toString(),
    overhead: new Decimal(recipe.overheadCostRwf).toString(),
    totalCost: cost.totalCost.toString(),
    perUnit: recipe.baseRecipeUnits > 0 && cost.complete ? new Decimal(cost.totalCost).dividedBy(new Decimal(recipe.baseRecipeUnits).times(scale)).toString() : null,
    perTier,
    complete: cost.complete,
    missingIngredientIds: cost.missingIngredientIds
  };
}
export async function deleteRecipe(db: Db, id: number) { await db.delete(recipes).where(eq(recipes.id, id)); }
export async function updateRecipe(db: Db, id: number, input: Parameters<typeof createRecipe>[1]) {
  return db.transaction(async (tx) => {
    const [recipe] = await tx.update(recipes).set({ productId: input.productId, name: input.name, overheadLabel: input.overheadLabel, overheadCostRwf: input.overheadCostRwf ?? "0" }).where(eq(recipes.id, id)).returning();
    if (!recipe) throw new Error("Recipe not found");
    await tx.delete(recipeItems).where(eq(recipeItems.recipeId, id));
    await tx.delete(recipeYields).where(eq(recipeYields.recipeId, id));
    if (input.items?.length) await tx.insert(recipeItems).values(input.items.map((item) => ({ ...normalizeItem(item), recipeId: id })));
    if (input.yields?.length) await tx.insert(recipeYields).values(input.yields.map((yieldRow) => ({ ...yieldRow, recipeId: id })));
    return getRecipe(tx as never as Db, id);
  });
}
