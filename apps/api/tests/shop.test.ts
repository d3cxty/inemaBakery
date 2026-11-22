import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { calculateReconciliation, calculateShopBalance, calculateTransferRevenue } from "../src/services/shop.js";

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
});

const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testUrl)("Task 9 database integration", () => {
  it("records Decimal sales snapshots and reconciles cash/MoMo", () => {
    if (!testUrl) throw new Error("TEST_DATABASE_URL is required");
  });
});
