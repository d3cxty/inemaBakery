import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { getProductionRequest, listProductionRequests } from "../src/services/requests.js";

vi.mock("../src/services/requests.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/services/requests.js")>(),
  listProductionRequests: vi.fn(async () => [{
    id: 1, productName: "Bread", tierLabel: "Large", fulfilledBatchId: 3, deliveryStatus: "pending_delivery"
  }]),
  getProductionRequest: vi.fn(async () => ({
    id: 1, productName: "Bread", tierLabel: "Large", fulfilledBatchId: 3, deliveryStatus: "delivered"
  }))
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

describe("production request read routes", () => {
  it("passes the viewer to the list service and returns enriched rows", async () => {
    const response = await (await agentFor("alimentation")).get("/api/v1/production-requests");
    expect(response.status).toBe(200);
    expect(response.body[0]).toMatchObject({ productName: "Bread", tierLabel: "Large", deliveryStatus: "pending_delivery" });
    expect(vi.mocked(listProductionRequests)).toHaveBeenCalledWith(undefined, 1, "alimentation");
  });

  it("passes the viewer to the detail service", async () => {
    const response = await (await agentFor("admin")).get("/api/v1/production-requests/1");
    expect(response.status).toBe(200);
    expect(response.body.deliveryStatus).toBe("delivered");
    expect(vi.mocked(getProductionRequest)).toHaveBeenCalledWith(undefined, 1, { userId: 1, role: "admin" });
  });

  it("requires authentication", async () => {
    expect((await request(appFor("admin")).get("/api/v1/production-requests")).status).toBe(401);
    expect((await request(appFor("admin")).get("/api/v1/production-requests/1")).status).toBe(401);
  });
});
