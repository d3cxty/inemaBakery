import { batchCost, batchSaleSummary, deriveDeliveryStatus, type DeliveryStatus } from "@inema/domain";
import { and, eq, inArray, sql } from "drizzle-orm";
import { Decimal } from "decimal.js";
import type { createDb } from "../db/client.js";
import {
  batchTemplateItems, batchTemplateOutputs, batchTemplates,
  ingredients, productTiers, products, productionBatchItems, productionBatchOutputs, productionBatches,
  productionRequests, recipeItems, recipeYields, recipes, shopTransfers, stockMovements
} from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
type TransactionDb = Parameters<Parameters<Db["transaction"]>[0]>[0];
type BatchDb = Db | TransactionDb;
export type BatchMode = "default" | "inline_override" | "custom" | "reverse_calculator";
export type Shortfall = { ingredientId: number; name: string; need: string; have: string };
export type BatchLineInput = { ingredientId: number; qtyBase: string; overrideUnitCostRwf?: string | null; note?: string | null };
export type BatchOutputInput = { productId?: number | null; tierId?: number | null; units: number; priceRwf?: string | null };
export type BatchPayload = {
  templateId?: number;
  sourceBatchId?: number;
  recipeId?: number;
  productId?: number;
  batchDate?: string;
  scale?: string;
  targetUnits?: number;
  baseRecipeUnits?: number;
  overheadCostRwf?: string;
  lines?: BatchLineInput[];
  outputs?: BatchOutputInput[];
  actorUserId?: number | null;
};
export type SaleSnapshot = {
  expectedSaleRwf: string | null;
  profitRwf: string | null;
  saleUnits: number;
  outputs: Array<{ productId: number; units: number; priceRwf: string | null }>;
};
export class InsufficientStockError extends Error {
  code = "INSUFFICIENT_STOCK";
  constructor(public shortfalls: Shortfall[]) { super("Insufficient stock"); }
}

export type TransferInfo = { id: number; productId: number | null; tierId: number | null; unitsSent: number; status: "pending" | "confirmed"; confirmedAt: string | Date | null };

function validation(message: string, status = 400) {
  return Object.assign(new Error(message), { code: "VALIDATION_ERROR", status });
}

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
      transfers: rows.map((row) => ({ id: row.id, productId: row.productId, unitsSent: row.unitsSent, confirmedAt: row.confirmedAt }))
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
    if (!payload.targetUnits || payload.targetUnits <= 0 || baseUnits.lte(0)) throw validation("Reverse calculator requires targetUnits and positive baseRecipeUnits");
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

async function tierProductId(db: BatchDb, tierId: number | null | undefined) {
  if (!tierId) return null;
  const [tier] = await db.select().from(productTiers).where(eq(productTiers.id, tierId));
  return tier?.productId ?? null;
}

