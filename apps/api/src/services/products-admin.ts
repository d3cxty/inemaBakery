import { eq } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import {
  productionBatchOutputs,
  productionBatches,
  productionRequests,
  productTiers,
  products,
  recipeItems,
  recipes,
  recipeYields,
  sales,
  shopStock,
  shopTransfers
} from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
type TransactionDb = Parameters<Parameters<Db["transaction"]>[0]>[0];
type WriteDb = Db | TransactionDb;

type RecipeLineInput = { ingredientId: number; qtyBase: string; note?: string | null };
type ProductWriteInput = {
  name: string;
  active?: boolean;
  priceRwf?: string | null;
  overheadCostRwf?: string;
  ingredients?: RecipeLineInput[];
};

async function saveRecipe(db: WriteDb, product: { id: number; name: string }, input: Partial<ProductWriteInput>) {
  if (input.ingredients === undefined && input.overheadCostRwf === undefined) return;
  const [existing] = await db.select().from(recipes).where(eq(recipes.productId, product.id));
  let recipeId: number;
  if (existing) {
    recipeId = existing.id;
    await db.update(recipes).set({
      ...(input.name === undefined ? {} : { name: input.name }),
      ...(input.overheadCostRwf === undefined ? {} : { overheadCostRwf: input.overheadCostRwf })
    }).where(eq(recipes.id, existing.id));
    await db.delete(recipeItems).where(eq(recipeItems.recipeId, existing.id));
  } else {
    const [created] = await db.insert(recipes).values({
      productId: product.id,
      name: product.name,
      overheadCostRwf: input.overheadCostRwf ?? "0",
      baseRecipeUnits: 0
    }).returning();
    recipeId = created.id;
  }
  if (input.ingredients?.length) {
    await db.insert(recipeItems).values(input.ingredients.map((line) => ({
      recipeId, ingredientId: line.ingredientId, qtyBase: line.qtyBase, note: line.note ?? null
    })));
  }
}

function conflict(message: string) {
  return Object.assign(new Error(message), { code: "CONFLICT", status: 409 });
}
function notFound(message: string) {
  return Object.assign(new Error(message), { code: "NOT_FOUND", status: 404 });
}

export async function createProduct(db: Db, input: ProductWriteInput) {
  try {
    return await db.transaction(async (tx) => {
      const [created] = await tx.insert(products).values({
        name: input.name,
        active: input.active ?? true,
        ...(input.priceRwf === undefined ? {} : { priceRwf: input.priceRwf })
      }).returning();
      await saveRecipe(tx, created, input);
      return created;
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "23505") {
      throw conflict("Product name already in use");
    }
    throw error;
  }
}

export async function updateProduct(db: Db, id: number, input: Partial<ProductWriteInput>) {
  const [current] = await db.select().from(products).where(eq(products.id, id));
  if (!current) throw notFound("Product not found");
  try {
    return await db.transaction(async (tx) => {
      const [updated] = await tx.update(products).set({
        ...(input.name === undefined ? {} : { name: input.name }),
        ...(input.active === undefined ? {} : { active: input.active }),
        ...(input.priceRwf === undefined ? {} : { priceRwf: input.priceRwf })
      }).where(eq(products.id, id)).returning();
      await saveRecipe(tx, { id, name: input.name ?? current.name }, input);
      return updated;
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "23505") {
      throw conflict("Product name already in use");
    }
    throw error;
  }
}

export async function deleteProduct(db: Db, id: number) {
  const [batches, requests, stock, tiers] = await Promise.all([
    db.select().from(productionBatches).where(eq(productionBatches.productId, id)),
    db.select().from(productionRequests).where(eq(productionRequests.productId, id)),
    db.select().from(shopStock).where(eq(shopStock.productId, id)),
    db.select().from(productTiers).where(eq(productTiers.productId, id))
  ]);
  if (batches.length || requests.length || stock.length || tiers.length) {
    throw conflict("Product has batches, requests, tiers or shop stock and cannot be deleted");
  }
  const [deleted] = await db.delete(products).where(eq(products.id, id)).returning();
  if (!deleted) throw notFound("Product not found");
  return deleted;
}

export async function deleteTier(db: Db, id: number) {
  const [tierSales, outputs, transfers, requests, stock, yields, batches] = await Promise.all([
    db.select().from(sales).where(eq(sales.tierId, id)),
    db.select().from(productionBatchOutputs).where(eq(productionBatchOutputs.tierId, id)),
    db.select().from(shopTransfers).where(eq(shopTransfers.tierId, id)),
    db.select().from(productionRequests).where(eq(productionRequests.tierId, id)),
    db.select().from(shopStock).where(eq(shopStock.tierId, id)),
    db.select().from(recipeYields).where(eq(recipeYields.tierId, id)),
    db.select().from(productionBatches).where(eq(productionBatches.saleTierId, id))
  ]);
  if (tierSales.length || outputs.length || transfers.length || requests.length || stock.length || yields.length || batches.length) {
    throw conflict("Tier has sales, batches, transfers or stock and cannot be deleted");
  }
  const [deleted] = await db.delete(productTiers).where(eq(productTiers.id, id)).returning();
  if (!deleted) throw notFound("Tier not found");
  return deleted;
}
