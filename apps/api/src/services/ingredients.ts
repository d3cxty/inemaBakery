import { preservesBaseUnit, resolvePurchaseUnit, unitCost, type PurchaseUnitType } from "@inema/domain";
import { Decimal } from "decimal.js";
import { and, eq, ilike, lt, isNull } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { ingredients, productionBatchItems, recipeItems, stockMovements } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
export class IngredientNotFoundError extends Error {}

type PacketBase = "g" | "ml" | "pc" | "fraction" | "flat";

export type CreateIngredientInput = {
  name: string;
  purchaseUnitType: PurchaseUnitType;
  size?: string;
  packetBase?: PacketBase;
  packetShare?: string;
  purchasePriceRwf?: string;
  lowStockThreshold?: string;
  startingStock?: string;
};

export type UpdateIngredientInput = {
  name?: string;
  purchaseUnitType?: PurchaseUnitType;
  size?: string;
  packetBase?: PacketBase;
  packetShare?: string;
  purchasePriceRwf?: string;
  lowStockThreshold?: string;
};

export async function listIngredients(db: Db, search?: string, filter?: "low" | "missing-price") {
  const searchClause = search ? ilike(ingredients.name, `%${search}%`) : undefined;
  const filterClause = filter === "missing-price"
    ? isNull(ingredients.purchasePriceRwf)
    : filter === "low"
      ? lt(ingredients.currentStock, ingredients.lowStockThreshold)
      : undefined;
  return db.select().from(ingredients).where(searchClause && filterClause ? and(searchClause, filterClause) : searchClause ?? filterClause);
}
export async function getIngredient(db: Db, id: number) {
  const [ingredient] = await db.select().from(ingredients).where(eq(ingredients.id, id));
  if (!ingredient) throw new IngredientNotFoundError("Ingredient not found");
  return ingredient;
}
export async function createIngredient(db: Db, input: CreateIngredientInput) {
  const resolved = resolvePurchaseUnit(input.purchaseUnitType, { size: input.size, packetBase: input.packetBase, packetShare: input.packetShare });
  const cost = input.purchasePriceRwf === undefined ? null : unitCost(input.purchasePriceRwf, resolved.baseQtyPerPurchaseUnit);
  const [created] = await db.insert(ingredients).values({
    name: input.name, baseUnit: resolved.baseUnit, purchaseUnitType: input.purchaseUnitType,
    baseQtyPerPurchaseUnit: resolved.baseQtyPerPurchaseUnit.toString(), purchasePriceRwf: input.purchasePriceRwf,
    unitCostRwf: cost?.toString(), currentStock: input.startingStock ?? "0",
    lowStockThreshold: input.lowStockThreshold ?? null
  }).returning();
  return created;
}
export async function renameIngredient(db: Db, id: number, name: string) {
  await getIngredient(db, id);
  try {
    const [updated] = await db.update(ingredients).set({ name, updatedAt: new Date() }).where(eq(ingredients.id, id)).returning();
    return updated;
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "23505") {
      throw Object.assign(new Error("Ingredient name already in use"), { code: "CONFLICT" });
    }
    throw error;
  }
}
export async function updateIngredient(db: Db, id: number, input: UpdateIngredientInput) {
  const ingredient = await getIngredient(db, id);
  const type = input.purchaseUnitType ?? ingredient.purchaseUnitType;
  const changingConversion = input.purchaseUnitType !== undefined || input.size !== undefined || input.packetBase !== undefined || input.packetShare !== undefined;
  const packetBaseFallback = ingredient.baseUnit === "gram" ? "g" : ingredient.baseUnit === "piece" ? "pc" : ingredient.baseUnit;
  const resolved = changingConversion ? resolvePurchaseUnit(type, {
    size: input.size,
    packetBase: input.packetBase ?? (type === "packet" ? packetBaseFallback : undefined),
    packetShare: input.packetShare
  }) : null;
  if (resolved && !preservesBaseUnit(ingredient.baseUnit, resolved.baseUnit)) {
    throw Object.assign(new Error("That purchase unit would reinterpret stored stock and history. Choose a unit in the same base family."), { code: "CONFLICT", status: 409 });
  }
  const baseQty = resolved ? resolved.baseQtyPerPurchaseUnit : new Decimal(ingredient.baseQtyPerPurchaseUnit);
  const price = input.purchasePriceRwf !== undefined ? input.purchasePriceRwf : ingredient.purchasePriceRwf;
  const nextCost = resolved || input.purchasePriceRwf !== undefined ? unitCost(price, baseQty) : ingredient.unitCostRwf;
  const values = {
    ...(input.name === undefined ? {} : { name: input.name }),
    ...(resolved ? {
      purchaseUnitType: type,
      baseUnit: resolved.baseUnit,
      baseQtyPerPurchaseUnit: baseQty.toString()
    } : {}),
    ...(nextCost === undefined ? {} : { unitCostRwf: nextCost === null ? null : nextCost.toString() }),
    ...(input.purchasePriceRwf === undefined ? {} : { purchasePriceRwf: input.purchasePriceRwf }),
    ...(input.lowStockThreshold === undefined ? {} : { lowStockThreshold: input.lowStockThreshold }),
    updatedAt: new Date()
  };
  try {
    const [updated] = await db.update(ingredients).set(values).where(eq(ingredients.id, id)).returning();
    return updated;
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "23505") {
      throw Object.assign(new Error("Ingredient name already in use"), { code: "CONFLICT", status: 409 });
    }
    throw error;
  }
}

export async function deleteIngredient(db: Db, id: number) {
  const [movements, recipeLines, batchLines] = await Promise.all([
    db.select().from(stockMovements).where(eq(stockMovements.ingredientId, id)),
    db.select().from(recipeItems).where(eq(recipeItems.ingredientId, id)),
    db.select().from(productionBatchItems).where(eq(productionBatchItems.ingredientId, id))
  ]);
  if (movements.length || recipeLines.length || batchLines.length) {
    throw Object.assign(new Error("Ingredient has stock or recipe history and cannot be deleted"), { code: "CONFLICT", status: 409 });
  }
  const [deleted] = await db.delete(ingredients).where(eq(ingredients.id, id)).returning();
  if (!deleted) throw Object.assign(new Error("Ingredient not found"), { code: "NOT_FOUND", status: 404 });
  return deleted;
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

export async function importPrices(db: Db, csv: string, preview: boolean) {
  const lines = csv.trim().split(/\r?\n/);
  const [, ...data] = lines;
  const rows = data.filter(Boolean).map((line) => {
    const [name, purchaseUnitType, purchasePriceRwf] = line.split(",").map((value) => value.trim());
    return { name, purchaseUnitType, purchasePriceRwf };
  });
  const existing = await db.select().from(ingredients);
  const matched = rows.flatMap((row) => {
    const ingredient = existing.find((item) => item.name === row.name);
    return ingredient ? [{ ingredientId: ingredient.id, name: row.name, oldPrice: ingredient.purchasePriceRwf, newPrice: row.purchasePriceRwf }] : [];
  });
  const unmatched = rows.filter((row) => !existing.some((item) => item.name === row.name)).map((row) => ({ name: row.name, reason: "Ingredient not found" }));
  if (!preview) await bulkUpdatePrices(db, matched.map((row) => ({ ingredientId: row.ingredientId, purchasePriceRwf: row.newPrice })));
  return { matched, unmatched, changed: matched.filter((row) => row.oldPrice !== row.newPrice), applied: !preview };
}
