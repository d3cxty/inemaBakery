import { batchCost } from "@inema/domain";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Decimal } from "decimal.js";
import type { createDb } from "../db/client.js";
import { ingredients, productTiers, productionBatchItems, productionBatchOutputs, productionBatches, recipeItems, recipes, stockMovements } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
export type BatchMode = "default" | "inline_override" | "custom" | "reverse_calculator";
export type Shortfall = { ingredientId: number; name: string; need: string; have: string };
export type BatchLineInput = { ingredientId: number; qtyBase: string; overrideUnitCostRwf?: string | null; note?: string | null };
export type BatchPayload = {
  recipeId: number;
  batchDate?: string;
  scale?: string;
  targetUnits?: number;
  baseRecipeUnits?: number;
  lines?: BatchLineInput[];
  outputs?: Array<{ tierId: number; units: number }>;
  saveAsTemplate?: boolean;
  actorUserId?: number | null;
};
export class InsufficientStockError extends Error {
  code = "INSUFFICIENT_STOCK";
  constructor(public shortfalls: Shortfall[]) { super("Insufficient stock"); }
}

export function resolveBatchLines(mode: BatchMode, recipeLines: Array<{ ingredientId: number; qtyBase: string; overrideUnitCostRwf?: string | null; note?: string | null }>, payload: Partial<BatchPayload>) {
  if (mode === "custom") {
    return (payload.lines ?? []).map((line) => ({ ingredientId: line.ingredientId, qtyBase: new Decimal(line.qtyBase).toString(), overrideUnitCostRwf: line.overrideUnitCostRwf ?? null, note: line.note ?? null }));
  }

  let scale = new Decimal(payload.scale ?? "1");
  if (mode === "reverse_calculator") {
    const baseUnits = new Decimal(payload.baseRecipeUnits ?? 0);
    if (!payload.targetUnits || payload.targetUnits <= 0 || baseUnits.lte(0)) throw Object.assign(new Error("Reverse calculator requires targetUnits and positive baseRecipeUnits"), { code: "VALIDATION_ERROR", status: 400 });
    scale = new Decimal(payload.targetUnits).dividedBy(baseUnits);
  }

  const overrides = new Map((payload.lines ?? []).map((line) => [line.ingredientId, line]));
  return recipeLines.map((line) => {
    const override = mode === "inline_override" ? overrides.get(line.ingredientId) : undefined;
    return {
      ingredientId: line.ingredientId,
      qtyBase: new Decimal(override?.qtyBase ?? line.qtyBase).times(mode === "inline_override" && override?.qtyBase ? 1 : scale).toString(),
      overrideUnitCostRwf: override?.overrideUnitCostRwf ?? line.overrideUnitCostRwf ?? null,
      note: override?.note ?? line.note ?? null
    };
  });
}

