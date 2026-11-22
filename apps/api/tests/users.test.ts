import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { createDb } from "../src/db/client.js";
import { auditLog, users as userRows } from "../src/db/schema.js";
import { createUser, deleteUser, isForeignKeyViolation, listAudit, listUsers, resetPin, toPublicUser, updateUser, userMutationError } from "../src/services/users.js";

const publicRow = { id: 9, phone: "0788123456", role: "admin", active: true, createdAt: "2026-11-22T00:00:00.000Z" };

vi.mock("../src/services/users.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/services/users.js")>();
  return {
    ...actual,
    listUsers: vi.fn(async () => [actual.toPublicUser({ ...publicRow, pinHash: "scrypt$salt$hash" })]),
    createUser: vi.fn(async () => actual.toPublicUser({ ...publicRow, pinHash: "scrypt$salt$hash" })),
    updateUser: vi.fn(async () => ({ ...publicRow, role: "worker" })),
    deleteUser: vi.fn(async () => undefined),
    resetPin: vi.fn(async () => undefined),
    listAudit: vi.fn(async () => [{ id: 1, actorUserId: 1, action: "user.created", entityType: "user", entityId: 9, details: {} }])
  };
});

type Role = "admin" | "worker" | "alimentation";

function appFor(role: Role) {
  const user = { id: 1, phone: "0788123456", role, active: true };
  return createApp("http://localhost:3000", {
    sessionSecret: "test-session-secret-that-is-at-least-32-chars",
    production: false,
    login: async () => ({ token: JSON.stringify(user), user })
  });
}

async function agentFor(role: Role) {
  const agent = request.agent(appFor(role));
  await agent.post("/api/v1/auth/login").send({ phone: "0788123456", pin: "2468" });
  return agent;
}

function conflict(message: string) {
  return Object.assign(new Error(message), { code: "CONFLICT", status: 409 });
}

beforeEach(() => { vi.clearAllMocks(); });

describe("user service safety helpers", () => {
  it("never exposes pin_hash in a public user", () => {
    expect(toPublicUser({ ...publicRow, pinHash: "scrypt$salt$hash" })).toEqual(publicRow);
    expect(JSON.stringify(toPublicUser({ ...publicRow, pinHash: "scrypt$salt$hash" }))).not.toContain("pinHash");
  });

  it("guards self-delete and demotion of the last active admin", () => {
    const guard = (target: { id: number; role: "admin" | "worker" | "alimentation"; active: boolean }, actorId: number, activeAdminCount: number, change: { kind: "delete" } | { kind: "update"; role?: "admin" | "worker" | "alimentation"; active?: boolean }) =>
      userMutationError({ target, actorId, activeAdminCount, change });
    expect(guard({ ...publicRow, id: 1 }, 1, 2, { kind: "delete" })).toContain("own account");
    expect(guard(publicRow, 1, 1, { kind: "update", active: false })).toContain("active admin");
    expect(guard(publicRow, 1, 1, { kind: "update", role: "worker" })).toContain("active admin");
    expect(guard(publicRow, 1, 2, { kind: "delete" })).toBeNull();
    expect(guard({ ...publicRow, role: "worker" }, 1, 1, { kind: "delete" })).toBeNull();
  });

  it("recognizes Postgres foreign key failures", () => {
    expect(isForeignKeyViolation(Object.assign(new Error("fk"), { code: "23503" }))).toBe(true);
    expect(isForeignKeyViolation(Object.assign(new Error("unique"), { code: "23505" }))).toBe(false);
    expect(isForeignKeyViolation(new Error("unknown"))).toBe(false);
  });
});

