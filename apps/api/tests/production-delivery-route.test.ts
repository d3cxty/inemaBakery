import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";

vi.mock("../src/services/production.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/services/production.js")>(),
  listProductionBatches: vi.fn(async () => [{ id: 1, deliveryStatus: "pending_delivery", transfers: [{ id: 2, tierId: 3, unitsSent: 4, confirmedAt: null }] }]),
  getProductionBatch: vi.fn(async () => ({ id: 1, deliveryStatus: "delivered", transfers: [] }))
}));

type Role = "admin" | "worker" | "alimentation";
function appFor(role: Role) {
  const user = { id: 1, phone: "0788123456", role, active: true };
  return createApp("http://localhost:3000", {
    sessionSecret: "test-session-secret-that-is-at-least-32-chars",
    production: false,
    login: async () => ({ token: JSON.stringify(user), user })
  });
}

async function agentFor(role: Role) {
  const agent = request.agent(appFor(role));
  await agent.post("/api/v1/auth/login").send({ phone: "0788123456", pin: "2468" });
  return agent;
}

describe("production delivery routes", () => {
  it("returns delivery status in the batch list and detail for bakery roles", async () => {
    const agent = await agentFor("worker");
    const list = await agent.get("/api/v1/production");
    expect(list.status).toBe(200);
    expect(list.body[0].deliveryStatus).toBe("pending_delivery");
    const detail = await agent.get("/api/v1/production/1");
    expect(detail.status).toBe(200);
    expect(detail.body.deliveryStatus).toBe("delivered");
  });

  it("requires a session for both routes", async () => {
    expect((await request(appFor("admin")).get("/api/v1/production")).status).toBe(401);
    expect((await request(appFor("admin")).get("/api/v1/production/1")).status).toBe(401);
  });

  it("forbids alimentation", async () => {
    const agent = await agentFor("alimentation");
    expect((await agent.get("/api/v1/production")).status).toBe(403);
  });
});
