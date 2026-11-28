import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { createDb } from "../db/client.js";
import { users } from "../db/schema.js";

export type Role = "admin" | "worker" | "alimentation";
export type PublicUser = { id: number; phone: string; role: Role; active: boolean };
export type LoginResult = { token: string; user: PublicUser };
export type Login = (phone: string, pin: string) => Promise<LoginResult>;

type Db = ReturnType<typeof createDb>["db"];

export function normalizePhone(phone: string): string {
  const compact = phone.trim().replace(/[\s-]/g, "");
  if (compact.startsWith("+250")) return `0${compact.slice(4)}`;
  return compact;
}

function validPhone(phone: string): boolean {
  return /^0(?:78|79)\d{7}$/.test(phone);
}

export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const hash = await new Promise<Buffer>((resolve, reject) => {
    scrypt(pin, salt, 64, (error, derivedKey) => error ? reject(error) : resolve(derivedKey));
  });
  return `scrypt$${salt}$${hash.toString("hex")}`;
}

export async function verifyPin(pin: string, encodedHash: string): Promise<boolean> {
  const parts = encodedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const [expected, actual] = await Promise.all([
    Promise.resolve(Buffer.from(expectedHex, "hex")),
    new Promise<Buffer>((resolve, reject) => {
      scrypt(pin, salt, 64, (error, derivedKey) => error ? reject(error) : resolve(derivedKey));
    })
  ]);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function loginWithDb(db: Db, phone: string, pin: string): Promise<LoginResult> {
  const canonical = normalizePhone(phone);
    if (!validPhone(canonical)) throw Object.assign(new Error("Malformed phone number"), { code: "VALIDATION_ERROR", status: 400 });

    const [row] = await db.select({ id: users.id, phone: users.phone, pinHash: users.pinHash, role: users.role, active: users.active }).from(users).where(eq(users.phone, canonical)).limit(1);
    if (!row || !(await verifyPin(pin, row.pinHash))) throw Object.assign(new Error("Wrong phone or PIN"), { code: "UNAUTHENTICATED", status: 401 });
    if (!row.active) throw Object.assign(new Error("Account is inactive"), { code: "FORBIDDEN", status: 403 });

    const user: PublicUser = { id: row.id, phone: row.phone, role: row.role, active: row.active };
    return { token: JSON.stringify(user), user };
}

export async function loadPublicUserById(db: Db, id: number): Promise<PublicUser | undefined> {
  const [row] = await db.select({ id: users.id, phone: users.phone, role: users.role, active: users.active })
    .from(users).where(eq(users.id, id)).limit(1);
  return row ? { id: row.id, phone: row.phone, role: row.role, active: row.active } : undefined;
}

export function dbLogin(db: Db): Login {
  return (phone: string, pin: string) => loginWithDb(db, phone, pin);
}

export async function login(phone: string, pin: string): Promise<LoginResult> {
  if (!process.env.DATABASE_URL) throw Object.assign(new Error("Authentication unavailable"), { code: "UNAUTHENTICATED", status: 401 });
  return loginWithDb(createDb().db, phone, pin);
}
