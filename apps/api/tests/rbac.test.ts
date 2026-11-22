import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { stripCostFields } from "../src/middleware/auth.js";

function appFor(role: "admin" | "worker" | "alimentation") {
  const user = { id: 1, phone: "0788123456", role, active: true };
  return createApp("http://localhost:3000", {
    sessionSecret: "test-session-secret-that-is-at-least-32-chars",
    production: false,
    login: async () => ({ token: JSON.stringify(user), user })
  });
}

async function agentFor(role: "admin" | "worker" | "alimentation") {
  const app = appFor(role);
  const agent = request.agent(app);
  await agent.post("/api/v1/auth/login").send({ phone: "0788123456", pin: "2468" });
  return agent;
}

describe("role guards and cost filtering", () => {
  it("returns 401 for every protected route group without a session", async () => {
    const app = appFor("admin");
    for (const path of ["/api/v1/ingredients", "/api/v1/recipes", "/api/v1/stock/movements", "/api/v1/production/preview?recipeId=1", "/api/v1/sales/2026-11-22", "/api/v1/reports/summary?from=2026-11-22&to=2026-11-22"]) {
      expect((await request(app).get(path)).status).toBe(401);
    }
  });

  it("returns 403 when a worker hits an admin-only route", async () => {
    const agent = await agentFor("worker");
    expect((await agent.post("/api/v1/ingredients").send({})).status).toBe(403);
  });

  it("strips sensitive cost fields for alimentation and margin fields for worker", () => {
    const payload = {
      unitCostRwf: "2.5", unit_cost_at_move_rwf: "2.5", totalCostRwf: "10",
      marginPct: "20", grossProfit: "5", name: "Ifarini", nested: { purchasePriceRwf: "100" }
    };
    expect(stripCostFields(payload, "alimentation")).toEqual({ name: "Ifarini", nested: {} });
    expect(stripCostFields(payload, "worker")).toEqual({
      unitCostRwf: "2.5", unit_cost_at_move_rwf: "2.5", totalCostRwf: "10",
      name: "Ifarini", nested: { purchasePriceRwf: "100" }
    });
  });
});
