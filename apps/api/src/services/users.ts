import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { auditLog, users } from "../db/schema.js";
import { hashPin, normalizePhone, type Role } from "./auth.js";

type Db = ReturnType<typeof createDb>["db"];
type UserRow = typeof users.$inferSelect;

export type PublicUserRecord = {
  id: number;
  phone: string;
  role: Role;
  active: boolean;
  createdAt: string;
};

export type CreateUserInput = { phone: string; pin: string; role: Role; active?: boolean };
export type UpdateUserInput = { phone?: string; role?: Role; active?: boolean };

type MutationGuard = {
  target: { id: number; role: Role; active: boolean };
  actorId: number;
  activeAdminCount: number;
  change: { kind: "delete" } | { kind: "update"; role?: Role; active?: boolean };
};

function failure(message: string, code: "CONFLICT" | "NOT_FOUND" = "CONFLICT"): never {
  throw Object.assign(new Error(message), { code, status: code === "CONFLICT" ? 409 : 404 });
}

export function toPublicUser(row: Pick<UserRow, "id" | "phone" | "role" | "active" | "createdAt">): PublicUserRecord {
  return {
    id: row.id,
    phone: row.phone,
    role: row.role,
    active: row.active,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt
  };
}

export function userMutationError({ target, actorId, activeAdminCount, change }: MutationGuard): string | null {
  if (change.kind === "delete" && target.id === actorId) return "You cannot delete your own account.";
  const lastActiveAdmin = target.role === "admin" && target.active && activeAdminCount <= 1;
  if (!lastActiveAdmin) return null;
  if (change.kind === "delete") return "At least one active admin must remain.";
  if (change.role === undefined && change.active === undefined) return null;
  const stillActiveAdmin = (change.role ?? target.role) === "admin" && (change.active ?? target.active) === true;
  return stillActiveAdmin ? null : "At least one active admin must remain.";
}

export function isForeignKeyViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "23503";
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: unknown }).code === "23505";
}

async function lockActiveAdmins(tx: Pick<Db, "select">): Promise<void> {
  await tx.select({ id: users.id }).from(users)
    .where(and(eq(users.role, "admin"), eq(users.active, true)))
    .for("update");
}

async function countActiveAdmins(db: Pick<Db, "select">): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)::int` }).from(users)
    .where(and(eq(users.role, "admin"), eq(users.active, true)));
  return Number(row?.count ?? 0);
}

export async function listUsers(db: Db): Promise<PublicUserRecord[]> {
  const rows = await db.select({
    id: users.id, phone: users.phone, role: users.role, active: users.active, createdAt: users.createdAt
  }).from(users).orderBy(asc(users.id));
  return rows.map(toPublicUser);
}

export async function createUser(db: Db, input: CreateUserInput, actorUserId: number): Promise<PublicUserRecord> {
  const phone = normalizePhone(input.phone);
  const pinHash = await hashPin(input.pin);
  try {
    return await db.transaction(async (tx) => {
      const [created] = await tx.insert(users).values({
        phone, pinHash, role: input.role, active: input.active ?? true
      }).returning({
        id: users.id, phone: users.phone, role: users.role, active: users.active, createdAt: users.createdAt
      });
      await tx.insert(auditLog).values({
        actorUserId, action: "user.created", entityType: "user", entityId: created.id,
        details: { phone, role: created.role, active: created.active }
      });
      return toPublicUser(created);
    });
  } catch (error) {
    if (isUniqueViolation(error)) failure("A user with this phone already exists.");
    throw error;
  }
}

export async function updateUser(db: Db, id: number, input: UpdateUserInput, actorUserId: number): Promise<PublicUserRecord> {
  try {
    return await db.transaction(async (tx) => {
      const [target] = await tx.select().from(users).where(eq(users.id, id));
      if (!target) failure("User not found", "NOT_FOUND");
      await lockActiveAdmins(tx);
      const nextPhone = input.phone === undefined ? undefined : normalizePhone(input.phone);
      const guard = userMutationError({
        target: { id: target.id, role: target.role, active: target.active },
        actorId: actorUserId,
        activeAdminCount: await countActiveAdmins(tx),
        change: { kind: "update", ...input }
      });
      if (guard) failure(guard);
      const [updated] = await tx.update(users).set({
        ...(nextPhone === undefined ? {} : { phone: nextPhone }),
        ...(input.role === undefined ? {} : { role: input.role }),
        ...(input.active === undefined ? {} : { active: input.active }),
        updatedAt: new Date()
      }).where(eq(users.id, id)).returning({
        id: users.id, phone: users.phone, role: users.role, active: users.active, createdAt: users.createdAt
      });
      await tx.insert(auditLog).values({
        actorUserId, action: "user.updated", entityType: "user", entityId: id,
        details: { ...(nextPhone === undefined ? {} : { phone: nextPhone }), ...(input.role === undefined ? {} : { role: input.role }), ...(input.active === undefined ? {} : { active: input.active }) }
      });
      return toPublicUser(updated);
    });
  } catch (error) {
    if (isUniqueViolation(error)) failure("A user with this phone already exists.");
    throw error;
  }
}

export async function deleteUser(db: Db, id: number, actorUserId: number): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      const [target] = await tx.select().from(users).where(eq(users.id, id));
      if (!target) failure("User not found", "NOT_FOUND");
      await lockActiveAdmins(tx);
      const guard = userMutationError({
        target: { id: target.id, role: target.role, active: target.active },
        actorId: actorUserId,
        activeAdminCount: await countActiveAdmins(tx),
        change: { kind: "delete" }
      });
      if (guard) failure(guard);
      await tx.delete(users).where(eq(users.id, id));
      await tx.insert(auditLog).values({
        actorUserId, action: "user.deleted", entityType: "user", entityId: id, details: { phone: target.phone }
      });
    });
  } catch (error) {
    if (isForeignKeyViolation(error)) failure("This user is referenced by other records. Deactivate the account instead.");
    throw error;
  }
}

export async function resetPin(db: Db, id: number, pin: string, actorUserId: number): Promise<void> {
  const pinHash = await hashPin(pin);
  await db.transaction(async (tx) => {
    const [target] = await tx.select({ id: users.id }).from(users).where(eq(users.id, id));
    if (!target) failure("User not found", "NOT_FOUND");
    await tx.update(users).set({ pinHash, updatedAt: new Date() }).where(eq(users.id, id));
    await tx.insert(auditLog).values({
      actorUserId, action: "user.pin_reset", entityType: "user", entityId: id, details: {}
    });
  });
}

export async function listAudit(db: Db) {
  return db.select().from(auditLog).orderBy(desc(auditLog.createdAt));
}