describe("admin user routes", () => {
  it("lists users without returning PIN hashes", async () => {
    const response = await (await agentFor("admin")).get("/api/v1/users");
    expect(response.status).toBe(200);
    expect(response.body[0]).toEqual(publicRow);
    expect(JSON.stringify(response.body)).not.toContain("pin");
  });

  it("creates a user with a normalized phone and hashed PIN", async () => {
    const response = await (await agentFor("admin")).post("/api/v1/users")
      .send({ phone: "+250788123456", pin: "2468", role: "worker" });
    expect(response.status).toBe(201);
    expect(vi.mocked(createUser)).toHaveBeenCalledWith(undefined, expect.objectContaining({ phone: "+250788123456", pin: "2468", role: "worker" }), 1);
    expect(response.body).not.toHaveProperty("pin");
  });

  it("updates a role and activation, resets a PIN and deletes a user", async () => {
    const admin = await agentFor("admin");
    expect((await admin.patch("/api/v1/users/9").send({ role: "worker" })).status).toBe(200);
    expect(vi.mocked(updateUser)).toHaveBeenCalledWith(undefined, 9, { role: "worker" }, 1);
    expect((await admin.patch("/api/v1/users/9").send({ active: false })).status).toBe(200);
    expect((await admin.post("/api/v1/users/9/pin").send({ pin: "123456" })).status).toBe(200);
    expect(vi.mocked(resetPin)).toHaveBeenCalledWith(undefined, 9, "123456", 1);
    expect((await admin.delete("/api/v1/users/9")).status).toBe(200);
    expect(vi.mocked(deleteUser)).toHaveBeenCalledWith(undefined, 9, 1);
  });

  it("rejects short PINs, malformed phones and empty updates", async () => {
    const admin = await agentFor("admin");
    expect((await admin.post("/api/v1/users").send({ phone: "0788123456", pin: "12", role: "worker" })).status).toBe(400);
    expect((await admin.post("/api/v1/users").send({ phone: "123", pin: "2468", role: "worker" })).status).toBe(400);
    expect((await admin.patch("/api/v1/users/9").send({})).status).toBe(400);
    expect((await admin.post("/api/v1/users/9/pin").send({ pin: "1" })).status).toBe(400);
  });

  it("requires authentication on every user and audit route", async () => {
    const app = appFor("admin");
    expect((await request(app).get("/api/v1/users")).status).toBe(401);
    expect((await request(app).post("/api/v1/users").send({})).status).toBe(401);
    expect((await request(app).patch("/api/v1/users/9").send({ role: "worker" })).status).toBe(401);
    expect((await request(app).delete("/api/v1/users/9")).status).toBe(401);
    expect((await request(app).post("/api/v1/users/9/pin").send({ pin: "2468" })).status).toBe(401);
    expect((await request(app).get("/api/v1/audit")).status).toBe(401);
  });

  it("forbids worker and alimentation roles", async () => {
    for (const role of ["worker", "alimentation"] as const) {
      const agent = await agentFor(role);
      expect((await agent.get("/api/v1/users")).status).toBe(403);
      expect((await agent.post("/api/v1/users").send({ phone: "0788123456", pin: "2468", role: "worker" })).status).toBe(403);
      expect((await agent.patch("/api/v1/users/9").send({ role: "worker" })).status).toBe(403);
      expect((await agent.delete("/api/v1/users/9")).status).toBe(403);
      expect((await agent.post("/api/v1/users/9/pin").send({ pin: "2468" })).status).toBe(403);
      expect((await agent.get("/api/v1/audit")).status).toBe(403);
    }
  });

  it("maps duplicate, self, last-admin and FK-referenced operations to 409 with a clear message", async () => {
    const admin = await agentFor("admin");
    vi.mocked(createUser).mockRejectedValueOnce(conflict("A user with this phone already exists."));
    const duplicate = await admin.post("/api/v1/users").send({ phone: "0788123456", pin: "2468", role: "worker" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.message).toContain("already exists");

    vi.mocked(deleteUser).mockRejectedValueOnce(conflict("You cannot delete your own account."));
    const self = await admin.delete("/api/v1/users/1");
    expect(self.status).toBe(409);
    expect(self.body.error.message).toContain("own account");

    vi.mocked(updateUser).mockRejectedValueOnce(conflict("At least one active admin must remain."));
    const last = await admin.patch("/api/v1/users/9").send({ active: false });
    expect(last.status).toBe(409);
    expect(last.body.error.message).toContain("active admin");

    vi.mocked(deleteUser).mockRejectedValueOnce(conflict("This user is referenced by other records. Deactivate the account instead."));
    const referenced = await admin.delete("/api/v1/users/9");
    expect(referenced.status).toBe(409);
    expect(referenced.body.error.message).toContain("Deactivate");
  });

  it("exposes audit entries only to admins", async () => {
    const response = await (await agentFor("admin")).get("/api/v1/audit");
    expect(response.status).toBe(200);
    expect(response.body[0]).toMatchObject({ action: "user.created", entityType: "user" });
    expect(vi.mocked(listAudit)).toHaveBeenCalledWith(undefined);
  });
});

const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testUrl)("user service audit integration", () => {
  it("writes an audit row for every user mutation without storing a PIN", async () => {
    if (!testUrl) throw new Error("TEST_DATABASE_URL is required");
    const service = await vi.importActual<typeof import("../src/services/users.js")>("../src/services/users.js");
    const { db, client } = createDb(testUrl);
    const phone = () => `078${randomInt(0, 10_000_000).toString().padStart(7, "0")}`;
    let actorId = 0;
    let targetId = 0;
    try {
      const [actor] = await db.insert(userRows).values({
        phone: phone(), pinHash: "scrypt$test$00", role: "admin", active: true
      }).returning({ id: userRows.id });
      actorId = actor.id;
      const created = await service.createUser(db, { phone: phone(), pin: "2468", role: "worker" }, actor.id);
      targetId = created.id;
      expect(created).toMatchObject({ role: "worker", active: true });
      await service.updateUser(db, created.id, { role: "alimentation" }, actor.id);
      await service.resetPin(db, created.id, "123456", actor.id);
      await service.deleteUser(db, created.id, actor.id);
      targetId = 0;
      const rows = await db.select().from(auditLog).where(eq(auditLog.actorUserId, actor.id));
      expect(new Set(rows.map((row) => row.action))).toEqual(new Set([
        "user.created", "user.updated", "user.pin_reset", "user.deleted"
      ]));
      expect(JSON.stringify(rows)).not.toContain("pinHash");
      expect(JSON.stringify(rows)).not.toContain("2468");
      expect(JSON.stringify(rows)).not.toContain("123456");
    } finally {
      if (targetId) await db.delete(userRows).where(eq(userRows.id, targetId));
      if (actorId) {
        await db.delete(auditLog).where(eq(auditLog.actorUserId, actorId));
        await db.delete(userRows).where(eq(userRows.id, actorId));
      }
      await client.end();
    }
  });
});
