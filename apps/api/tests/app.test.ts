import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("API app", () => {
  const app = createApp("http://localhost:3000");

  it("reports health", async () => {
    const response = await request(app).get("/api/v1/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
    expect(response.headers["x-request-id"]).toBeTruthy();
  });

  it("returns the standard validation error shape", async () => {
    const response = await request(app).post("/api/v1/_validation-smoke").send({});
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.details).toBeInstanceOf(Array);
  });
});
