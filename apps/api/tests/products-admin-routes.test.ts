import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createProduct, deleteProduct, deleteTier, updateProduct } from "../src/services/products-admin.js";
import { getProductDetail, listProducts } from "../src/services/products.js";

vi.mock("../src/services/products-admin.js", () => ({
  createProduct: vi.fn(async () => ({ id: 1, name: "Cake", active: true })),
  updateProduct: vi.fn(async () => ({ id: 1, name: "Gâteau", active: false })),
  deleteProduct: vi.fn(async () => ({ id: 1 })),
  deleteTier: vi.fn(async () => ({ id: 1 }))
}));

vi.mock("../src/services/products.js", () => ({
  listProducts: vi.fn(async () => [{ id: 1, name: "Cake", active: true, priceRwf: "500" }]),
  listTiers: vi.fn(async () => []),
  getProductDetail: vi.fn(async () => ({ id: 1, name: "Cake", priceRwf: "500", overheadCostRwf: "100", ingredients: [] }))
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

describe("product and tier admin routes", () => {
  beforeEach(() => {
    vi.mocked(createProduct).mockClear();
    vi.mocked(updateProduct).mockClear();
    vi.mocked(deleteProduct).mockClear();
    vi.mocked(deleteTier).mockClear();
  });

  it("creates a product for admins only", async () => {
    const admin = await agentFor("admin");
    expect((await admin.post("/api/v1/products").send({ name: "Cake" })).status).toBe(201);
    expect((await admin.post("/api/v1/products").send({ name: "" })).status).toBe(400);
    expect((await (await agentFor("worker")).post("/api/v1/products").send({ name: "Cake" })).status).toBe(403);
    expect((await request(appFor("admin")).post("/api/v1/products").send({ name: "Cake" })).status).toBe(401);
  });

  it("updates products for admins only", async () => {
    const admin = await agentFor("admin");
    expect((await admin.patch("/api/v1/products/1").send({ name: "Gâteau", active: false })).status).toBe(200);
    expect((await admin.patch("/api/v1/products/1").send({})).status).toBe(400);
    expect((await (await agentFor("alimentation")).patch("/api/v1/products/1").send({ active: false })).status).toBe(403);
  });

  it("guards product deletion", async () => {
    const admin = await agentFor("admin");
    expect((await admin.delete("/api/v1/products/1")).status).toBe(200);
    vi.mocked(deleteProduct).mockRejectedValueOnce(Object.assign(new Error("Product has history"), { code: "CONFLICT", status: 409 }));
    expect((await admin.delete("/api/v1/products/1")).status).toBe(409);
    expect((await (await agentFor("worker")).delete("/api/v1/products/1")).status).toBe(403);
  });

  it("guards tier deletion", async () => {
    const admin = await agentFor("admin");
    expect((await admin.delete("/api/v1/products/tiers/5")).status).toBe(200);
    vi.mocked(deleteTier).mockRejectedValueOnce(Object.assign(new Error("Tier has history"), { code: "CONFLICT", status: 409 }));
    expect((await admin.delete("/api/v1/products/tiers/5")).status).toBe(409);
    expect((await (await agentFor("worker")).delete("/api/v1/products/tiers/5")).status).toBe(403);
  });

  it("returns product prices and recipe detail to signed-in users", async () => {
    const admin = await agentFor("admin");
    const list = await admin.get("/api/v1/products");
    expect(list.status).toBe(200);
    expect(list.body[0]).toMatchObject({ id: 1, name: "Cake", priceRwf: "500" });
    const detail = await admin.get("/api/v1/products/1");
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({ priceRwf: "500", overheadCostRwf: "100", ingredients: [] });
    expect((await request(appFor("admin")).get("/api/v1/products/1")).status).toBe(401);
  });

  it("rejects invalid base-unit quantities on product creation", async () => {
    const admin = await agentFor("admin");
    const response = await admin.post("/api/v1/products").send({
      name: "Cake big", priceRwf: "500",
      ingredients: [{ ingredientId: 1, qtyBase: "not-a-number" }]
    });
    expect(response.status).toBe(400);
    expect((await (await agentFor("worker")).post("/api/v1/products").send({ name: "Cake big", priceRwf: "500" })).status).toBe(403);
  });
});
