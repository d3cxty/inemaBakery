import { Decimal } from "decimal.js";
import { z } from "zod";

export const decimalString = z.string().regex(/^-?\d+(\.\d+)?$/);
export const paymentMethodSchema = z.enum(["cash", "momo", "credit"]);

export const phoneSchema = z.string().regex(/^(0(?:78|79)\d{7}|\+250(?:78|79)\d{7})$/, "Enter a phone as 078.../079... or +25078.../+25079...");
export const pinSchema = z.string().regex(/^\d{4,6}$/, "Enter a 4 to 6 digit PIN.");
export const roleSchema = z.enum(["admin", "worker", "alimentation"]);

export const productWriteFields = z.object({
  name: z.string().trim().min(1).max(100),
  active: z.boolean().optional(),
  priceRwf: z.string().regex(/^\d+(\.\d{1,2})?$/).nullable().optional(),
  overheadCostRwf: decimalString.optional(),
  ingredients: z.array(z.object({
    ingredientId: z.number().int().positive(),
    qtyBase: decimalString,
    note: z.string().max(200).optional()
  })).optional()
});
export const batchTemplateWriteSchema = z.object({
  name: z.string().trim().min(1).max(100),
  overheadCostRwf: decimalString.optional(),
  lines: z.array(z.object({
    ingredientId: z.number().int().positive(),
    qtyBase: decimalString,
    note: z.string().max(200).optional()
  })),
  outputs: z.array(z.object({
    productId: z.number().int().positive(),
    units: z.number().int().positive()
  })).min(1)
});

export const productionRequestWriteSchema = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().int().positive(),
  notes: z.string().max(500).nullable().optional()
}).strict();

export const shopTransferWriteSchema = z.object({
  batchId: z.number().int().positive(),
  productionRequestId: z.number().int().positive().nullable().optional(),
  productId: z.number().int().positive(),
  unitsSent: z.number().int().positive()
}).strict();

export const shopSaleRowSchema = z.object({
  productId: z.number().int().positive(),
  unitsSold: z.number().int().nonnegative(),
  paymentMethod: paymentMethodSchema
}).strict();

export const shopEndOfDayRowSchema = z.object({
  productId: z.number().int().positive(),
  unsoldUnits: z.number().int().nonnegative().optional(),
  leftoverUnits: z.number().int().nonnegative().optional(),
  wastageUnits: z.number().int().nonnegative().optional()
}).strict();

export const productCreateSchema = productWriteFields;
export const productUpdateSchema = productWriteFields.partial()
  .refine((body) => Object.keys(body).length > 0, { message: "At least one product field is required" });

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

export const purchaseUnitTypeSchema = z.enum(["kg", "g", "sack", "packet", "carton", "litre", "ml", "piece", "tray"]);
export const ingredientWriteFields = z.object({
  name: z.string().trim().min(1).max(100),
  purchaseUnitType: purchaseUnitTypeSchema,
  size: decimalString.optional(),
  packetBase: z.enum(["g", "ml", "pc", "fraction", "flat"]).optional(),
  packetShare: decimalString.optional(),
  purchasePriceRwf: decimalString.optional(),
  lowStockThreshold: decimalString.optional(),
  startingStock: decimalString.optional()
});

type IngredientWriteFields = z.infer<typeof ingredientWriteFields>;

function refineIngredientWrite(value: Partial<IngredientWriteFields>, context: z.RefinementCtx) {
  const positive = (field: "size" | "packetShare", raw: string | undefined) => {
    if (raw !== undefined && !new Decimal(raw).gt(0)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: `${field} must be greater than zero` });
    }
  };
  positive("size", value.size);
  positive("packetShare", value.packetShare);
  if (["sack", "carton", "tray"].includes(value.purchaseUnitType ?? "") && value.size === undefined) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["size"], message: "This purchase unit needs a size" });
  }
  if (value.purchaseUnitType === "packet") {
    if (value.packetBase === undefined) context.addIssue({ code: z.ZodIssueCode.custom, path: ["packetBase"], message: "A packet needs its contents unit" });
    if (value.size === undefined && value.packetShare === undefined) context.addIssue({ code: z.ZodIssueCode.custom, path: ["size"], message: "A packet needs a size or share" });
    if (value.size !== undefined && value.packetShare !== undefined) context.addIssue({ code: z.ZodIssueCode.custom, path: ["packetShare"], message: "Use a size or a share, not both" });
  } else if (value.packetBase !== undefined || value.packetShare !== undefined) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["packetBase"], message: "Packet fields require a packet purchase unit" });
  }
}

export const ingredientWriteSchema = ingredientWriteFields.superRefine(refineIngredientWrite);
export const ingredientUpdateSchema = ingredientWriteFields.omit({ startingStock: true }).partial()
  .refine((value) => Object.keys(value).length > 0, { message: "At least one ingredient field is required" })
  .superRefine((value, context) => {
    refineIngredientWrite(value, context);
    if ((value.size !== undefined || value.packetBase !== undefined || value.packetShare !== undefined) && value.purchaseUnitType === undefined) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ["purchaseUnitType"], message: "Purchase unit is required with conversion fields" });
    }
  });
