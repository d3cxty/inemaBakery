import { batchCost, batchProfit, deriveDeliveryStatus, type DeliveryStatus } from "@inema/domain";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Decimal } from "decimal.js";
import type { createDb } from "../db/client.js";
import { ingredients, productTiers, products, productionBatchItems, productionBatchOutputs, productionBatches, productionRequests, recipeItems, recipeYields, recipes, shopTransfers, stockMovements } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
type TransactionDb = Parameters<Parameters<Db["transaction"]>[0]>[0];
type BatchDb = Db | TransactionDb;
export type BatchMode = "default" | "inline_override" | "custom" | "reverse_calculator";
export type Shortfall = { ingredientId: number; name: string; need: string; have: string };
export type BatchLineInput = { ingredientId: number; qtyBase: string; overrideUnitCostRwf?: string | null; note?: string | null };
export type BatchPayload = {
  recipeId?: number;
  sourceBatchId?: number;
  productId?: number;
  batchDate?: string;
  scale?: string;
  targetUnits?: number;
  baseRecipeUnits?: number;
  overheadCostRwf?: string;
  saleTierId?: number;
  salePriceRwf?: string | null;
  saleUnits?: number;
  lines?: BatchLineInput[];
  outputs?: Array<{ tierId: number; units: number }>;
  saveAsTemplate?: boolean;
  actorUserId?: number | null;
};
export type SaleSnapshot = { saleTierId: number | null; salePriceRwf: string | null; saleUnits: number; profitRwf: string | null };
export class InsufficientStockError extends Error {
  code = "INSUFFICIENT_STOCK";
  constructor(public shortfalls: Shortfall[]) { super("Insufficient stock"); }
}

export type TransferInfo = { id: number; tierId: number; unitsSent: number; status: "pending" | "confirmed"; confirmedAt: string | Date | null };

function normalizeLine(line: BatchLineInput) {
  return {
    ingredientId: line.ingredientId,
    qtyBase: new Decimal(line.qtyBase).toString(),
    overrideUnitCostRwf: line.overrideUnitCostRwf ?? null,
    note: line.note ?? null
  };
}

export function mergeBatchLines(base: BatchLineInput[], additions: BatchLineInput[] = []) {
  const lines = new Map(base.map((line) => [line.ingredientId, normalizeLine(line)]));
  for (const line of additions) lines.set(line.ingredientId, normalizeLine(line));
  return [...lines.values()];
}

export function resolveSaleSnapshot(input: {
  outputs: Array<{ tierId: number; units: number }>;
  tierPriceRwf?: string | null;
  salePriceRwf?: string | null;
  saleTierId?: number | null;
  saleUnits?: number;
  totalCostRwf: string;
}): SaleSnapshot {
  const outputUnits = input.outputs.reduce((sum, output) => sum.plus(output.units), new Decimal(0));
  const saleUnits = input.saleUnits ?? (input.outputs.length ? outputUnits.toNumber() : 0);
  const salePriceRwf = input.salePriceRwf !== undefined && input.salePriceRwf !== null
    ? input.salePriceRwf
    : input.tierPriceRwf ?? null;
  const profit = batchProfit({ salePriceRwf, units: saleUnits, totalCostRwf: input.totalCostRwf });
  return {
    saleTierId: input.saleTierId ?? input.outputs[0]?.tierId ?? null,
    salePriceRwf,
    saleUnits,
    profitRwf: profit === null ? null : profit.toDecimalPlaces(2).toString()
  };
}

export function deriveBatchOutputs(yields: Array<{ tierId: number; units: number }>, scale: string) {
  return yields.map((row) => ({
    tierId: row.tierId,
    units: new Decimal(row.units).times(scale).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber()
  }));
}

