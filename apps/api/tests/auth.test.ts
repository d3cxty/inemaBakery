import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("auth routes", () => {
  it("logs in with the PIN and reads the authenticated session", async () => {
    const agent = request.agent(createApp("http://localhost:3000", {
      appPin: "2468",
      sessionSecret: "test-session-secret-that-is-at-least-32-chars",
      production: false
    }));
    const login = await agent.post("/api/v1/auth/login").send({ pin: "2468" });
    expect(login.status).toBe(200);
    expect((await agent.get("/api/v1/auth/me")).body).toEqual({ authenticated: true });
  });

  it("rejects a wrong PIN and protects auth routes", async () => {
    const app = createApp();
    expect((await request(app).post("/api/v1/auth/login").send({ pin: "0000" })).status).toBe(401);
    const response = await request(app).get("/api/v1/auth/me");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("rate limits repeated login attempts", async () => {
    const app = createApp();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app).post("/api/v1/auth/login").send({ pin: "0000" });
    }
    const response = await request(app).post("/api/v1/auth/login").send({ pin: "0000" });
    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe("RATE_LIMITED");
  });
});
