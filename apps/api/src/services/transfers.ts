import { remainingUnits } from "@inema/domain";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { auditLog, productTiers, products, productionBatchOutputs, shopStock, shopTransfers } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
type TransferRow = typeof shopTransfers.$inferSelect;
export type CreateShopTransferInput = {
  batchId: number;
  productionRequestId?: number | null;
  productId: number;
  unitsSent: number;
  actorUserId: number;
};

export function attachTransferInfo<T extends Pick<TransferRow, "id" | "productId" | "tierId">>(
  rows: T[],
  lookup: { tiers?: Array<{ id: number; label: string; productId: number }>; products: Array<{ id: number; name: string }> }
) {
  const tierById = new Map((lookup.tiers ?? []).map((tier) => [tier.id, tier]));
  const productNames = new Map(lookup.products.map((product) => [product.id, product.name]));
  return rows.map((row) => {
    const { tierId, ...rest } = row;
    void tierId;
    const legacyTier = tierId === null ? undefined : tierById.get(tierId);
    const productId = row.productId ?? legacyTier?.productId ?? null;
    return {
      ...rest,
      productId,
      productName: productId === null ? null : productNames.get(productId) ?? null
    };
  });
}

async function legacyTierIds(db: Db, productId: number) {
  const rows = await db.select({ id: productTiers.id }).from(productTiers).where(eq(productTiers.productId, productId));
  return rows.map((row) => row.id);
}

async function enrichTransfers(db: Db, rows: TransferRow[]) {
  const productIds = [...new Set(rows.map((row) => row.productId).filter((id): id is number => id !== null))];
  const legacyTierIds = [...new Set(rows.map((row) => row.tierId).filter((id): id is number => id !== null))];
  const [tierRows, productRows] = await Promise.all([
    legacyTierIds.length
      ? db.select({ id: productTiers.id, label: productTiers.label, productId: productTiers.productId }).from(productTiers).where(inArray(productTiers.id, legacyTierIds))
      : Promise.resolve([] as Array<{ id: number; label: string; productId: number }>),
    productIds.length
      ? db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, productIds))
      : Promise.resolve([] as Array<{ id: number; name: string }>)
  ]);
  const missingProductIds = tierRows.map((tier) => tier.productId).filter((id) => !productIds.includes(id));
  if (missingProductIds.length) {
    const extra = await db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, missingProductIds));
    productRows.push(...extra);
  }
  return attachTransferInfo(rows, { tiers: tierRows, products: productRows });
}

export async function listShopTransfers(db: Db) {
  return enrichTransfers(db, await db.select().from(shopTransfers));
}

export async function getShopTransfer(db: Db, transferId: number) {
  const [row] = await db.select().from(shopTransfers).where(eq(shopTransfers.id, transferId));
  if (!row) throw Object.assign(new Error("Shop transfer not found"), { code: "NOT_FOUND", status: 404 });
  const [enriched] = await enrichTransfers(db, [row]);
  return enriched;
}