export function attachDeliveryInfo<T extends { id: number }>(batches: T[], transfers: Array<TransferInfo & { batchId: number }>) {
  return batches.map((batch) => {
    const rows = transfers.filter((transfer) => transfer.batchId === batch.id);
    return {
      ...batch,
      deliveryStatus: deriveDeliveryStatus(rows.map((transfer) => transfer.status)) as DeliveryStatus,
      transfers: rows.map((row) => ({ id: row.id, tierId: row.tierId, unitsSent: row.unitsSent, confirmedAt: row.confirmedAt }))
    };
  });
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

async function buildBatchPlan(db: BatchDb, mode: BatchMode, input: BatchPayload, lock = false) {
  const path = input.sourceBatchId ? "source" : input.recipeId ? "recipe" : "scratch";
  let productId: number;
  let recipeId: number | null = null;
  let overheadCostRwf = "0";
  let baseLines: BatchLineInput[] = [];
  let baseOutputs: Array<{ tierId: number | null; units: number }> = [];
  let baseRecipeUnits = 0;

  if (path === "source") {
    const [source] = await db.select().from(productionBatches).where(eq(productionBatches.id, input.sourceBatchId!));
    if (!source) throw Object.assign(new Error("Previous batch not found"), { code: "NOT_FOUND", status: 404 });
    const [items, outputs] = await Promise.all([
      db.select().from(productionBatchItems).where(eq(productionBatchItems.batchId, source.id)),
      db.select().from(productionBatchOutputs).where(eq(productionBatchOutputs.batchId, source.id))
    ]);
    productId = source.productId;
    recipeId = source.recipeId ?? null;
    overheadCostRwf = source.overheadCostRwf;
    baseLines = items.map((item) => ({ ingredientId: item.ingredientId, qtyBase: item.qtyBase, overrideUnitCostRwf: item.overrideUnitCostRwfSnapshot, note: item.note }));
    baseOutputs = outputs.map((output) => ({ tierId: output.tierId, units: output.units }));
    baseRecipeUnits = source.saleUnits ?? baseOutputs.reduce((sum, output) => sum + output.units, 0);
  } else if (path === "recipe") {
    const [recipe] = await db.select().from(recipes).where(eq(recipes.id, input.recipeId!));
    if (!recipe) throw new Error("Recipe not found");
    const [items, yields] = await Promise.all([
      db.select().from(recipeItems).where(eq(recipeItems.recipeId, recipe.id)),
      db.select().from(recipeYields).where(eq(recipeYields.recipeId, recipe.id))
    ]);
    productId = recipe.productId;
    recipeId = recipe.id;
    overheadCostRwf = recipe.overheadCostRwf;
    baseLines = items;
    baseOutputs = deriveBatchOutputs(yields, mode === "reverse_calculator" && recipe.baseRecipeUnits > 0
      ? new Decimal(input.targetUnits ?? 0).dividedBy(recipe.baseRecipeUnits).toString()
      : mode === "inline_override" ? "1" : input.scale ?? "1");
    baseRecipeUnits = recipe.baseRecipeUnits;
  } else {
    if (!input.productId) throw Object.assign(new Error("Choose a product or a previous batch"), { code: "VALIDATION_ERROR", status: 400 });
    productId = input.productId;
    overheadCostRwf = input.overheadCostRwf ?? "0";
    baseRecipeUnits = input.saleUnits ?? 0;
  }

  const [product] = await db.select().from(products).where(eq(products.id, productId));
  if (!product) throw Object.assign(new Error("Product not found"), { code: "VALIDATION_ERROR", status: 400 });

  const resolved = path === "source"
    ? mergeBatchLines(baseLines, input.lines ?? [])
    : path === "scratch"
      ? (input.lines ?? []).map(normalizeLine)
      : resolveBatchLines(mode, baseLines, mode === "reverse_calculator" ? { ...input, baseRecipeUnits } : input);
  const outputs = input.outputs?.length ? input.outputs : baseOutputs;
  const saleTierId = input.saleTierId ?? outputs[0]?.tierId ?? null;
  let tierPriceRwf: string | null = null;
  if (saleTierId) {
    const [tier] = await db.select().from(productTiers).where(eq(productTiers.id, saleTierId));
    if (!tier || tier.productId !== productId) throw Object.assign(new Error("Sale tier does not belong to this product"), { code: "VALIDATION_ERROR", status: 400 });
    tierPriceRwf = tier.priceRwf;
  }

  const ids = [...new Set(resolved.map((line) => line.ingredientId))];
  if (lock && ids.length && typeof db.execute === "function") {
    await db.execute(sql`SELECT id FROM ${ingredients} WHERE ${inArray(ingredients.id, ids)} ORDER BY id FOR UPDATE`);
  }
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
    return { ingredientId: line.ingredientId, qtyBase: new Decimal(line.qtyBase), unitCost: ingredient?.unitCostRwf ?? null, overrideUnitCost: line.overrideUnitCostRwf };
  });
  const cost = batchCost(costItems, overheadCostRwf);
  const lines = costItems.map((line) => {
    const effective = line.overrideUnitCost === null || line.overrideUnitCost === undefined ? line.unitCost : line.overrideUnitCost;
    const unitCost = effective === null ? null : new Decimal(effective);
    return { ingredientId: line.ingredientId, qtyBase: new Decimal(line.qtyBase), unitCost, lineCost: unitCost === null ? null : new Decimal(line.qtyBase).times(unitCost) };
  });
  const snapshot = resolveSaleSnapshot({
    outputs: outputs.flatMap((output) => output.tierId === null ? [] : [{ tierId: output.tierId, units: output.units }]),
    saleTierId,
    tierPriceRwf,
    salePriceRwf: input.salePriceRwf,
    saleUnits: input.saleUnits,
    totalCostRwf: cost.totalCost.toDecimalPlaces(2).toString()
  });
  const dbMode: "default" | "override" | "custom" | "reverse" = path === "recipe"
    ? mode === "inline_override" ? "override" : mode === "reverse_calculator" ? "reverse" : mode
    : "custom";
  return { product, recipeId, dbMode, resolved, outputs, byId, warnings, cost, lines, overheadCostRwf, snapshot, baseRecipeUnits };
}

