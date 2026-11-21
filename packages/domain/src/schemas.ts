import { z } from "zod";

export const decimalString = z.string().regex(/^-?\d+(\.\d+)?$/);
export const paymentMethodSchema = z.enum(["cash", "momo", "credit"]);
