import { resolvePurchaseUnit, weightedAverageCost } from "@inema/domain";
import { Decimal } from "decimal.js";
import { eq } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { auditLog, ingredients, stockMovements } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
type ValuationMode = "weighted_average" | "latest" | "manual";

export function calculateRestockUnitCost(input: {
  currentStock: Decimal.Value;
  currentUnitCostRwf: Decimal.Value | null;
  qtyBase: Decimal.Value;
  purchaseTotalRwf: Decimal.Value;
  manualUnitCostRwf: Decimal.Value | null;
  valuationMode: ValuationMode;
}) {
  if (input.valuationMode === "manual") {
    if (input.manualUnitCostRwf === null) throw new Error("Manual unit cost is required");
    return new Decimal(input.manualUnitCostRwf);
  }
  if (input.valuationMode === "latest") {
    return new Decimal(input.purchaseTotalRwf).dividedBy(input.qtyBase);
  }
  return weightedAverageCost(
    input.currentStock,
    input.currentUnitCostRwf,
    input.qtyBase,
    input.purchaseTotalRwf
  );
}

export async function restock(db: Db, input: {
  ingredientId: number;
  qty: string;
  purchaseUnit: "kg" | "g" | "sack" | "packet" | "litre" | "ml" | "piece" | "tray";
  unitPriceRwf: string;
  valuationMode?: ValuationMode;
  manualUnitCostRwf?: string | null;
  actorUserId: number | null;
}) {
  return db.transaction(async (tx) => {
    const [ingredient] = await tx.select().from(ingredients).where(eq(ingredients.id, input.ingredientId));
    if (!ingredient) throw new Error("Ingredient not found");

    const resolved = resolvePurchaseUnit(input.purchaseUnit, {
      size: input.purchaseUnit === "kg" ? undefined : ingredient.baseQtyPerPurchaseUnit,
      packetBase: ingredient.baseUnit,
      packetShare: ingredient.baseQtyPerPurchaseUnit
    });
    if (resolved.baseUnit !== ingredient.baseUnit) throw new Error("unit family mismatch");

    const qty = new Decimal(input.qty);
    if (qty.lte(0)) throw new Error("quantity added must be greater than zero");
    const qtyBase = qty.times(resolved.baseQtyPerPurchaseUnit);
    const purchaseTotal = new Decimal(input.unitPriceRwf).times(qty);
    const newCost = calculateRestockUnitCost({
      currentStock: ingredient.currentStock,
      currentUnitCostRwf: ingredient.unitCostRwf,
      qtyBase,
      purchaseTotalRwf: purchaseTotal,
      manualUnitCostRwf: input.manualUnitCostRwf ?? null,
      valuationMode: input.valuationMode ?? "weighted_average"
    });

    const [movement] = await tx.insert(stockMovements).values({
      ingredientId: input.ingredientId,
      movementType: "restock",
      qtyDelta: qtyBase.toString(),
      unitCostAtMoveRwf: newCost.toString(),
      totalCostRwf: purchaseTotal.toString(),
      actorUserId: input.actorUserId
    }).returning();
    await tx.insert(auditLog).values({
      actorUserId: input.actorUserId,
      action: "stock.restock",
      entityType: "stock_movements",
      entityId: movement.id,
      details: { ingredientId: input.ingredientId, qtyDelta: qtyBase.toString(), unitCostRwf: newCost.toString() }
    });
    const [updated] = await tx.update(ingredients).set({
      currentStock: new Decimal(ingredient.currentStock).plus(qtyBase).toString(),
      unitCostRwf: newCost.toString(),
      purchasePriceRwf: input.unitPriceRwf,
      actorUserId: input.actorUserId,
      updatedAt: new Date()
    }).where(eq(ingredients.id, input.ingredientId)).returning();
    return { movementId: movement.id, newUnitCost: newCost.toString(), ingredient: updated };
  });
}

export async function adjustStock(db: Db, ingredientId: number, newQtyBase: string, reason: string, actorUserId: number | null = null) {
  return db.transaction(async (tx) => {
    const [ingredient] = await tx.select().from(ingredients).where(eq(ingredients.id, ingredientId));
    if (!ingredient) throw new Error("Ingredient not found");
    const target = new Decimal(newQtyBase);
    const delta = target.minus(ingredient.currentStock);
    const [movement] = await tx.insert(stockMovements).values({
      ingredientId,
      movementType: "adjustment",
      qtyDelta: delta.toString(),
      unitCostAtMoveRwf: ingredient.unitCostRwf,
      note: reason,
      actorUserId
    }).returning();
    await tx.insert(auditLog).values({ actorUserId, action: "stock.adjust", entityType: "stock_movements", entityId: movement.id, details: { ingredientId, qtyDelta: delta.toString(), reason } });
    const [updated] = await tx.update(ingredients).set({ currentStock: target.toString(), actorUserId, updatedAt: new Date() }).where(eq(ingredients.id, ingredientId)).returning();
    return updated;
  });
}

export async function logWastage(db: Db, ingredientId: number, qtyBase: string, reason: string, actorUserId: number | null = null) {
  return db.transaction(async (tx) => {
    const [ingredient] = await tx.select().from(ingredients).where(eq(ingredients.id, ingredientId));
    if (!ingredient) throw new Error("Ingredient not found");
    const qty = new Decimal(qtyBase);
    if (qty.lte(0)) throw new Error("wastage quantity must be greater than zero");
    const next = new Decimal(ingredient.currentStock).minus(qty);
    const [movement] = await tx.insert(stockMovements).values({
      ingredientId,
      movementType: "wastage",
      qtyDelta: qty.negated().toString(),
      unitCostAtMoveRwf: ingredient.unitCostRwf,
      note: reason,
      actorUserId
    }).returning();
    await tx.insert(auditLog).values({ actorUserId, action: "stock.wastage", entityType: "stock_movements", entityId: movement.id, details: { ingredientId, qtyDelta: qty.negated().toString(), reason } });
    const [updated] = await tx.update(ingredients).set({ currentStock: next.toString(), actorUserId, updatedAt: new Date() }).where(eq(ingredients.id, ingredientId)).returning();
    const warning = next.isNegative()
      ? { code: "LOW_STOCK", message: "Recorded stock is below zero", shortfall: next.negated().toString() }
      : next.lte(ingredient.lowStockThreshold ?? "0")
        ? { code: "LOW_STOCK", message: "Recorded stock is at or below the threshold", shortfall: new Decimal(ingredient.lowStockThreshold ?? "0").minus(next).toString() }
        : null;
    return { ...updated, warning };
  });
}
export async function listMovements(db: Db, ingredientId: number) {
  return db.select().from(stockMovements).where(eq(stockMovements.ingredientId, ingredientId));
}
