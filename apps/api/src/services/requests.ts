import { deriveDeliveryStatus, type DeliveryStatus } from "@inema/domain";
import { eq, inArray } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { auditLog, productTiers, products, productionRequests, shopTransfers } from "../db/schema.js";
import type { Role } from "./auth.js";

type Db = ReturnType<typeof createDb>["db"];
type RequestRow = typeof productionRequests.$inferSelect;
type TransferState = "pending" | "confirmed";
export type RequestViewer = { userId: number; role: Role };
export type ProductionRequestStatus = "pending" | "in_progress" | "fulfilled" | "cancelled";
export type CreateProductionRequestInput = {
  productId: number;
  tierId: number;
  quantity: number;
  notes?: string | null;
  actorUserId: number;
};
export type PatchProductionRequestInput = {
  status: ProductionRequestStatus;
  batchId?: number;
  actorUserId: number;
};

export function canViewProductionRequest(row: Pick<RequestRow, "requestedByUserId">, viewer: RequestViewer): boolean {
  return viewer.role !== "alimentation" || row.requestedByUserId === viewer.userId;
}

export function attachRequestInfo<T extends Pick<RequestRow, "id" | "productId" | "tierId" | "fulfilledByBatchId">>(
  rows: T[],
  lookup: {
    products: Array<{ id: number; name: string }>;
    tiers: Array<{ id: number; label: string }>;
    transfers: Array<{ batchId: number; status: TransferState }>;
  }
) {
  const productNames = new Map(lookup.products.map((product) => [product.id, product.name]));
  const tierLabels = new Map(lookup.tiers.map((tier) => [tier.id, tier.label]));
  const transfersByBatch = new Map<number, TransferState[]>();
  for (const transfer of lookup.transfers) {
    const states = transfersByBatch.get(transfer.batchId) ?? [];
    states.push(transfer.status);
    transfersByBatch.set(transfer.batchId, states);
  }
  return rows.map((row) => {
    const batchId = row.fulfilledByBatchId;
    const states = batchId === null ? [] : transfersByBatch.get(batchId) ?? [];
    const deliveryStatus: DeliveryStatus | null = batchId === null
      ? null
      : states.length ? deriveDeliveryStatus(states) : "manufactured";
    return {
      ...row,
      productName: productNames.get(row.productId) ?? null,
      tierLabel: tierLabels.get(row.tierId) ?? null,
      fulfilledBatchId: batchId,
      deliveryStatus
    };
  });
}

async function enrichRequests(db: Db, rows: RequestRow[]) {
  const productIds = [...new Set(rows.map((row) => row.productId))];
  const tierIds = [...new Set(rows.map((row) => row.tierId))];
  const batchIds = [...new Set(rows.map((row) => row.fulfilledByBatchId).filter((id): id is number => id !== null))];
  const [productRows, tierRows, transferRows] = await Promise.all([
    productIds.length
      ? db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, productIds))
      : Promise.resolve([] as Array<{ id: number; name: string }>),
    tierIds.length
      ? db.select({ id: productTiers.id, label: productTiers.label }).from(productTiers).where(inArray(productTiers.id, tierIds))
      : Promise.resolve([] as Array<{ id: number; label: string }>),
    batchIds.length
      ? db.select({ batchId: shopTransfers.batchId, status: shopTransfers.status }).from(shopTransfers).where(inArray(shopTransfers.batchId, batchIds))
      : Promise.resolve([] as Array<{ batchId: number; status: TransferState }>)
  ]);
  return attachRequestInfo(rows, { products: productRows, tiers: tierRows, transfers: transferRows });
}

export async function listProductionRequests(db: Db, actorUserId: number, role: Role) {
  const viewer: RequestViewer = { userId: actorUserId, role };
  const rows = role === "alimentation"
    ? await db.select().from(productionRequests).where(eq(productionRequests.requestedByUserId, actorUserId))
    : await db.select().from(productionRequests);
  return enrichRequests(db, rows.filter((row) => canViewProductionRequest(row, viewer)));
}

export async function getProductionRequest(db: Db, requestId: number, viewer?: RequestViewer) {
  const [row] = await db.select().from(productionRequests).where(eq(productionRequests.id, requestId));
  if (!row || (viewer && !canViewProductionRequest(row, viewer))) {
    throw Object.assign(new Error("Production request not found"), { code: "NOT_FOUND", status: 404 });
  }
  const [enriched] = await enrichRequests(db, [row]);
  return enriched;
}

export async function createProductionRequest(db: Db, input: CreateProductionRequestInput) {
  return db.transaction(async (tx) => {
    const [created] = await tx.insert(productionRequests).values({
      productId: input.productId,
      tierId: input.tierId,
      quantity: input.quantity,
      notes: input.notes ?? null,
      status: "pending",
      requestedByUserId: input.actorUserId,
      actorUserId: input.actorUserId
    }).returning();
    await tx.insert(auditLog).values({
      actorUserId: input.actorUserId,
      action: "production_request.status_changed",
      entityType: "production_request",
      entityId: created.id,
      details: { from: null, to: "pending", batchId: null }
    });
    return created;
  });
}

export async function patchProductionRequest(db: Db, requestId: number, input: PatchProductionRequestInput) {
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(productionRequests).where(eq(productionRequests.id, requestId));
    if (!current) throw Object.assign(new Error("Production request not found"), { code: "NOT_FOUND", status: 404 });

    const allowed = current.status === "pending"
      ? input.status === "in_progress" || input.status === "cancelled"
      : current.status === "in_progress"
        ? input.status === "fulfilled" || input.status === "cancelled"
        : false;
    if (!allowed) throw Object.assign(new Error(`Cannot change production request status from ${current.status} to ${input.status}`), { code: "CONFLICT", status: 409 });

    if (input.status === "fulfilled") {
      if (!input.batchId) throw Object.assign(new Error("A fulfilled production request requires a batchId"), { code: "VALIDATION_ERROR", status: 400 });
      if (current.fulfilledByBatchId !== null) throw Object.assign(new Error("Production request is already fulfilled by a batch"), { code: "CONFLICT", status: 409 });
    }

    const [updated] = await tx.update(productionRequests).set({
      status: input.status,
      fulfilledByBatchId: input.status === "fulfilled" ? input.batchId : null,
      actorUserId: input.actorUserId,
      updatedAt: new Date()
    }).where(eq(productionRequests.id, requestId)).returning();

    await tx.insert(auditLog).values({
      actorUserId: input.actorUserId,
      action: "production_request.status_changed",
      entityType: "production_request",
      entityId: requestId,
      details: { from: current.status, to: input.status, batchId: input.status === "fulfilled" ? input.batchId : null }
    });
    return updated;
  });
}
