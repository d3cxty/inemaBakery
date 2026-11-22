import { describe, expect, it } from "vitest";
import { createUserSchema, phoneSchema, pinSchema, roleSchema, updateUserSchema } from "../src/schemas.js";

describe("user management schemas", () => {
  it("accepts local and international Rwandan phone numbers", () => {
    expect(phoneSchema.safeParse("0788123456").success).toBe(true);
    expect(phoneSchema.safeParse("+250788123456").success).toBe(true);
    expect(phoneSchema.safeParse("123").success).toBe(false);
    expect(phoneSchema.safeParse("07881234567").success).toBe(false);
  });

  it("accepts only 4 to 6 digit PINs", () => {
    expect(pinSchema.safeParse("2468").success).toBe(true);
    expect(pinSchema.safeParse("246810").success).toBe(true);
    expect(pinSchema.safeParse("12").success).toBe(false);
    expect(pinSchema.safeParse("2468107").success).toBe(false);
  });

  it("restricts roles to the three supported accounts", () => {
    expect(roleSchema.safeParse("worker").success).toBe(true);
    expect(roleSchema.safeParse("owner").success).toBe(false);
  });

  it("validates create and update payloads", () => {
    expect(createUserSchema.safeParse({ phone: "0788123456", pin: "2468", role: "admin" }).success).toBe(true);
    expect(createUserSchema.safeParse({ phone: "0788123456", pin: "12", role: "admin" }).success).toBe(false);
    expect(updateUserSchema.safeParse({ role: "worker" }).success).toBe(true);
    expect(updateUserSchema.safeParse({}).success).toBe(false);
  });
});