async function buildBatchPlan(db: BatchDb, mode: BatchMode, input: BatchPayload, lock = false) {
  const path = input.templateId ? "template" : input.sourceBatchId ? "source" : input.recipeId ? "recipe" : "scratch";
  let productId: number;
  let recipeId: number | null = null;
  let overheadCostRwf = "0";
  let baseLines: BatchLineInput[] = [];
  let baseOutputs: BatchOutputInput[] = [];
  let baseRecipeUnits = 0;

  if (path === "template") {
    const [template] = await db.select().from(batchTemplates).where(eq(batchTemplates.id, input.templateId!));
    if (!template) throw validation("Template not found", 404);
    const [items, outputs] = await Promise.all([
      db.select().from(batchTemplateItems).where(eq(batchTemplateItems.templateId, template.id)),
      db.select().from(batchTemplateOutputs).where(eq(batchTemplateOutputs.templateId, template.id))
    ]);
    const lines = items.filter((item) => item.templateId === template.id);
    const rows = outputs.filter((output) => output.templateId === template.id);
    if (!rows.length) throw validation("Template has no outputs", 409);
    productId = input.productId ?? rows[0].productId;
    overheadCostRwf = template.overheadCostRwf;
    baseLines = lines.map((item) => ({ ingredientId: item.ingredientId, qtyBase: item.qtyBase, note: item.note }));
    baseOutputs = rows.map((output) => ({ productId: output.productId, units: output.units }));
    baseRecipeUnits = rows.reduce((sum, output) => sum + output.units, 0);
  } else if (path === "source") {
    const [source] = await db.select().from(productionBatches).where(eq(productionBatches.id, input.sourceBatchId!));
    if (!source) throw validation("Previous batch not found", 404);
    const [items, outputs] = await Promise.all([
      db.select().from(productionBatchItems).where(eq(productionBatchItems.batchId, source.id)),
      db.select().from(productionBatchOutputs).where(eq(productionBatchOutputs.batchId, source.id))
    ]);
    productId = source.productId;
    recipeId = source.recipeId ?? null;
    overheadCostRwf = source.overheadCostRwf;
    baseLines = items.filter((item) => item.batchId === source.id)
      .map((item) => ({ ingredientId: item.ingredientId, qtyBase: item.qtyBase, overrideUnitCostRwf: item.overrideUnitCostRwfSnapshot, note: item.note }));
    // Legacy outputs are converted through the tier -> product mapping frozen by migration 0005.
    baseOutputs = outputs.filter((output) => output.batchId === source.id)
      .map((output) => ({ productId: output.productId, tierId: output.tierId, units: output.units }));
    baseRecipeUnits = source.saleUnits ?? baseOutputs.reduce((sum, output) => sum + output.units, 0);
  } else if (path === "recipe") {
    const [recipe] = await db.select().from(recipes).where(eq(recipes.id, input.recipeId!));
    if (!recipe) throw validation("Recipe not found", 404);
    const [items, yields] = await Promise.all([
      db.select().from(recipeItems).where(eq(recipeItems.recipeId, recipe.id)),
      db.select().from(recipeYields).where(eq(recipeYields.recipeId, recipe.id))
    ]);
    productId = recipe.productId;
    recipeId = recipe.id;
    overheadCostRwf = recipe.overheadCostRwf;
    baseLines = items.filter((item) => item.recipeId === recipe.id);
    const scaled = deriveBatchOutputs(yields.filter((yieldRow) => yieldRow.recipeId === recipe.id),
      mode === "reverse_calculator" && recipe.baseRecipeUnits > 0
        ? new Decimal(input.targetUnits ?? 0).dividedBy(recipe.baseRecipeUnits).toString()
        : mode === "inline_override" ? "1" : input.scale ?? "1");
    baseOutputs = await Promise.all(scaled.map(async (row) => ({
      tierId: row.tierId, units: row.units, productId: await tierProductId(db, row.tierId)
    })));
    baseRecipeUnits = recipe.baseRecipeUnits;
  } else {
    if (!input.productId) throw validation("Choose a product or a template");
    productId = input.productId;
    overheadCostRwf = input.overheadCostRwf ?? "0";
    baseRecipeUnits = 0;
  }

  const [product] = await db.select().from(products).where(eq(products.id, productId));
  if (!product) throw validation("Product not found");

  const resolved = path === "source"
    ? mergeBatchLines(baseLines, input.lines ?? [])
    : path === "scratch"
      ? (input.lines ?? []).map(normalizeLine)
      : resolveBatchLines(mode, baseLines, mode === "reverse_calculator" ? { ...input, baseRecipeUnits } : input);

  const rawOutputs = input.outputs?.length ? input.outputs : baseOutputs;
  const outputIds = [...new Set(rawOutputs.map((output) => output.productId).filter((id): id is number => Boolean(id)))];
  const outputProducts = outputIds.length ? await db.select().from(products).where(inArray(products.id, outputIds)) : [];
  const productById = new Map(outputProducts.map((row) => [row.id, row]));
  const outputs = await Promise.all(rawOutputs.map(async (output) => {
    const resolvedId = output.productId ?? await tierProductId(db, output.tierId);
    if (!resolvedId || !productById.has(resolvedId)) throw validation("Output product not found");
    const row = productById.get(resolvedId)!;
    const priceRwf = output.priceRwf !== undefined && output.priceRwf !== null ? output.priceRwf : row.priceRwf ?? null;
    return { productId: resolvedId, tierId: output.tierId ?? null, units: output.units, priceRwf };
  }));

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

  const totalCostRwf = cost.totalCost.toDecimalPlaces(2).toString();
  const summary = batchSaleSummary(outputs.map((output) => ({ priceRwf: output.priceRwf, units: output.units })), totalCostRwf);
  const snapshot: SaleSnapshot = {
    expectedSaleRwf: summary.expectedSaleRwf,
    profitRwf: summary.profitRwf,
    saleUnits: outputs.reduce((sum, output) => sum + output.units, 0),
    outputs: outputs.map((output) => ({ productId: output.productId, units: output.units, priceRwf: output.priceRwf }))
  };
  const dbMode: "default" | "override" | "custom" | "reverse" = path === "recipe" || path === "template"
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
    outputs: plan.snapshot.outputs,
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
  if (!batch) throw validation("Production batch not found", 404);
  const [items, outputs] = await Promise.all([
    db.select().from(productionBatchItems).where(eq(productionBatchItems.batchId, batchId)),
    db.select().from(productionBatchOutputs).where(eq(productionBatchOutputs.batchId, batchId))
  ]);
  const ingredientIds = [...new Set(items.map((item) => item.ingredientId))];
  const tierIds = [...new Set(outputs.map((output) => output.tierId).filter((id): id is number => id !== null))];
  const productIds = [...new Set(outputs.map((output) => output.productId).filter((id): id is number => id !== null))];
  const [ingredientRows, tierRows, productRows, transferRows] = await Promise.all([
    ingredientIds.length ? db.select().from(ingredients).where(inArray(ingredients.id, ingredientIds)) : Promise.resolve([]),
    tierIds.length ? db.select().from(productTiers).where(inArray(productTiers.id, tierIds)) : Promise.resolve([]),
    productIds.length ? db.select().from(products).where(inArray(products.id, productIds)) : Promise.resolve([]),
    db.select().from(shopTransfers).where(eq(shopTransfers.batchId, batchId))
  ]);
  const ingredientById = new Map(ingredientRows.map((row) => [row.id, row]));
  const tierById = new Map(tierRows.map((row) => [row.id, row]));
  const productById = new Map(productRows.map((row) => [row.id, row]));
  const [withDelivery] = attachDeliveryInfo([batch], transferRows);
  return {
    ...withDelivery,
    items: items.map((item) => {
      const ingredient = ingredientById.get(item.ingredientId);
      return { ...item, name: ingredient?.name ?? "Unknown ingredient", baseUnit: ingredient?.baseUnit ?? "gram" };
    }),
    outputs: outputs.map((output) => ({
      ...output,
      label: output.productId
        ? productById.get(output.productId)?.name ?? "Unknown product"
        : output.tierId !== null ? tierById.get(output.tierId)?.label ?? "Unknown tier" : "Unknown product"
    }))
  };
}