export async function createShopTransfer(db: Db, input: CreateShopTransferInput) {
  return db.transaction(async (tx) => {
    const tierIds = await legacyTierIds(tx as unknown as Db, input.productId);
    const outputMatch = tierIds.length
      ? or(eq(productionBatchOutputs.productId, input.productId), inArray(productionBatchOutputs.tierId, tierIds))
      : eq(productionBatchOutputs.productId, input.productId);
    const [output] = await tx.select({ units: productionBatchOutputs.units }).from(productionBatchOutputs)
      .where(and(eq(productionBatchOutputs.batchId, input.batchId), outputMatch))
      .for("update").limit(1);
    if (!output) throw Object.assign(new Error("This batch has no output for that product"), { code: "NOT_FOUND", status: 404 });

    const transferMatch = tierIds.length
      ? or(eq(shopTransfers.productId, input.productId), inArray(shopTransfers.tierId, tierIds))
      : eq(shopTransfers.productId, input.productId);
    const sentRows = await tx.select({ unitsSent: shopTransfers.unitsSent }).from(shopTransfers)
      .where(and(eq(shopTransfers.batchId, input.batchId), transferMatch));
    const remaining = remainingUnits(output.units, sentRows);
    if (input.unitsSent > remaining) throw Object.assign(new Error(`Only ${remaining} units remain for this batch output`), { code: "CONFLICT", status: 409 });

    if (input.productionRequestId) {
      const [existing] = await tx.select({ id: shopTransfers.id }).from(shopTransfers).where(eq(shopTransfers.productionRequestId, input.productionRequestId));
      if (existing) throw Object.assign(new Error("One production request can only have one shop transfer"), { code: "CONFLICT", status: 409 });
    }

    const [created] = await tx.insert(shopTransfers).values({
      batchId: input.batchId,
      productionRequestId: input.productionRequestId ?? null,
      productId: input.productId,
      tierId: null,
      unitsSent: input.unitsSent,
      status: "pending",
      sentByUserId: input.actorUserId,
      actorUserId: input.actorUserId
    }).returning();

    await tx.insert(auditLog).values({
      actorUserId: input.actorUserId,
      action: "shop_transfer.status_changed",
      entityType: "shop_transfer",
      entityId: created.id,
      details: { from: null, to: "pending", batchId: input.batchId, productId: input.productId, unitsSent: input.unitsSent }
    });
    return created;
  });
}

export async function confirmShopTransfer(db: Db, transferId: number, actorUserId: number) {
  if (!db) throw Object.assign(new Error("Shop transfer not found"), { code: "NOT_FOUND", status: 404 });
  return db.transaction(async (tx) => {
    const [transfer] = await tx.select().from(shopTransfers).where(eq(shopTransfers.id, transferId));
    if (!transfer) throw Object.assign(new Error("Shop transfer not found"), { code: "NOT_FOUND", status: 404 });
    if (transfer.status === "confirmed") throw Object.assign(new Error("Shop transfer is already confirmed"), { code: "CONFLICT", status: 409 });

    const [confirmed] = await tx.update(shopTransfers).set({
      status: "confirmed",
      confirmedByUserId: actorUserId,
      confirmedAt: new Date(),
      actorUserId
    }).where(and(eq(shopTransfers.id, transferId), eq(shopTransfers.status, "pending"))).returning();
    if (!confirmed) throw Object.assign(new Error("Shop transfer could not be confirmed"), { code: "CONFLICT", status: 409 });

    let productId = transfer.productId;
    if (productId === null && transfer.tierId !== null) {
      const [tier] = await tx.select({ productId: productTiers.productId }).from(productTiers).where(eq(productTiers.id, transfer.tierId));
      productId = tier?.productId ?? null;
    }
    if (productId === null) throw Object.assign(new Error("Shop transfer has no product"), { code: "CONFLICT", status: 409 });

    const stockConditions = [and(eq(shopStock.productId, productId), isNull(shopStock.tierId))];
    if (transfer.tierId !== null) stockConditions.push(eq(shopStock.tierId, transfer.tierId));
    const [current] = await tx.select().from(shopStock).where(or(...stockConditions));
    if (current) {
      await tx.update(shopStock).set({
        productId,
        unitsAvailable: current.unitsAvailable + transfer.unitsSent,
        actorUserId,
        updatedAt: new Date()
      }).where(eq(shopStock.id, current.id));
    } else {
      await tx.insert(shopStock).values({
        productId,
        tierId: null,
        unitsAvailable: transfer.unitsSent,
        unitsSold: 0,
        unsoldUnits: 0,
        wastedUnits: 0,
        actorUserId
      });
    }

    await tx.insert(auditLog).values({
      actorUserId,
      action: "shop_transfer.status_changed",
      entityType: "shop_transfer",
      entityId: transferId,
      details: { from: "pending", to: "confirmed", batchId: transfer.batchId, productId, unitsSent: transfer.unitsSent }
    });
    return confirmed;
  });
}
