import { and, eq } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { productTiers, products, recipeItems, recipes } from "../db/schema.js";

export type Db = ReturnType<typeof createDb>["db"];

export const canonicalProducts = ["Sandwich", "Chapati", "Pain Coupé", "Umundazi", "Isambusa", "Cake"] as const;

export const canonicalTiers = {
  Sandwich: [{ label: "Standard", priceRwf: "1500" }, { label: "Large", priceRwf: "2000" }],
  Chapati: [{ label: "Standard", priceRwf: "200" }],
  "Pain Coupé": [{ label: "Standard", priceRwf: "1500" }, { label: "Large", priceRwf: "2000" }],
  Umundazi: [{ label: "Standard", priceRwf: "200" }, { label: "Large", priceRwf: "500" }],
  Isambusa: [{ label: "Standard", priceRwf: "700" }],
  Cake: [{ label: "Standard", priceRwf: "300" }, { label: "Large", priceRwf: "500" }]
} as const;

export async function listProducts(db: Db) {
  const rows = await db.select().from(products);
  const legacy = new Set(["Sambusa", "Mandazi", "Bread"]);
  if (rows.length === 0) {
    return canonicalProducts.map((name) => ({ id: 0, name, active: true, actorUserId: null, priceRwf: null }));
  }
  return rows.filter((row) => !legacy.has(row.name)).map((row) => ({
    id: row.id, name: row.name, active: row.active, actorUserId: row.actorUserId, priceRwf: row.priceRwf
  }));
}

export async function getProductDetail(db: Db, id: number) {
  const [product] = await db.select().from(products).where(eq(products.id, id));
  if (!product) throw Object.assign(new Error("Product not found"), { code: "NOT_FOUND", status: 404 });
  const [recipe] = await db.select().from(recipes).where(eq(recipes.productId, id));
  const items = recipe
    ? await db.select().from(recipeItems).where(eq(recipeItems.recipeId, recipe.id))
    : [];
  return {
    ...product,
    overheadCostRwf: recipe?.overheadCostRwf ?? "0",
    ingredients: items.map((item) => ({
      ingredientId: item.ingredientId, qtyBase: item.qtyBase, note: item.note
    }))
  };
}

export async function listTiers(db: Db) {
  const [rows, productRows] = await Promise.all([
    db.select().from(productTiers),
    db.select().from(products)
  ]);
  const productNames = new Map(productRows.map((row) => [row.id, row.name]));
  if (rows.length === 0) return canonicalProducts.flatMap((productName) => {
    const product = canonicalTiers[productName];
    return product.map((tier, index) => ({ id: index + 1, productName, label: tier.label, priceRwf: tier.priceRwf, effectiveDate: null, active: true }));
  });
  return rows
    .filter((row) => row.label !== "Notebook_Ref" && row.label !== "Big" && row.label !== "Small_Amapuhi" && row.label !== "Small")
    .map((row) => ({
      ...row,
      productName: productNames.get(row.productId) ?? null,
      label: row.label === "Big" ? "Large" : row.label === "Small" ? "Standard" : row.label
    }));
}

export async function createTier(db: Db, input: { productId: number; label: "Standard" | "Large"; priceRwf: string; effectiveDate?: string }) {
  const [row] = await db.insert(productTiers).values({
    productId: input.productId,
    label: input.label,
    priceRwf: input.priceRwf,
    effectiveDate: input.effectiveDate
  }).returning();
  if (!row) throw new Error("Tier not created");
  return row;
}

export async function updateTier(db: Db, id: number, input: { label?: "Standard" | "Large"; priceRwf?: string; effectiveDate?: string }) {
  const [current] = await db.select().from(productTiers).where(eq(productTiers.id, id));
  if (!current) {
    const error = Object.assign(new Error("Tier not found"), { code: "NOT_FOUND", status: 404 });
    throw error;
  }
  await db.update(productTiers).set({ active: false }).where(and(eq(productTiers.productId, current.productId), eq(productTiers.label, current.label), eq(productTiers.active, true)));
  const [row] = await db.insert(productTiers).values({
    productId: current.productId,
    label: input.label ?? current.label,
    priceRwf: input.priceRwf ?? current.priceRwf,
    effectiveDate: input.effectiveDate
  }).returning();
  if (!row) throw new Error("Tier not created");
  return row;
}