export async function previewBatch(db: Db, mode: BatchMode, payload: BatchPayload) {
  const plan = await buildBatchPlan(db, mode, payload);
  return {
    lines: plan.lines,
    ingredientCost: plan.cost.ingredientCost,
    overhead: new Decimal(plan.overheadCostRwf),
    totalCost: plan.cost.totalCost,
    complete: plan.cost.complete,
    missingIngredientIds: plan.cost.missingIngredientIds,
    warnings: plan.warnings,
    sale: plan.snapshot
  };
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
  const batches = await db.select().from(productionBatches);
  const ids = batches.map((batch) => batch.id);
  const transfers = ids.length ? await db.select().from(shopTransfers).where(inArray(shopTransfers.batchId, ids)) : [];
  return attachDeliveryInfo(batches, transfers);
}

export async function getProductionBatch(db: Db, batchId: number) {
  const [batch] = await db.select().from(productionBatches).where(eq(productionBatches.id, batchId));
  if (!batch) throw Object.assign(new Error("Production batch not found"), { code: "NOT_FOUND", status: 404 });
  const [items, outputs] = await Promise.all([
    db.select().from(productionBatchItems).where(eq(productionBatchItems.batchId, batchId)),
    db.select().from(productionBatchOutputs).where(eq(productionBatchOutputs.batchId, batchId))
  ]);
  const ingredientIds = [...new Set(items.map((item) => item.ingredientId))];
  const tierIds = [...new Set(outputs.map((output) => output.tierId).filter((id): id is number => id !== null))];
  const [ingredientRows, tierRows, transferRows] = await Promise.all([
    ingredientIds.length ? db.select().from(ingredients).where(inArray(ingredients.id, ingredientIds)) : Promise.resolve([]),
    tierIds.length ? db.select().from(productTiers).where(inArray(productTiers.id, tierIds)) : Promise.resolve([]),
    db.select().from(shopTransfers).where(eq(shopTransfers.batchId, batchId))
  ]);
  const ingredientById = new Map(ingredientRows.map((row) => [row.id, row]));
  const tierById = new Map(tierRows.map((row) => [row.id, row]));
  const [withDelivery] = attachDeliveryInfo([batch], transferRows);
  return {
    ...withDelivery,
    items: items.map((item) => {
      const ingredient = ingredientById.get(item.ingredientId);
      return { ...item, name: ingredient?.name ?? "Unknown ingredient", baseUnit: ingredient?.baseUnit ?? "gram" };
    }),
    outputs: outputs.map((output) => ({ ...output, label: output.tierId === null ? "Unknown tier" : tierById.get(output.tierId)?.label ?? "Unknown tier" }))
  };
}

