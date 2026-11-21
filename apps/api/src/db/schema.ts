import { sql } from "drizzle-orm";
import {
  boolean, check, date, index, integer, numeric, pgEnum, pgTable, serial, timestamp, unique, varchar
} from "drizzle-orm/pg-core";

export const baseUnit = pgEnum("base_unit", ["g", "ml", "pc"]);
export const purchaseUnitType = pgEnum("purchase_unit_type", ["kg", "g", "sack", "packet", "litre", "ml", "piece", "tray"]);
export const movementType = pgEnum("movement_type", ["restock", "production_use", "wastage", "adjustment"]);
export const paymentMethod = pgEnum("payment_method", ["cash", "momo", "credit"]);

export const ingredients = pgTable("ingredients", {
  id: serial("id").primaryKey(), name: varchar("name", { length: 100 }).notNull().unique(),
  baseUnit: baseUnit("base_unit").notNull(), purchaseUnitType: purchaseUnitType("purchase_unit_type").notNull(),
  baseQtyPerPurchaseUnit: numeric("base_qty_per_purchase_unit", { precision: 14, scale: 4 }).notNull(),
  purchasePriceRwf: numeric("purchase_price_rwf", { precision: 14, scale: 2 }),
  unitCostRwf: numeric("unit_cost_rwf", { precision: 14, scale: 6 }),
  currentStock: numeric("current_stock", { precision: 14, scale: 4 }).notNull().default("0"),
  lowStockThreshold: numeric("low_stock_threshold", { precision: 14, scale: 4 }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [check("stock_non_negative", sql`${table.currentStock} >= 0`)]);

export const products = pgTable("products", {
  id: serial("id").primaryKey(), name: varchar("name", { length: 100 }).notNull().unique(),
  active: boolean("active").notNull().default(true)
});
export const productTiers = pgTable("product_tiers", {
  id: serial("id").primaryKey(), productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  label: varchar("label", { length: 60 }).notNull(), priceRwf: numeric("price_rwf", { precision: 12, scale: 2 }).notNull()
}, (table) => [unique().on(table.productId, table.label)]);
export const recipes = pgTable("recipes", {
  id: serial("id").primaryKey(), productId: integer("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 120 }).notNull(), overheadLabel: varchar("overhead_label", { length: 30 }),
  overheadCostRwf: numeric("overhead_cost_rwf", { precision: 12, scale: 2 }).notNull().default("0")
});
export const recipeYields = pgTable("recipe_yields", {
  id: serial("id").primaryKey(), recipeId: integer("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  tierId: integer("tier_id").notNull().references(() => productTiers.id, { onDelete: "restrict" }), units: integer("units").notNull()
}, (table) => [unique().on(table.recipeId, table.tierId)]);
export const recipeItems = pgTable("recipe_items", {
  id: serial("id").primaryKey(), recipeId: integer("recipe_id").notNull().references(() => recipes.id, { onDelete: "cascade" }),
  ingredientId: integer("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "restrict" }),
  qtyBase: numeric("qty_base", { precision: 14, scale: 4 }).notNull(),
  overrideUnitCostRwf: numeric("override_unit_cost_rwf", { precision: 14, scale: 6 }), note: varchar("note", { length: 200 })
}, (table) => [unique().on(table.recipeId, table.ingredientId)]);
export const productionBatches = pgTable("production_batches", {
  id: serial("id").primaryKey(), batchDate: date("batch_date").notNull(),
  recipeId: integer("recipe_id").notNull().references(() => recipes.id, { onDelete: "restrict" }),
  productId: integer("product_id").notNull().references(() => products.id, { onDelete: "restrict" }),
  ingredientCostRwf: numeric("ingredient_cost_rwf", { precision: 14, scale: 2 }).notNull(),
  overheadCostRwf: numeric("overhead_cost_rwf", { precision: 12, scale: 2 }).notNull().default("0"),
  totalProductionCostRwf: numeric("total_production_cost_rwf", { precision: 14, scale: 2 }).notNull(),
  costComplete: boolean("cost_complete").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [index("pb_date_idx").on(table.batchDate)]);
export const productionBatchOutputs = pgTable("production_batch_outputs", {
  id: serial("id").primaryKey(), batchId: integer("batch_id").notNull().references(() => productionBatches.id, { onDelete: "cascade" }),
  tierId: integer("tier_id").notNull().references(() => productTiers.id, { onDelete: "restrict" }), units: integer("units").notNull()
}, (table) => [unique().on(table.batchId, table.tierId)]);
export const stockMovements = pgTable("stock_movements", {
  id: serial("id").primaryKey(), ingredientId: integer("ingredient_id").notNull().references(() => ingredients.id, { onDelete: "restrict" }),
  movementType: movementType("movement_type").notNull(), qtyDelta: numeric("qty_delta", { precision: 14, scale: 4 }).notNull(),
  unitCostAtMoveRwf: numeric("unit_cost_at_move_rwf", { precision: 14, scale: 6 }), totalCostRwf: numeric("total_cost_rwf", { precision: 14, scale: 2 }),
  referenceType: varchar("reference_type", { length: 30 }), referenceId: integer("reference_id"), note: varchar("note", { length: 200 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [index("sm_ing_date_idx").on(table.ingredientId, table.createdAt)]);
export const sales = pgTable("sales", {
  id: serial("id").primaryKey(), saleDate: date("sale_date").notNull(),
  tierId: integer("tier_id").notNull().references(() => productTiers.id, { onDelete: "restrict" }),
  unitsSold: integer("units_sold").notNull(), unitPriceRwf: numeric("unit_price_rwf", { precision: 12, scale: 2 }).notNull(),
  totalRevenueRwf: numeric("total_revenue_rwf", { precision: 14, scale: 2 }).notNull(),
  paymentMethod: paymentMethod("payment_method").notNull().default("cash"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index("sales_date_idx").on(table.saleDate),
  check("units_non_negative", sql`${table.unitsSold} >= 0`),
  check("revenue_matches", sql`${table.totalRevenueRwf} = ${table.unitsSold} * ${table.unitPriceRwf}`)
]);
export const settings = pgTable("settings", {
  key: varchar("key", { length: 80 }).primaryKey(),
  value: varchar("value", { length: 200 })
});