export async function previewBatch(db: Db, mode: BatchMode, payload: BatchPayload) {
  const [recipe] = await db.select().from(recipes).where(eq(recipes.id, payload.recipeId));
  if (!recipe) throw new Error("Recipe not found");
  const items = await db.select().from(recipeItems).where(eq(recipeItems.recipeId, payload.recipeId));
  const reversePayload = mode === "reverse_calculator" ? { ...payload, baseRecipeUnits: recipe.baseRecipeUnits } : payload;
  const resolved = resolveBatchLines(mode, items, reversePayload);
  const ids = [...new Set(resolved.map((line) => line.ingredientId))];
  const rows = ids.length ? await db.select().from(ingredients).where(inArray(ingredients.id, ids)) : [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  const warnings: Shortfall[] = [];
  const costItems = resolved.map((line) => {
    const ingredient = byId.get(line.ingredientId);
    const need = new Decimal(line.qtyBase);
    const have = new Decimal(ingredient?.currentStock ?? "0");
    const low = ingredient?.lowStockThreshold !== null && ingredient?.lowStockThreshold !== undefined
      ? have.lte(ingredient.lowStockThreshold)
      : false;
    if (need.gt(have) || have.lt(0) || low) warnings.push({ ingredientId: line.ingredientId, name: ingredient?.name ?? "Unknown", need: need.toString(), have: have.toString() });
    return { ingredientId: line.ingredientId, qtyBase: need, unitCost: ingredient?.unitCostRwf ?? null, overrideUnitCost: line.overrideUnitCostRwf };
  });
  const cost = batchCost(costItems, recipe.overheadCostRwf);
  const lines = costItems.map((line) => {
    const effective = line.overrideUnitCost === null || line.overrideUnitCost === undefined ? line.unitCost : line.overrideUnitCost;
    const unitCost = effective === null ? null : new Decimal(effective);
    return { ingredientId: line.ingredientId, qtyBase: new Decimal(line.qtyBase), unitCost, lineCost: unitCost === null ? null : new Decimal(line.qtyBase).times(unitCost) };
  });
  return { lines, ingredientCost: cost.ingredientCost, overhead: new Decimal(recipe.overheadCostRwf), totalCost: cost.totalCost, complete: cost.complete, missingIngredientIds: cost.missingIngredientIds, warnings };
}

export async function previewProduction(db: Db, recipeId: number, scale: string) {
  const estimate = await previewBatch(db, "default", { recipeId, scale });
  const ids = estimate.lines.map((line) => line.ingredientId);
  const rows = ids.length ? await db.select().from(ingredients).where(inArray(ingredients.id, ids)) : [];
  const byId = new Map(rows.map((row) => [row.id, row]));
  return estimate.lines.map((line) => {
    const have = new Decimal(byId.get(line.ingredientId)?.currentStock ?? "0");
    const need = line.qtyBase;
    return { ingredientId: line.ingredientId, name: byId.get(line.ingredientId)?.name ?? "Unknown", need: need.toString(), have: have.toString(), shortfall: Decimal.max(0, need.minus(have)).toString() };
  });
}

export async function listProductionBatches(db: Db) {
  return db.select().from(productionBatches);
}

export async function getProductionBatch(db: Db, batchId: number) {
  const [batch] = await db.select().from(productionBatches).where(eq(productionBatches.id, batchId));
  if (!batch) throw Object.assign(new Error("Production batch not found"), { code: "NOT_FOUND", status: 404 });
  const [items, outputs] = await Promise.all([
    db.select().from(productionBatchItems).where(eq(productionBatchItems.batchId, batchId)),
    db.select().from(productionBatchOutputs).where(eq(productionBatchOutputs.batchId, batchId))
  ]);
  const ingredientIds = [...new Set(items.map((item) => item.ingredientId))];
  const tierIds = [...new Set(outputs.map((output) => output.tierId))];
  const [ingredientRows, tierRows] = await Promise.all([
    ingredientIds.length ? db.select().from(ingredients).where(inArray(ingredients.id, ingredientIds)) : Promise.resolve([]),
    tierIds.length ? db.select().from(productTiers).where(inArray(productTiers.id, tierIds)) : Promise.resolve([])
  ]);
  const ingredientById = new Map(ingredientRows.map((row) => [row.id, row]));
  const tierById = new Map(tierRows.map((row) => [row.id, row]));
  return {
    ...batch,
    items: items.map((item) => {
      const ingredient = ingredientById.get(item.ingredientId);
      return { ...item, name: ingredient?.name ?? "Unknown ingredient", baseUnit: ingredient?.baseUnit ?? "gram" };
    }),
    outputs: outputs.map((output) => ({ ...output, label: tierById.get(output.tierId)?.label ?? "Unknown tier" }))
  };
}

export async function logBatch(db: Db, input: BatchPayload & { mode?: BatchMode }) {
  const mode = input.mode ?? "default";
  return db.transaction(async (tx) => {
    const [recipe] = await tx.select().from(recipes).where(eq(recipes.id, input.recipeId));
    if (!recipe) throw new Error("Recipe not found");
    const items = await tx.select().from(recipeItems).where(eq(recipeItems.recipeId, input.recipeId));
    const reversePayload = mode === "reverse_calculator" ? { ...input, baseRecipeUnits: recipe.baseRecipeUnits } : input;
    const resolved = resolveBatchLines(mode, items, reversePayload);

    if (input.saveAsTemplate && mode === "inline_override") {
      for (const item of resolved) {
        await tx.update(recipeItems).set({ qtyBase: item.qtyBase, overrideUnitCostRwf: item.overrideUnitCostRwf, note: item.note }).where(and(eq(recipeItems.recipeId, recipe.id), eq(recipeItems.ingredientId, item.ingredientId)));
      }
    }

    const ids = [...new Set(resolved.map((item) => item.ingredientId))];
    if (ids.length && typeof tx.execute === "function") {
      await tx.execute(sql`SELECT id FROM ${ingredients} WHERE ${inArray(ingredients.id, ids)} ORDER BY id FOR UPDATE`);
    }
    const rows = ids.length ? await tx.select().from(ingredients).where(inArray(ingredients.id, ids)) : [];
    const byId = new Map(rows.map((row) => [row.id, row]));

    const warnings: Shortfall[] = [];
    const costItems = resolved.map((item) => {
      const ingredient = byId.get(item.ingredientId);
      const qty = new Decimal(item.qtyBase);
      const have = new Decimal(ingredient?.currentStock ?? "0");
      const low = ingredient?.lowStockThreshold !== null && ingredient?.lowStockThreshold !== undefined
        ? have.lte(ingredient.lowStockThreshold)
        : false;
      if (qty.gt(have) || have.lt(0) || low) warnings.push({ ingredientId: item.ingredientId, name: ingredient?.name ?? "Unknown", need: qty.toString(), have: have.toString() });
      return { ingredientId: item.ingredientId, qtyBase: qty.toString(), unitCost: ingredient?.unitCostRwf ?? null, overrideUnitCost: item.overrideUnitCostRwf };
    });
    const cost = batchCost(costItems, recipe.overheadCostRwf);
    const dbMode = mode === "inline_override" ? "override" : mode === "reverse_calculator" ? "reverse" : mode;
    const [batch] = await tx.insert(productionBatches).values({
      batchDate: input.batchDate ?? new Date().toISOString().slice(0, 10), recipeId: recipe.id, productId: recipe.productId,
      mode: dbMode, ingredientCostRwf: cost.ingredientCost.toDecimalPlaces(2).toString(), overheadCostRwf: recipe.overheadCostRwf,
      totalProductionCostRwf: cost.totalCost.toDecimalPlaces(2).toString(), costComplete: cost.complete, actorUserId: input.actorUserId ?? null
    }).returning();

    if (input.outputs?.length) {
      await tx.insert(productionBatchOutputs).values(input.outputs.map((output) => ({ ...output, batchId: batch.id, actorUserId: input.actorUserId ?? null })));
    }

    for (const item of resolved) {
      const qty = new Decimal(item.qtyBase);
      const ingredient = byId.get(item.ingredientId);
      const effectiveCost = item.overrideUnitCostRwf ?? ingredient?.unitCostRwf ?? null;
      const lineCost = effectiveCost === null ? null : qty.times(effectiveCost).toDecimalPlaces(2).toString();
      await tx.insert(productionBatchItems).values({
        batchId: batch.id, ingredientId: item.ingredientId, qtyBase: qty.toString(),
        unitCostRwfSnapshot: ingredient?.unitCostRwf ?? null, lineCostRwfSnapshot: lineCost,
        overrideUnitCostRwfSnapshot: item.overrideUnitCostRwf ?? null, note: item.note ?? null, actorUserId: input.actorUserId ?? null
      });
      await tx.insert(stockMovements).values({
        ingredientId: item.ingredientId, movementType: "production_use", qtyDelta: qty.negated().toString(),
        unitCostAtMoveRwf: ingredient?.unitCostRwf ?? null, totalCostRwf: lineCost,
        referenceType: "production_batch", referenceId: batch.id, actorUserId: input.actorUserId ?? null
      });
      await tx.update(ingredients).set({
        currentStock: new Decimal(ingredient?.currentStock ?? "0").minus(qty).toString(), actorUserId: input.actorUserId ?? null, updatedAt: new Date()
      }).where(eq(ingredients.id, item.ingredientId));
    }
    return { batchId: batch.id, warnings };
  });
}
