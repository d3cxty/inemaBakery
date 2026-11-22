import { eq } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { auditLog, productionRequests } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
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

export async function listProductionRequests(db: Db) {
  return db.select().from(productionRequests);
}

export async function getProductionRequest(db: Db, requestId: number) {
  const [row] = await db.select().from(productionRequests).where(eq(productionRequests.id, requestId));
  if (!row) throw Object.assign(new Error("Production request not found"), { code: "NOT_FOUND", status: 404 });
  return row;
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
