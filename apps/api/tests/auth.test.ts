import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { getConfig } from "../src/config.js";
import { hashPin, normalizePhone, verifyPin, type PublicUser } from "../src/services/auth.js";

const publicUser = { id: 1, phone: "0788123456", role: "admin" as const, active: true };

function authApp(user: PublicUser = publicUser) {
  return createApp("http://localhost:3000", {
    sessionSecret: "test-session-secret-that-is-at-least-32-chars",
    production: false,
    login: async (phone: string, pin: string) => {
      if (normalizePhone(phone) !== user.phone || pin !== "2468") {
        throw Object.assign(new Error("Invalid phone or PIN"), { code: "UNAUTHENTICATED", status: 401 });
      }
      return { token: JSON.stringify(user), user };
    }
  });
}

describe("auth routes", () => {
  it("normalizes local and international phone forms", () => {
    expect(normalizePhone("0788123456")).toBe("0788123456");
    expect(normalizePhone("+250788123456")).toBe("0788123456");
    expect(normalizePhone("0790078092")).toBe("0790078092");
    expect(normalizePhone("+250790078092")).toBe("0790078092");
  });

  it("accepts a 079 seed admin phone", () => {
    expect(getConfig({ SEED_ADMIN_PHONE: "0790078092", SEED_ADMIN_PIN: "2468" }).SEED_ADMIN_PHONE).toBe("0790078092");
  });

  it("logs in with 079 phone forms", async () => {
    const admin: PublicUser = { id: 2, phone: "0790078092", role: "admin", active: true };
    const agent = request.agent(authApp(admin));
    for (const phone of ["0790078092", "+250790078092"]) {
      const login = await agent.post("/api/v1/auth/login").send({ phone, pin: "2468" });
      expect(login.status).toBe(200);
      expect(login.body.user).toEqual(admin);
    }
  });

  it("hashes and verifies PINs without exposing plain text", async () => {
    const hash = await hashPin("2468");
    expect(hash).not.toContain("2468");
    expect(await verifyPin("2468", hash)).toBe(true);
    expect(await verifyPin("0000", hash)).toBe(false);
  });

  it("logs in with both phone forms and reads the signed public user session", async () => {
    const agent = request.agent(authApp());
    for (const phone of ["0788123456", "+250788123456"]) {
      const login = await agent.post("/api/v1/auth/login").send({ phone, pin: "2468" });
      expect(login.status).toBe(200);
      expect(login.body.user).toEqual(publicUser);
      expect(JSON.stringify(login.body)).not.toContain("pin_hash");
      const me = await agent.get("/api/v1/auth/me");
      expect(me.body).toEqual({ authenticated: true, user: publicUser });
    }
  });

  it("rejects wrong PIN, inactive users, malformed phones, and missing sessions", async () => {
    const app = authApp();
    expect((await request(app).post("/api/v1/auth/login").send({ phone: "0788123456", pin: "0000" })).status).toBe(401);
    expect((await request(app).post("/api/v1/auth/login").send({ phone: "123", pin: "2468" })).status).toBe(400);
    expect((await request(app).get("/api/v1/auth/me")).status).toBe(401);
  });

  it("returns 403 for inactive users", async () => {
    const app = createApp("http://localhost:3000", {
      sessionSecret: "test-session-secret-that-is-at-least-32-chars",
      production: false,
      login: async () => { throw Object.assign(new Error("Account is inactive"), { code: "FORBIDDEN", status: 403 }); }
    });
    const response = await request(app).post("/api/v1/auth/login").send({ phone: "0788123456", pin: "2468" });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("rate limits repeated login attempts", async () => {
    const app = authApp();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app).post("/api/v1/auth/login").send({ phone: "0788123456", pin: "0000" });
    }
    const response = await request(app).post("/api/v1/auth/login").send({ phone: "0788123456", pin: "0000" });
    expect(response.status).toBe(429);
  });

  it("explains that database setup is needed when no database is configured", async () => {
    const original = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      const app = createApp("http://localhost:3000", {
        sessionSecret: "test-session-secret-that-is-at-least-32-chars",
        production: false
      });
      const response = await request(app).post("/api/v1/auth/login").send({ phone: "0788123456", pin: "2468" });
      expect(response.status).toBe(401);
      expect(response.body.error.message).toBe("Set up the database and seed an admin before signing in.");
    } finally {
      if (original === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = original;
    }
  });
});
