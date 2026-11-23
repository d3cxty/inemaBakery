import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import {
  createTemplate,
  deleteTemplate,
  getTemplate,
  listTemplates,
  updateTemplate
} from "../src/services/batch-templates.js";

vi.mock("../src/services/batch-templates.js", () => ({
  listTemplates: vi.fn(async () => [{ id: 1, name: "Bread batch", overheadCostRwf: "100", lines: [{ ingredientId: 1, qtyBase: "500" }], outputs: [{ productId: 1, units: 2 }, { productId: 2, units: 3 }] }]),
  getTemplate: vi.fn(async () => ({ id: 1, name: "Bread batch", overheadCostRwf: "100", lines: [], outputs: [] })),
  createTemplate: vi.fn(async () => ({ id: 1, name: "Bread batch" })),
  updateTemplate: vi.fn(async () => ({ id: 1, name: "Bread batch" })),
  deleteTemplate: vi.fn(async () => ({ id: 1 }))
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

const payload = {
  name: "Bread batch",
  overheadCostRwf: "100",
  lines: [{ ingredientId: 1, qtyBase: "500" }],
  outputs: [{ productId: 1, units: 2 }, { productId: 2, units: 3 }]
};

describe("named batch template routes", () => {
  beforeEach(() => {
    vi.mocked(createTemplate).mockClear();
  });

  it("round-trips a template with two outputs for admins", async () => {
    const admin = await agentFor("admin");
    const created = await admin.post("/api/v1/batch-templates").send(payload);
    expect(created.status).toBe(201);
    expect(vi.mocked(createTemplate).mock.calls[0][1]).toMatchObject(payload);
    const listed = await admin.get("/api/v1/batch-templates");
    expect(listed.status).toBe(200);
    expect(listed.body[0]).toMatchObject({ name: "Bread batch", outputs: [{ productId: 1, units: 2 }, { productId: 2, units: 3 }] });
    expect((await admin.get("/api/v1/batch-templates/1")).status).toBe(200);
  });

  it("lets workers read templates but not write them", async () => {
    const worker = await agentFor("worker");
    expect((await worker.get("/api/v1/batch-templates")).status).toBe(200);
    expect((await worker.post("/api/v1/batch-templates").send(payload)).status).toBe(403);
    expect((await worker.patch("/api/v1/batch-templates/1").send({ name: "Other" })).status).toBe(403);
    expect((await worker.delete("/api/v1/batch-templates/1")).status).toBe(403);
  });

  it("keeps templates away from alimentation and anonymous users", async () => {
    expect((await (await agentFor("alimentation")).get("/api/v1/batch-templates")).status).toBe(403);
    expect((await request(appFor("admin")).get("/api/v1/batch-templates")).status).toBe(401);
  });

  it("rejects duplicate names, empty outputs and malformed quantities", async () => {
    const admin = await agentFor("admin");
    vi.mocked(createTemplate).mockRejectedValueOnce(Object.assign(new Error("Template name already in use"), { code: "CONFLICT", status: 409 }));
    expect((await admin.post("/api/v1/batch-templates").send(payload)).status).toBe(409);
    expect((await admin.post("/api/v1/batch-templates").send({ ...payload, outputs: [] })).status).toBe(400);
    expect((await admin.post("/api/v1/batch-templates").send({ ...payload, lines: [{ ingredientId: 1, qtyBase: "abc" }] })).status).toBe(400);
  });
});
