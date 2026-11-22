import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { updateIngredient } from "../src/services/ingredients.js";

vi.mock("../src/services/ingredients.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/services/ingredients.js")>(),
  updateIngredient: vi.fn(async (_db: unknown, _id: number, input: Record<string, unknown>) => ({ id: 1, ...input, currentStock: "10", unitCostRwf: "2" }))
}));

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

describe("PATCH /api/v1/ingredients/:id", () => {
  beforeEach(() => vi.mocked(updateIngredient).mockClear());

  it("renames an ingredient for an admin", async () => {
    const agent = await agentFor("admin");
    const response = await agent.patch("/api/v1/ingredients/1").send({ name: "New" });
    expect(response.status).toBe(200);
    expect(response.body.name).toBe("New");
    expect(vi.mocked(updateIngredient).mock.calls[0]?.slice(1)).toEqual([1, { name: "New" }]);
  });

  it("updates the purchase unit with its conversion details", async () => {
    const agent = await agentFor("admin");
    const payload = { purchaseUnitType: "packet", size: "500", packetBase: "g" };
    const response = await agent.patch("/api/v1/ingredients/1").send(payload);
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject(payload);
    expect(vi.mocked(updateIngredient).mock.calls[0]?.slice(1)).toEqual([1, payload]);
  });

  it("rejects empty, invalid and incomplete bodies", async () => {
    const agent = await agentFor("admin");
    expect((await agent.patch("/api/v1/ingredients/1").send({})).status).toBe(400);
    expect((await agent.patch("/api/v1/ingredients/1").send({ name: "" })).status).toBe(400);
    expect((await agent.patch("/api/v1/ingredients/1").send({ purchaseUnitType: "kg", size: "0" })).status).toBe(400);
    expect((await agent.patch("/api/v1/ingredients/1").send({ purchaseUnitType: "packet", size: "500" })).status).toBe(400);
    expect((await agent.patch("/api/v1/ingredients/1").send({ size: "500" })).status).toBe(400);
    expect((await agent.patch("/api/v1/ingredients/1").send({ packetBase: "g" })).status).toBe(400);
  });

  it("requires a session", async () => {
    expect((await request(appFor("admin")).patch("/api/v1/ingredients/1").send({ name: "New" })).status).toBe(401);
  });

  it("forbids worker and alimentation roles", async () => {
    for (const role of ["worker", "alimentation"] as const) {
      const agent = await agentFor(role);
      expect((await agent.patch("/api/v1/ingredients/1").send({ name: "New" })).status).toBe(403);
      expect((await agent.patch("/api/v1/ingredients/1").send({ purchaseUnitType: "kg" })).status).toBe(403);
    }
  });

  it("maps a duplicate name to 409", async () => {
    vi.mocked(updateIngredient).mockRejectedValueOnce(Object.assign(new Error("Ingredient name already in use"), { code: "CONFLICT" }));
    const agent = await agentFor("admin");
    const response = await agent.patch("/api/v1/ingredients/1").send({ name: "Taken" });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("CONFLICT");
  });
});
