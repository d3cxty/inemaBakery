import { sql } from "drizzle-orm";
import {
  boolean, check, date, index, integer, jsonb, numeric, pgEnum, pgTable, serial, timestamp, unique, varchar
} from "drizzle-orm/pg-core";

export const baseUnit = pgEnum("base_unit", ["gram", "piece", "fraction", "flat"]);
export const role = pgEnum("role", ["admin", "worker", "alimentation"]);
export const purchaseUnitType = pgEnum("purchase_unit_type", ["kg", "g", "sack", "packet", "carton", "litre", "ml", "piece", "tray"]);
export const movementType = pgEnum("movement_type", ["restock", "production_use", "wastage", "adjustment"]);
export const paymentMethod = pgEnum("payment_method", ["cash", "momo", "credit"]);
export const productionRequestStatus = pgEnum("production_request_status", ["pending", "in_progress", "fulfilled", "cancelled"]);
export const shopTransferStatus = pgEnum("shop_transfer_status", ["pending", "confirmed"]);
export const batchMode = pgEnum("batch_mode", ["default", "override", "custom", "reverse"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  phone: varchar("phone", { length: 20 }).notNull().unique(),
  pinHash: varchar("pin_hash", { length: 255 }).notNull(),
  role: role("role").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const ingredients = pgTable("ingredients", {
  id: serial("id").primaryKey(), name: varchar("name", { length: 100 }).notNull().unique(),
  baseUnit: baseUnit("base_unit").notNull(), purchaseUnitType: purchaseUnitType("purchase_unit_type").notNull(),
  baseQtyPerPurchaseUnit: numeric("base_qty_per_purchase_unit", { precision: 14, scale: 4 }).notNull(),
  purchasePriceRwf: numeric("purchase_price_rwf", { precision: 14, scale: 2 }),
  unitCostRwf: numeric("unit_cost_rwf", { precision: 14, scale: 6 }),
  currentStock: numeric("current_stock", { precision: 14, scale: 4 }).notNull().default("0"),
  lowStockThreshold: numeric("low_stock_threshold", { precision: 14, scale: 4 }),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});

export const products = pgTable("products", {
  id: serial("id").primaryKey(), name: varchar("name", { length: 100 }).notNull().unique(),
  priceRwf: numeric("price_rwf", { precision: 12, scale: 2 }),
  active: boolean("active").notNull().default(true),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
});
export const productTiers = pgTable("product_tiers", {
  id: serial("id").primaryKey(), productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 60 }).notNull(), priceRwf: numeric("price_rwf", { precision: 12, scale: 2 }),
  effectiveDate: date("effective_date").notNull().default(sql`CURRENT_DATE`),
  active: boolean("active").notNull().default(true),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
}, (table) => [unique().on(table.productId, table.label, table.effectiveDate)]);
export const recipes = pgTable("recipes", {
  id: serial("id").primaryKey(), productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 120 }).notNull(), overheadLabel: varchar("overhead_label", { length: 30 }),
  overheadCostRwf: numeric("overhead_cost_rwf", { precision: 12, scale: 2 }).notNull().default("0"),
  baseRecipeUnits: integer("base_recipe_units").notNull().default(0),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
});
export const recipeYields = pgTable("recipe_yields", {
  id: serial("id").primaryKey(), recipeId: integer("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  tierId: integer("tier_id").notNull().references(() => productTiers.id, { onDelete: "restrict" }), units: integer("units").notNull(),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
}, (table) => [unique().on(table.recipeId, table.tierId)]);
export const recipeItems = pgTable("recipe_items", {
  id: serial("id").primaryKey(), recipeId: integer("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  ingredientId: integer("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "restrict" }),
  qtyBase: numeric("qty_base", { precision: 14, scale: 4 }).notNull(),
  overrideUnitCostRwf: numeric("override_unit_cost_rwf", { precision: 14, scale: 6 }), note: varchar("note", { length: 200 }),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
}, (table) => [unique().on(table.recipeId, table.ingredientId, table.note)]);
export const batchTemplates = pgTable("batch_templates", {
  id: serial("id").primaryKey(), name: varchar("name", { length: 100 }).notNull().unique(),
  overheadCostRwf: numeric("overhead_cost_rwf", { precision: 12, scale: 2 }).notNull().default("0"),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
});
export const batchTemplateItems = pgTable("batch_template_items", {
  id: serial("id").primaryKey(), templateId: integer("template_id").notNull().references(() => batchTemplates.id, { onDelete: "cascade" }),
  ingredientId: integer("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "restrict" }),
  qtyBase: numeric("qty_base", { precision: 14, scale: 4 }).notNull(),
  note: varchar("note", { length: 200 }),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
}, (table) => [unique().on(table.templateId, table.ingredientId)]);
export const batchTemplateOutputs = pgTable("batch_template_outputs", {
  id: serial("id").primaryKey(), templateId: integer("template_id").notNull().references(() => batchTemplates.id, { onDelete: "cascade" }),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  units: integer("units").notNull(),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
}, (table) => [unique().on(table.templateId, table.productId)]);
export const productionBatches = pgTable("production_batches", {
  id: serial("id").primaryKey(), batchDate: date("batch_date").notNull(),
  recipeId: integer("recipe_id").references(() => recipes.id, { onDelete: "restrict" }),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  mode: batchMode("mode").notNull().default("default"),
  ingredientCostRwf: numeric("ingredient_cost_rwf", { precision: 14, scale: 2 }).notNull(),
  overheadCostRwf: numeric("overhead_cost_rwf", { precision: 12, scale: 2 }).notNull().default("0"),
  totalProductionCostRwf: numeric("total_production_cost_rwf", { precision: 14, scale: 2 }).notNull(),
  costComplete: boolean("cost_complete").notNull().default(true),
  saleTierId: integer("sale_tier_id").references(() => productTiers.id, { onDelete: "restrict" }),
  salePriceRwf: numeric("sale_price_rwf", { precision: 12, scale: 2 }),
  saleUnits: integer("sale_units"),
  profitRwf: numeric("profit_rwf", { precision: 14, scale: 2 }),
  expectedSaleRwf: numeric("expected_sale_rwf", { precision: 14, scale: 2 }),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [index("pb_date_idx").on(table.batchDate)]);
export const productionBatchItems = pgTable("production_batch_items", {
  id: serial("id").primaryKey(), batchId: integer("batch_id").notNull().references(() => productionBatches.id, { onDelete: "cascade" }),
  ingredientId: integer("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "restrict" }),
  qtyBase: numeric("qty_base", { precision: 14, scale: 4 }).notNull(),
  unitCostRwfSnapshot: numeric("unit_cost_rwf_snapshot", { precision: 14, scale: 6 }),
  lineCostRwfSnapshot: numeric("line_cost_rwf_snapshot", { precision: 14, scale: 2 }),
  overrideUnitCostRwfSnapshot: numeric("override_unit_cost_rwf_snapshot", { precision: 14, scale: 6 }),
  note: varchar("note", { length: 200 }),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
}, (table) => [unique().on(table.batchId, table.ingredientId)]);
export const productionBatchOutputs = pgTable("production_batch_outputs", {
  id: serial("id").primaryKey(), batchId: integer("batch_id").notNull().references(() => productionBatches.id, { onDelete: "cascade" }),
  tierId: integer("tier_id").references(() => productTiers.id, { onDelete: "restrict" }),
  productId: integer("product_id").references(() => products.id, { onDelete: "restrict" }),
  priceRwfSnapshot: numeric("price_rwf_snapshot", { precision: 12, scale: 2 }),
  units: integer("units").notNull(),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
}, (table) => [unique().on(table.batchId, table.tierId), unique().on(table.batchId, table.productId)]);
export const productionRequests = pgTable("production_requests", {
  id: serial("id").primaryKey(), productId: integer("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  tierId: integer("tier_id").notNull().references(() => productTiers.id, { onDelete: "restrict" }),
  quantity: integer("quantity").notNull(), notes: varchar("notes", { length: 500 }),
  status: productionRequestStatus("status").notNull().default("pending"),
  requestedByUserId: integer("requested_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  fulfilledByBatchId: integer("fulfilled_by_batch_id").references(() => productionBatches.id, { onDelete: "restrict" }),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});
export const shopTransfers = pgTable("shop_transfers", {
  id: serial("id").primaryKey(), batchId: integer("batch_id").notNull().references(() => productionBatches.id, { onDelete: "restrict" }),
  productionRequestId: integer("production_request_id").references(() => productionRequests.id, { onDelete: "restrict" }),
  tierId: integer("tier_id").notNull().references(() => productTiers.id, { onDelete: "restrict" }),
  productId: integer("product_id").references(() => products.id, { onDelete: "restrict" }),
  unitsSent: integer("units_sent").notNull(), status: shopTransferStatus("status").notNull().default("pending"),
  sentByUserId: integer("sent_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  confirmedByUserId: integer("confirmed_by_user_id").references(() => users.id, { onDelete: "restrict" }),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
});
export const shopStock = pgTable("shop_stock", {
  id: serial("id").primaryKey(), productId: integer("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  tierId: integer("tier_id").notNull().references(() => productTiers.id, { onDelete: "restrict" }),
  unitsAvailable: integer("units_available").notNull().default(0),
  unitsSold: integer("units_sold").notNull().default(0),
  unsoldUnits: integer("unsold_units").notNull().default(0),
  wastedUnits: integer("wasted_units").notNull().default(0),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [unique().on(table.productId, table.tierId)]);
export const stockMovements = pgTable("stock_movements", {
  id: serial("id").primaryKey(), ingredientId: integer("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "restrict" }),
  movementType: movementType("movement_type").notNull(), qtyDelta: numeric("qty_delta", { precision: 14, scale: 4 }).notNull(),
  unitCostAtMoveRwf: numeric("unit_cost_at_move_rwf", { precision: 14, scale: 6 }), totalCostRwf: numeric("total_cost_rwf", { precision: 14, scale: 2 }),
  referenceType: varchar("reference_type", { length: 30 }), referenceId: integer("reference_id"), note: varchar("note", { length: 200 }),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [index("sm_ing_date_idx").on(table.ingredientId, table.createdAt)]);
export const sales = pgTable("sales", {
  id: serial("id").primaryKey(), saleDate: date("sale_date").notNull(),
  tierId: integer("tier_id").notNull().references(() => productTiers.id, { onDelete: "restrict" }),
  productId: integer("product_id").references(() => products.id, { onDelete: "restrict" }),
  unitsSold: integer("units_sold").notNull(), unitPriceRwf: numeric("unit_price_rwf", { precision: 12, scale: 2 }).notNull(),
  totalRevenueRwf: numeric("total_revenue_rwf", { precision: 14, scale: 2 }).notNull(),
  paymentMethod: paymentMethod("payment_method").notNull().default("cash"),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index("sales_date_idx").on(table.saleDate),
  check("units_non_negative", sql`${table.unitsSold} >= 0`),
  check("revenue_matches", sql`${table.totalRevenueRwf} = ${table.unitsSold} * ${table.unitPriceRwf}`)
]);
export const shopReconciliations = pgTable("shop_reconciliations", {
  id: serial("id").primaryKey(), reconciliationDate: date("reconciliation_date").notNull(),
  countedCashRwf: numeric("counted_cash_rwf", { precision: 14, scale: 2 }).notNull(),
  countedMomoRwf: numeric("counted_momo_rwf", { precision: 14, scale: 2 }).notNull(),
  expectedRwf: numeric("expected_rwf", { precision: 14, scale: 2 }).notNull(),
  varianceRwf: numeric("variance_rwf", { precision: 14, scale: 2 }).notNull(),
  reason: varchar("reason", { length: 500 }),
  signedOffByUserId: integer("signed_off_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [unique().on(table.reconciliationDate)]);
export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(), actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" }),
  action: varchar("action", { length: 80 }).notNull(), entityType: varchar("entity_type", { length: 80 }).notNull(),
  entityId: integer("entity_id"), details: jsonb("details"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [index("audit_created_idx").on(table.createdAt)]);
export const settings = pgTable("settings", {
  key: varchar("key", { length: 80 }).primaryKey(),
  value: varchar("value", { length: 200 }),
  actorUserId: integer("actor_user_id").references(() => users.id, { onDelete: "restrict" })
});
