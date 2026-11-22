import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { PublicUser, Role } from "../src/services/auth.js";

function appFor(role: Role) {
  const user: PublicUser = { id: 1, phone: "0788123456", role, active: true };
  return createApp("http://localhost:3000", {
    sessionSecret: "test-session-secret-that-is-at-least-32-chars",
    production: false,
    login: async () => ({ token: JSON.stringify(user), user })
  });
}

async function loginAsAdmin(app: ReturnType<typeof appFor>) {
  const agent = request.agent(app);
  await agent.post("/api/v1/auth/login").send({ phone: "0788123456", pin: "2468" });
  return agent;
}

describe("session identity", () => {
  it("uses the current account state instead of the signed cookie when a loader is present", async () => {
    const app = appFor("admin");
    app.locals.sessionUserLoader = async () => ({ id: 1, phone: "0788123456", role: "alimentation", active: true });
    const agent = await loginAsAdmin(app);
    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe("alimentation");
    expect((await agent.get("/api/v1/production")).status).toBe(403);
  });

  it("rejects a deactivated account on the next request", async () => {
    const app = appFor("admin");
    app.locals.sessionUserLoader = async () => ({ id: 1, phone: "0788123456", role: "admin", active: false });
    const agent = await loginAsAdmin(app);
    expect((await agent.get("/api/v1/auth/me")).status).toBe(401);
    expect((await agent.get("/api/v1/production")).status).toBe(401);
  });

  it("rejects a deleted account on the next request", async () => {
    const app = appFor("admin");
    app.locals.sessionUserLoader = async () => undefined;
    const agent = await loginAsAdmin(app);
    expect((await agent.get("/api/v1/auth/me")).status).toBe(401);
  });

  it("keeps trusting the signed session when no account loader is configured", async () => {
    const agent = await loginAsAdmin(appFor("admin"));
    const me = await agent.get("/api/v1/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.user.role).toBe("admin");
  });
});
