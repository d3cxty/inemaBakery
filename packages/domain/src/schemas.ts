import { z } from "zod";

export const decimalString = z.string().regex(/^-?\d+(\.\d+)?$/);
export const paymentMethodSchema = z.enum(["cash", "momo", "credit"]);

export const phoneSchema = z.string().regex(/^(078\d{7}|\+25078\d{7})$/, "Enter a phone as 078... or +25078...");
export const pinSchema = z.string().regex(/^\d{4,6}$/, "Enter a 4 to 6 digit PIN.");
export const roleSchema = z.enum(["admin", "worker", "alimentation"]);

export const createUserSchema = z.object({
  phone: phoneSchema,
  pin: pinSchema,
  role: roleSchema,
  active: z.boolean().optional()
});

export const updateUserSchema = z.object({
  phone: phoneSchema.optional(),
  role: roleSchema.optional(),
  active: z.boolean().optional()
}).refine((value) => Object.keys(value).length > 0, { message: "At least one user field is required" });

export const resetPinSchema = z.object({ pin: pinSchema });
