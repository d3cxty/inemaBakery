import crypto from "node:crypto";
import request from "supertest";
import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createDb } from "../src/db/client.js";
import { auditLog, productionBatchOutputs, productionRequests, products, productTiers, shopStock, shopTransfers, users } from "../src/db/schema.js";
import { createProductionRequest, patchProductionRequest } from "../src/services/requests.js";
import { attachTransferInfo, confirmShopTransfer, createShopTransfer } from "../src/services/transfers.js";
import { fakeDb, type FakeWrite } from "./helpers/fake-db.js";

function appFor(role: "admin" | "worker" | "alimentation") {
  const user = { id: 1, phone: "0788123456", role, active: true };
  return createApp("http://localhost:3000", {
    sessionSecret: "test-session-secret-that-is-at-least-32-chars",
    production: false,
    login: async () => ({ token: JSON.stringify(user), user })
  });
}

async function agentFor(role: "admin" | "worker" | "alimentation") {
  const agent = request.agent(appFor(role));
  await agent.post("/api/v1/auth/login").send({ phone: "0788123456", pin: "2468" });
  return agent;
}

describe("product-keyed request and transfer reads", () => {
  it("normalizes a transfer to a product name without exposing a tier label", () => {
    const [enriched] = attachTransferInfo(
      [{ id: 1, batchId: 3, productId: 5, tierId: 11, productionRequestId: 9, unitsSent: 4, status: "pending", confirmedAt: null }],
      { tiers: [{ id: 11, label: "Large", productId: 5 }], products: [{ id: 5, name: "Sandwich" }] }
    );
    expect(enriched).toMatchObject({ productId: 5, productName: "Sandwich", batchId: 3, productionRequestId: 9 });
    expect(enriched).not.toHaveProperty("tierLabel");
  });

  it("normalizes a legacy transfer with only a tier id to its product", () => {
    const [enriched] = attachTransferInfo(
      [{ id: 2, batchId: 3, productId: null, tierId: 11, productionRequestId: null, unitsSent: 2, status: "pending", confirmedAt: null }],
      { tiers: [{ id: 11, label: "Large", productId: 5 }], products: [{ id: 5, name: "Sandwich" }] }
    );
    expect(enriched).toMatchObject({ productId: 5, productName: "Sandwich" });
  });
});

describe("product-keyed request and transfer writes", () => {
  it("stores a production request by product id with no tier write", async () => {
    const writes: FakeWrite[] = [];
    const db = fakeDb({ insert: (write) => writes.push(write) });
    const created = await createProductionRequest(db, { productId: 5, quantity: 12, notes: "More bread", actorUserId: 3 });
    expect(created).toMatchObject({ productId: 5, tierId: null, quantity: 12, status: "pending" });
    expect(writes.find((write) => write.table === productionRequests)?.values).toMatchObject({ productId: 5, tierId: null });
  });

  it("reserves a transfer against the batch output for that product", async () => {
    const writes: FakeWrite[] = [];
    const db = fakeDb({
      select: (table) => table === productionBatchOutputs ? [{ units: 10 }] : [],

      insert: (write) => writes.push(write)
    });
    const transfer = await createShopTransfer(db, { batchId: 7, productId: 5, unitsSent: 4, actorUserId: 3 });
    expect(transfer).toMatchObject({ productId: 5, tierId: null, unitsSent: 4, status: "pending" });
    expect(writes.find((write) => write.table === shopTransfers)?.values).toMatchObject({ productId: 5, tierId: null });
  });

  it("rejects tier fields on request and transfer payloads", async () => {
    const shop = await agentFor("alimentation");
    expect((await shop.post("/api/v1/production-requests").send({ productId: 5, tierId: 11, quantity: 2 })).status).toBe(400);
    const worker = await agentFor("worker");
    expect((await worker.post("/api/v1/shop-transfers").send({ batchId: 7, productId: 5, tierId: 11, unitsSent: 2 })).status).toBe(400);
  });
});

