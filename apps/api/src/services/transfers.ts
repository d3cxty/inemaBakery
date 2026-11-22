import { remainingUnits } from "@inema/domain";
import { and, eq, inArray } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { auditLog, productTiers, products, productionBatches, productionBatchOutputs, shopStock, shopTransfers } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
type TransferRow = typeof shopTransfers.$inferSelect;
export type CreateShopTransferInput = {
  batchId: number;
  productionRequestId?: number | null;
  tierId: number;
  unitsSent: number;
  actorUserId: number;
};

export function attachTransferInfo<T extends Pick<TransferRow, "id" | "tierId">>(
  rows: T[],
  lookup: { tiers: Array<{ id: number; label: string; productId: number }>; products: Array<{ id: number; name: string }> }
) {
  const tierById = new Map(lookup.tiers.map((tier) => [tier.id, tier]));
  const productNames = new Map(lookup.products.map((product) => [product.id, product.name]));
  return rows.map((row) => {
    const tier = tierById.get(row.tierId);
    return {
      ...row,
      tierLabel: tier?.label ?? null,
      productName: tier ? productNames.get(tier.productId) ?? null : null
    };
  });
}

async function enrichTransfers(db: Db, rows: TransferRow[]) {
  const tierIds = [...new Set(rows.map((row) => row.tierId))];
  const tierRows = tierIds.length
    ? await db.select({ id: productTiers.id, label: productTiers.label, productId: productTiers.productId }).from(productTiers).where(inArray(productTiers.id, tierIds))
    : [] as Array<{ id: number; label: string; productId: number }>;
  const productIds = [...new Set(tierRows.map((tier) => tier.productId))];
  const productRows = productIds.length
    ? await db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, productIds))
    : [] as Array<{ id: number; name: string }>;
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
    const [output] = await tx.select({ units: productionBatchOutputs.units }).from(productionBatchOutputs)
      .where(and(eq(productionBatchOutputs.batchId, input.batchId), eq(productionBatchOutputs.tierId, input.tierId)))
      .for("update").limit(1);
    if (!output) throw Object.assign(new Error("This batch has no output for that tier"), { code: "NOT_FOUND", status: 404 });

    const sentRows = await tx.select({ unitsSent: shopTransfers.unitsSent }).from(shopTransfers)
      .where(and(eq(shopTransfers.batchId, input.batchId), eq(shopTransfers.tierId, input.tierId)));
    const remaining = remainingUnits(output.units, sentRows);
    if (input.unitsSent > remaining) throw Object.assign(new Error(`Only ${remaining} units remain for this batch output`), { code: "CONFLICT", status: 409 });

    if (input.productionRequestId) {
      const [existing] = await tx.select({ id: shopTransfers.id }).from(shopTransfers).where(eq(shopTransfers.productionRequestId, input.productionRequestId));
      if (existing) throw Object.assign(new Error("One production request can only have one shop transfer"), { code: "CONFLICT", status: 409 });
    }

    const [created] = await tx.insert(shopTransfers).values({
      batchId: input.batchId,
      productionRequestId: input.productionRequestId ?? null,
      tierId: input.tierId,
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
      details: { from: null, to: "pending", batchId: input.batchId, unitsSent: input.unitsSent }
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

    const [batch] = await tx.select({ productId: productionBatches.productId }).from(productionBatches).where(eq(productionBatches.id, transfer.batchId));
    if (!batch) throw Object.assign(new Error("Production batch not found"), { code: "NOT_FOUND", status: 404 });

    const [current] = await tx.select().from(shopStock).where(and(eq(shopStock.productId, batch.productId), eq(shopStock.tierId, transfer.tierId)));
    if (current) {
      await tx.update(shopStock).set({
        unitsAvailable: current.unitsAvailable + transfer.unitsSent,
        actorUserId,
        updatedAt: new Date()
      }).where(eq(shopStock.id, current.id));
    } else {
      await tx.insert(shopStock).values({
        productId: batch.productId,
        tierId: transfer.tierId,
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
      details: { from: "pending", to: "confirmed", batchId: transfer.batchId, unitsSent: transfer.unitsSent }
    });
    return confirmed;
  });
}
