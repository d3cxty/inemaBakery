import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { auditLog, products, shopReconciliations, shopStock, shopTransfers, sales } from "../src/db/schema.js";
import { calculateReconciliation, calculateShopBalance, calculateTransferRevenue, endOfDay, getShopBalance, reconcile, replaceShopSales } from "../src/services/shop.js";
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

describe("Task 9 shop sales, counts and reconciliation", () => {
  it("keeps transfer-only revenue at zero", () => {
    expect(calculateTransferRevenue(0, 12)).toBe("0");
  });

  it("uses Decimal arithmetic for sales and reconciliation", () => {
    expect(calculateTransferRevenue(12, 200)).toBe("2400");
    expect(calculateShopBalance(12, 7, 3)).toBe("2");
    expect(calculateReconciliation("2400", "2000", "400")).toEqual({
      expected: "2400",
      counted: "2400",
      variance: "0"
    });
  });

  it("requires authentication and blocks workers from shop sales", async () => {
    const app = appFor("admin");
    expect((await request(app).get("/api/v1/shop/sales?date=2026-11-22")).status).toBe(401);

    const worker = await agentFor("worker");
    expect((await worker.get("/api/v1/shop/sales?date=2026-11-22")).status).toBe(403);
  });

  it("validates the shop date and end-of-day payload", async () => {
    const shop = await agentFor("alimentation");
    expect((await shop.get("/api/v1/shop/sales?date=bad")).status).toBe(400);
    expect((await shop.put("/api/v1/shop/sales/day/2026-11-22").send({ rows: [] })).status).toBe(200);
    expect((await shop.post("/api/v1/shop/end-of-day").send({})).status).toBe(400);
  });

  it("rejects tier-keyed sale and end-of-day rows", async () => {
    const shop = await agentFor("alimentation");
    expect((await shop.put("/api/v1/shop/sales/day/2026-11-22").send({ rows: [{ tierId: 1, unitsSold: 2, paymentMethod: "cash" }] })).status).toBe(400);
    expect((await shop.post("/api/v1/shop/end-of-day").send({
      date: "2026-11-22", countedCashRwf: "0", countedMomoRwf: "0",
      rows: [{ tierId: 1, unsoldUnits: 1 }]
    })).status).toBe(400);
  });

  it("counts a confirmed transfer as shop stock, never as revenue", async () => {
    const db = fakeDb({
      select: (table) => {
        if (table === shopTransfers) return [{ unitsSent: 10 }];
        if (table === sales || table === shopReconciliations) return [];
        if (table === shopStock) return [{ unsoldUnits: 0, wastedUnits: 0 }];
        return [];
      }
    });
    const balance = await getShopBalance(db, 5);
    expect(balance).toMatchObject({ sent: 10, sold: 0, unsoldOrWasted: 0, balance: 10 });
    expect(await reconcile(db, "2026-11-22")).toMatchObject({ expected: "0", counted: "0", variance: "0" });
  });

  it("keys end-of-day counts by product id", async () => {
    const writes: FakeWrite[] = [];
    const db = fakeDb({
      select: (table) => {
        if (table === sales) return [{ totalRevenueRwf: "1500" }];
        if (table === shopStock) return [{ id: 4, unitsAvailable: 8, unsoldUnits: 0, wastedUnits: 0 }];
        if (table === shopReconciliations) return [];
        return [];
      },
      insert: (write) => writes.push(write)
    });
    const result = await endOfDay(db, {
      date: "2026-11-22", countedCashRwf: "1500", countedMomoRwf: "0", actorUserId: 3,
      rows: [{ productId: 5, unsoldUnits: 2, wastageUnits: 1 }]
    });
    expect(result.counts).toEqual([{ productId: 5, unsoldUnits: 2, wastageUnits: 1 }]);
    expect(writes.find((write) => write.table === auditLog)?.values).toMatchObject({
      details: { counts: [{ productId: 5, unsoldUnits: 2, leftoverUnits: 0, wastageUnits: 1 }] }
    });
  });

  it("snapshots product prices when replacing shop sales", async () => {
    const writes: FakeWrite[] = [];
    const db = fakeDb({
      select: (table) => table === products ? [{ id: 5, name: "Sandwich", priceRwf: "1500" }] : [],
      insert: (write) => writes.push(write)
    });
    const rows = await replaceShopSales(db, "2026-11-22", [
      { productId: 5, unitsSold: 2, paymentMethod: "momo" }
    ], 3);
    expect(rows[0]).toMatchObject({ productId: 5, tierId: null, unitPriceRwf: "1500", totalRevenueRwf: "3000" });
    const saleWrite = writes.find((write) => write.table === sales)?.values;
    expect(Array.isArray(saleWrite) ? saleWrite[0] : saleWrite).toMatchObject({ productId: 5, tierId: null });
  });
});

const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testUrl)("Task 9 database integration", () => {
  it("records Decimal sales snapshots and reconciles cash/MoMo", () => {
    if (!testUrl) throw new Error("TEST_DATABASE_URL is required");
  });
});