describe("Task 8 production requests and shop transfers", () => {
  it("requires authentication for every Task 8 route", async () => {
    const app = appFor("admin");
    expect((await request(app).get("/api/v1/production-requests")).status).toBe(401);
    expect((await request(app).get("/api/v1/shop-transfers")).status).toBe(401);
  });

  it("allows only shop staff to confirm receipt", async () => {
    const worker = await agentFor("worker");
    expect((await worker.post("/api/v1/shop-transfers/1/confirm").send({})).status).toBe(403);
    const shop = await agentFor("alimentation");
    expect((await shop.post("/api/v1/shop-transfers/1/confirm").send({})).status).toBe(404);
  });

  it("blocks alimentation from fulfilling requests or creating transfers", async () => {
    const shop = await agentFor("alimentation");
    expect((await shop.patch("/api/v1/production-requests/1").send({ status: "in_progress" })).status).toBe(403);
    expect((await shop.post("/api/v1/shop-transfers").send({ batchId: 1, tierId: 1, unitsSent: 10 })).status).toBe(403);
  });

  it("validates request and transfer payloads", async () => {
    const shop = await agentFor("alimentation");
    expect((await shop.post("/api/v1/production-requests").send({})).status).toBe(400);

    const worker = await agentFor("worker");
    expect((await worker.post("/api/v1/shop-transfers").send({ batchId: 0, tierId: 1, unitsSent: 0 })).status).toBe(400);
  });

  it("rejects fulfilling a request without a batch id", async () => {
    const worker = await agentFor("worker");
    const response = await worker.patch("/api/v1/production-requests/1").send({ status: "fulfilled" });
    expect(response.status).toBe(400);
    expect(response.body.error.details[0].path).toContain("batchId");
  });
});

const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testUrl)("Task 8 database integration", () => {
  it("creates and fulfils one request, creates a pending transfer, and adds stock only on confirmation", async () => {
    if (!testUrl) throw new Error("TEST_DATABASE_URL is required");
    const { db, client } = createDb(testUrl);
    const suffix = crypto.randomUUID();

    try {
      const [worker] = await db.insert(users).values({ phone: `078${crypto.randomInt(1000000, 9999999)}`, pinHash: "test", role: "worker" }).returning();
      const [shop] = await db.insert(users).values({ phone: `078${crypto.randomInt(1000000, 9999999)}`, pinHash: "test", role: "alimentation" }).returning();
      const [product] = await db.insert(products).values({ name: `Task 8 Product ${suffix}` }).returning();
      const [tier] = await db.insert(productTiers).values({ productId: product.id, label: `Tier ${suffix}`, priceRwf: "100" }).returning();

      const created = await createProductionRequest(db, { productId: product.id, quantity: 12, notes: "Test request", actorUserId: shop.id });
      expect(created.status).toBe("pending");

      const batchId = 1;
      const inProgress = await patchProductionRequest(db, created.id, { status: "in_progress", actorUserId: worker.id });
      expect(inProgress.status).toBe("in_progress");

      const batch = await db.select().from((await import("../src/db/schema.js")).productionBatches).limit(1);
      if (!batch[0]) throw new Error("Integration test requires an existing production batch");
      const fulfilled = await patchProductionRequest(db, created.id, { status: "fulfilled", batchId: batch[0].id, actorUserId: worker.id });
      expect(fulfilled.status).toBe("fulfilled");

      const transfer = await createShopTransfer(db, { batchId: batch[0].id, productionRequestId: created.id, productId: product.id, unitsSent: 12, actorUserId: worker.id });
      expect(transfer.status).toBe("pending");
      const before = await db.select().from(shopStock).where(sql`${shopStock.productId} = ${product.id} AND ${shopStock.tierId} = ${tier.id}`);
      expect(before).toHaveLength(0);

      const confirmed = await confirmShopTransfer(db, transfer.id, shop.id);
      expect(confirmed.status).toBe("confirmed");
      const [stock] = await db.select().from(shopStock).where(sql`${shopStock.productId} = ${product.id} AND ${shopStock.tierId} = ${tier.id}`);
      expect(stock.unitsAvailable).toBe(12);

      const audit = await db.select().from(auditLog).where(eq(auditLog.entityId, created.id));
      expect(audit.length).toBeGreaterThan(0);
    } finally {
      await db.delete(shopTransfers).where(sql`${shopTransfers.tierId} IN (SELECT id FROM product_tiers WHERE label LIKE ${`Tier %`})`);
      await db.delete(shopStock).where(sql`${shopStock.tierId} IN (SELECT id FROM product_tiers WHERE label LIKE ${`Tier %`})`);
      await db.delete(productionRequests).where(sql`${productionRequests.requestedByUserId} IN (SELECT id FROM users WHERE phone LIKE ${"078%"})`);
      await db.delete(auditLog).where(sql`${auditLog.entityType} IN ('production_request','shop_transfer')`);
      await db.delete(productTiers).where(sql`${productTiers.label} LIKE ${`Tier %`}`);
      await db.delete(products).where(sql`${products.name} LIKE ${`Task 8 Product %`}`);
      await db.delete(users).where(sql`${users.phone} LIKE ${"078%"}`);
      await client.end();
    }
  });
});
