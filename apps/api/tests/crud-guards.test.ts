import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { deleteIngredient } from "../src/services/ingredients.js";

vi.mock("../src/services/ingredients.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/services/ingredients.js")>(),
  deleteIngredient: vi.fn(async () => ({ id: 1 }))
}));

function appFor(role: "admin" | "worker") {
  const user = { id: 1, phone: "0788123456", role, active: true };
  return createApp("http://localhost:3000", {
    sessionSecret: "test-session-secret-that-is-at-least-32-chars",
    production: false,
    login: async () => ({ token: JSON.stringify(user), user })
  });
}

async function agentFor(role: "admin" | "worker") {
  const agent = request.agent(appFor(role));
  await agent.post("/api/v1/auth/login").send({ phone: "0788123456", pin: "2468" });
  return agent;
}

describe("DELETE /api/v1/ingredients/:id", () => {
  beforeEach(() => vi.mocked(deleteIngredient).mockClear());

  it("lets an admin delete an unused ingredient", async () => {
    const response = await (await agentFor("admin")).delete("/api/v1/ingredients/1");
    expect(response.status).toBe(200);
    expect(vi.mocked(deleteIngredient).mock.calls[0]?.slice(1)).toEqual([1]);
  });

  it("surfaces a conflict when history exists", async () => {
    vi.mocked(deleteIngredient).mockRejectedValueOnce(Object.assign(new Error("Ingredient has stock history and cannot be deleted"), { code: "CONFLICT", status: 409 }));
    const response = await (await agentFor("admin")).delete("/api/v1/ingredients/1");
    expect(response.status).toBe(409);
  });

  it("forbids workers and anonymous callers", async () => {
    expect((await (await agentFor("worker")).delete("/api/v1/ingredients/1")).status).toBe(403);
    expect((await request(appFor("admin")).delete("/api/v1/ingredients/1")).status).toBe(401);
  });
});
