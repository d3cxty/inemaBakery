import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { deleteBatch, getProductionBatch, logBatch, updateBatchDate } from "../src/services/production.js";

vi.mock("../src/services/production.js", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/services/production.js")>(),
  getProductionBatch: vi.fn(async () => ({ id: 7, profitRwf: "475", totalProductionCostRwf: "1000" })),
  logBatch: vi.fn(async () => ({ batchId: 8, warnings: [], profitRwf: "3500", expectedSaleRwf: "4500", totalProductionCostRwf: "1000" })),
  previewBatch: vi.fn(async () => ({ warnings: [], totalCost: "1000" })),
  updateBatchDate: vi.fn(async () => ({ id: 7, batchDate: "2026-11-23", profitRwf: "475", totalProductionCostRwf: "1000" })),
  deleteBatch: vi.fn(async () => ({ id: 7 }))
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

describe("two-path batch routes", () => {
  beforeEach(() => {
    vi.mocked(logBatch).mockClear();
    vi.mocked(updateBatchDate).mockClear();
    vi.mocked(deleteBatch).mockClear();
  });

  it("accepts a source batch payload with added lines", async () => {
    const payload = { sourceBatchId: 7, lines: [{ ingredientId: 2, qtyBase: "25" }] };
    const response = await (await agentFor("admin")).post("/api/v1/production").send(payload);
    expect(response.status).toBe(201);
    expect(vi.mocked(logBatch).mock.calls[0]?.[1]).toMatchObject(payload);
  });

  it("rejects incomplete scratch batches and unknown roles", async () => {
    const agent = await agentFor("admin");
    expect((await agent.post("/api/v1/production").send({ productId: 1 })).status).toBe(400);
    expect((await request(appFor("admin")).post("/api/v1/production").send({ sourceBatchId: 7 })).status).toBe(401);
    expect((await (await agentFor("alimentation")).post("/api/v1/production").send({ sourceBatchId: 7 })).status).toBe(403);
  });

  it("rejects negative or over-precise per-output prices", async () => {
    const agent = await agentFor("admin");
    const payload = (priceRwf: string) => ({ sourceBatchId: 7, outputs: [{ productId: 1, units: 2, priceRwf }] });
    expect((await agent.post("/api/v1/production").send(payload("-5"))).status).toBe(400);
    expect((await agent.post("/api/v1/production").send(payload("10.999"))).status).toBe(400);
    expect((await agent.post("/api/v1/production").send(payload("10.99"))).status).toBe(201);
  });

  it("lets admin and worker edit only the batch date", async () => {
    expect((await (await agentFor("admin")).patch("/api/v1/production/7").send({ batchDate: "2026-11-23" })).status).toBe(200);
    expect((await (await agentFor("worker")).patch("/api/v1/production/7").send({ batchDate: "2026-11-23" })).status).toBe(200);
    expect((await (await agentFor("admin")).patch("/api/v1/production/7").send({ totalProductionCostRwf: "1" })).status).toBe(400);
    expect((await (await agentFor("alimentation")).patch("/api/v1/production/7").send({ batchDate: "2026-11-23" })).status).toBe(403);
    expect((await request(appFor("admin")).patch("/api/v1/production/7").send({ batchDate: "2026-11-23" })).status).toBe(401);
  });

  it("guards batch deletion by role and conflict", async () => {
    expect((await (await agentFor("admin")).delete("/api/v1/production/7")).status).toBe(200);
    expect((await (await agentFor("worker")).delete("/api/v1/production/7")).status).toBe(403);
    vi.mocked(deleteBatch).mockRejectedValueOnce(Object.assign(new Error("Batch has transfers"), { code: "CONFLICT", status: 409 }));
    expect((await (await agentFor("admin")).delete("/api/v1/production/7")).status).toBe(409);
    expect((await request(appFor("admin")).delete("/api/v1/production/7")).status).toBe(401);
  });

  it("hides batch profit from workers", async () => {
    const admin = await (await agentFor("admin")).get("/api/v1/production/7");
    const worker = await (await agentFor("worker")).get("/api/v1/production/7");
    expect(admin.body.profitRwf).toBe("475");
    expect(worker.body).not.toHaveProperty("profitRwf");
    expect(vi.mocked(getProductionBatch).mock.calls).toHaveLength(2);
  });

  it("hides batch profit from workers when editing the batch date", async () => {
    const admin = await (await agentFor("admin")).patch("/api/v1/production/7").send({ batchDate: "2026-11-23" });
    const worker = await (await agentFor("worker")).patch("/api/v1/production/7").send({ batchDate: "2026-11-23" });
    expect(admin.body.profitRwf).toBe("475");
    expect(worker.body).not.toHaveProperty("profitRwf");
    expect(worker.body.batchDate).toBe("2026-11-23");
  });
});

const productFirstPayload = {
  templateId: 3,
  outputs: [{ productId: 1, units: 2 }, { productId: 2, units: 3 }]
};

describe("product-first batch routes", () => {
  it("rejects the removed sale tier field", async () => {
    const response = await (await agentFor("admin")).post("/api/v1/production")
      .send({ ...productFirstPayload, saleTierId: 2 });
    expect(response.status).toBe(400);
  });

  it("lets workers log a batch but hides profit and expected sale", async () => {
    const worker = await (await agentFor("worker")).post("/api/v1/production").send(productFirstPayload);
    expect(worker.status).toBe(201);
    expect(worker.body).toMatchObject({ batchId: 8, warnings: [] });
    expect(worker.body).not.toHaveProperty("profitRwf");
    expect(worker.body).not.toHaveProperty("expectedSaleRwf");
    const admin = await (await agentFor("admin")).post("/api/v1/production").send(productFirstPayload);
    expect(admin.body).toMatchObject({ profitRwf: "3500", expectedSaleRwf: "4500" });
  });

  it("guards product-first batch creation by role", async () => {
    expect((await request(appFor("admin")).post("/api/v1/production").send(productFirstPayload)).status).toBe(401);
    expect((await (await agentFor("alimentation")).post("/api/v1/production").send(productFirstPayload)).status).toBe(403);
  });

  it("accepts per-output price overrides but rejects negative prices", async () => {
    const agent = await agentFor("admin");
    expect((await agent.post("/api/v1/production").send({
      ...productFirstPayload, outputs: [{ productId: 1, units: 2, priceRwf: "1600" }]
    })).status).toBe(201);
    expect((await agent.post("/api/v1/production").send({
      ...productFirstPayload, outputs: [{ productId: 1, units: 2, priceRwf: "-5" }]
    })).status).toBe(400);
  });
});