export async function logBatch(db: Db, input: BatchPayload & { mode?: BatchMode }) {
  const mode = input.mode ?? "default";
  return db.transaction(async (tx) => {
    const plan = await buildBatchPlan(tx, mode, input, true);
    let recipeId = plan.recipeId;

    if (input.saveAsTemplate) {
      const templateName = `${plan.product.name} template ${input.batchDate ?? new Date().toISOString().slice(0, 10)}`.slice(0, 120);
      const [template] = await tx.insert(recipes).values({
        productId: plan.product.id, name: templateName, overheadLabel: "Overhead",
        overheadCostRwf: plan.overheadCostRwf,
        baseRecipeUnits: plan.baseRecipeUnits || plan.snapshot.saleUnits || 0,
        actorUserId: input.actorUserId ?? null
      }).returning();
      recipeId = template.id;
      if (plan.resolved.length) {
        await tx.insert(recipeItems).values(plan.resolved.map((line) => ({
          recipeId: template.id, ingredientId: line.ingredientId, qtyBase: line.qtyBase,
          overrideUnitCostRwf: line.overrideUnitCostRwf, note: line.note, actorUserId: input.actorUserId ?? null
        })));
      }
      if (plan.outputs.length) {
        await tx.insert(recipeYields).values(plan.outputs.flatMap((output) => output.tierId === null ? [] : [{
          recipeId: template.id, tierId: output.tierId, units: output.units, actorUserId: input.actorUserId ?? null
        }]));
      }
    }

    const [batch] = await tx.insert(productionBatches).values({
      batchDate: input.batchDate ?? new Date().toISOString().slice(0, 10), recipeId, productId: plan.product.id,
      mode: plan.dbMode, ingredientCostRwf: plan.cost.ingredientCost.toDecimalPlaces(2).toString(),
      overheadCostRwf: plan.overheadCostRwf, totalProductionCostRwf: plan.cost.totalCost.toDecimalPlaces(2).toString(),
      costComplete: plan.cost.complete, saleTierId: plan.snapshot.saleTierId,
      salePriceRwf: plan.snapshot.salePriceRwf, saleUnits: plan.snapshot.saleUnits, profitRwf: plan.snapshot.profitRwf,
      actorUserId: input.actorUserId ?? null
    }).returning();

    if (plan.outputs.length) {
      await tx.insert(productionBatchOutputs).values(plan.outputs.map((output) => ({
        ...output, batchId: batch.id, actorUserId: input.actorUserId ?? null
      })));
    }

    for (const item of plan.resolved) {
      const qty = new Decimal(item.qtyBase);
      const ingredient = plan.byId.get(item.ingredientId);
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
    return { batchId: batch.id, warnings: plan.warnings };
  });
}

export async function updateBatchDate(db: Db, batchId: number, batchDate: string, actorUserId: number | null = null) {
  const [updated] = await db.update(productionBatches).set({ batchDate, actorUserId }).where(eq(productionBatches.id, batchId)).returning();
  if (!updated) throw Object.assign(new Error("Production batch not found"), { code: "NOT_FOUND", status: 404 });
  return updated;
}

export async function deleteBatch(db: Db, batchId: number) {
  const [transfers, requests, movements] = await Promise.all([
    db.select().from(shopTransfers).where(eq(shopTransfers.batchId, batchId)),
    db.select().from(productionRequests).where(eq(productionRequests.fulfilledByBatchId, batchId)),
    db.select().from(stockMovements).where(and(eq(stockMovements.referenceType, "production_batch"), eq(stockMovements.referenceId, batchId)))
  ]);
  if (transfers.length || requests.length || movements.length) {
    throw Object.assign(new Error("Batch has transfers, requests or stock history and cannot be deleted"), { code: "CONFLICT", status: 409 });
  }
  const [deleted] = await db.delete(productionBatches).where(eq(productionBatches.id, batchId)).returning();
  if (!deleted) throw Object.assign(new Error("Production batch not found"), { code: "NOT_FOUND", status: 404 });
  return deleted;
}