export async function logBatch(db: Db, input: BatchPayload & { mode?: BatchMode }) {
  const mode = input.mode ?? "default";
  return db.transaction(async (tx) => {
    const plan = await buildBatchPlan(tx, mode, input, true);

    const [batch] = await tx.insert(productionBatches).values({
      batchDate: input.batchDate ?? new Date().toISOString().slice(0, 10), recipeId: plan.recipeId, productId: plan.product.id,
      mode: plan.dbMode, ingredientCostRwf: plan.cost.ingredientCost.toDecimalPlaces(2).toString(),
      overheadCostRwf: plan.overheadCostRwf, totalProductionCostRwf: plan.cost.totalCost.toDecimalPlaces(2).toString(),
      costComplete: plan.cost.complete,
      saleTierId: null,
      salePriceRwf: null,
      saleUnits: plan.snapshot.saleUnits,
      expectedSaleRwf: plan.snapshot.expectedSaleRwf,
      profitRwf: plan.snapshot.profitRwf,
      actorUserId: input.actorUserId ?? null
    }).returning();

    if (plan.outputs.length) {
      await tx.insert(productionBatchOutputs).values(plan.outputs.map((output) => ({
        batchId: batch.id, productId: output.productId, tierId: output.tierId,
        priceRwfSnapshot: output.priceRwf, units: output.units, actorUserId: input.actorUserId ?? null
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
    return { batchId: batch.id, warnings: plan.warnings, expectedSaleRwf: plan.snapshot.expectedSaleRwf, profitRwf: plan.snapshot.profitRwf };
  });
}

export async function updateBatchDate(db: Db, batchId: number, batchDate: string, actorUserId: number | null = null) {
  const [updated] = await db.update(productionBatches).set({ batchDate, actorUserId }).where(eq(productionBatches.id, batchId)).returning();
  if (!updated) throw validation("Production batch not found", 404);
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
  if (!deleted) throw validation("Production batch not found", 404);
  return deleted;
}
