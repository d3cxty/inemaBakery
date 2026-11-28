import { sql } from "drizzle-orm";
import { and, eq, isNull } from "drizzle-orm";
import { resolvePurchaseUnit, unitCost } from "@inema/domain";
import { createDb } from "./client.js";
import { ingredients, products, productTiers, recipeItems, recipeYields, recipes, users } from "./schema.js";
import { hashPin, normalizePhone } from "../services/auth.js";
import {
  seedIngredients,
  seedProducts,
  seedProductTiers,
  seedRecipeItems,
  seedRecipes,
  seedRecipeYields
} from "./seedData.js";

export type SeedDb = ReturnType<typeof createDb>["db"];

export async function seedDatabase(db: SeedDb) {
  await db.transaction(async (tx) => {
      for (const [name, purchaseUnitType, price, size, packetBase, packetShare] of seedIngredients) {
        const resolved = resolvePurchaseUnit(purchaseUnitType, { size, packetBase, packetShare });
        const cost = unitCost(price, resolved.baseQtyPerPurchaseUnit);
        await tx.insert(ingredients).values({
          name, purchaseUnitType, baseUnit: resolved.baseUnit,
          baseQtyPerPurchaseUnit: resolved.baseQtyPerPurchaseUnit.toString(),
          purchasePriceRwf: price, unitCostRwf: cost?.toString()
        }).onConflictDoUpdate({
          target: ingredients.name,
          set: {
            purchaseUnitType,
            baseUnit: resolved.baseUnit,
            baseQtyPerPurchaseUnit: resolved.baseQtyPerPurchaseUnit.toString(),
            purchasePriceRwf: sql`excluded.purchase_price_rwf`,
            unitCostRwf: sql`excluded.unit_cost_rwf`
          }
        });
      }

      for (const name of seedProducts) await tx.insert(products).values({ name }).onConflictDoNothing();

      for (const [productName, label, priceRwf] of seedProductTiers) {
        const [product] = await tx.select({ id: products.id }).from(products).where(eq(products.name, productName));
        if (!product) throw new Error(`Seed product missing: ${productName}`);
        const [existingTier] = await tx.select({ id: productTiers.id }).from(productTiers)
          .where(and(eq(productTiers.productId, product.id), eq(productTiers.label, label)));
        if (!existingTier) {
          await tx.insert(productTiers).values({ productId: product.id, label, priceRwf });
        }
      }

      for (const [productName, name, overheadLabel, overheadCostRwf] of seedRecipes) {
        const [product] = await tx.select({ id: products.id }).from(products).where(eq(products.name, productName));
        if (!product) throw new Error(`Seed product missing: ${productName}`);
        const [existing] = await tx.select({ id: recipes.id }).from(recipes)
          .where(and(eq(recipes.productId, product.id), eq(recipes.name, name)));
        if (existing) {
          await tx.update(recipes).set({ overheadLabel, overheadCostRwf })
            .where(eq(recipes.id, existing.id));
        } else {
          await tx.insert(recipes).values({ productId: product.id, name, overheadLabel, overheadCostRwf });
        }
      }

      for (const item of seedRecipeItems) {
        const [recipe] = await tx.select({ id: recipes.id }).from(recipes).where(eq(recipes.name, item.recipeName));
        const [ingredient] = await tx.select({ id: ingredients.id }).from(ingredients).where(eq(ingredients.name, item.ingredientName));
        if (!recipe || !ingredient) throw new Error(`Seed recipe item missing: ${item.recipeName}/${item.ingredientName}`);
        const noteMatch = item.note === undefined ? isNull(recipeItems.note) : eq(recipeItems.note, item.note);
        const [existingItem] = await tx.select({ id: recipeItems.id }).from(recipeItems)
          .where(and(
            eq(recipeItems.recipeId, recipe.id),
            eq(recipeItems.ingredientId, ingredient.id),
            noteMatch
          ));
        const values = {
          qtyBase: item.qtyBase,
          overrideUnitCostRwf: item.overrideUnitCostRwf
        };
        if (existingItem) {
          await tx.update(recipeItems).set(values).where(eq(recipeItems.id, existingItem.id));
        } else {
          await tx.insert(recipeItems).values({
            recipeId: recipe.id,
            ingredientId: ingredient.id,
            note: item.note,
            ...values
          });
        }
      }

      for (const [recipeName, tierLabel, units] of seedRecipeYields) {
        const [recipe] = await tx.select({ id: recipes.id, productId: recipes.productId }).from(recipes).where(eq(recipes.name, recipeName));
        if (!recipe) throw new Error(`Seed recipe missing: ${recipeName}`);
        const [tier] = await tx.select({ id: productTiers.id }).from(productTiers)
          .where(and(eq(productTiers.productId, recipe.productId), eq(productTiers.label, tierLabel)));
        if (!tier) throw new Error(`Seed tier missing: ${recipeName}/${tierLabel}`);
        await tx.insert(recipeYields).values({ recipeId: recipe.id, tierId: tier.id, units })
          .onConflictDoUpdate({ target: [recipeYields.recipeId, recipeYields.tierId], set: { units } });
      }

      const seedPhone = process.env.SEED_ADMIN_PHONE;
      const seedPin = process.env.SEED_ADMIN_PIN;
      if (seedPhone && seedPin) {
        const phone = normalizePhone(seedPhone);
        const pinHash = await hashPin(seedPin);
        await tx.insert(users).values({ phone, pinHash, role: "admin", active: true })
          .onConflictDoUpdate({
            target: users.phone,
            set: { pinHash, role: "admin", active: true }
          });
      }
  });
}

async function seed() {
  const connectionUrl = process.env.TEST_DATABASE_URL ?? (process.env.NODE_ENV === "test" ? undefined : process.env.DATABASE_URL);
  if (!connectionUrl) throw new Error("TEST_DATABASE_URL or DATABASE_URL is required");
  const { db, client } = createDb(connectionUrl);
  try {
    await seedDatabase(db);
  } finally {
    await client.end();
  }
}

if (process.env.NODE_ENV !== "test") void seed();
