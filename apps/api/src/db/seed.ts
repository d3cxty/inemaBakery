import { sql } from "drizzle-orm";
import { resolvePurchaseUnit, unitCost } from "@inema/domain";
import { createDb } from "./client.js";
import { ingredients, products } from "./schema.js";
import { seedIngredients, seedProducts } from "./seedData.js";

async function seed() {
  const { db, client } = createDb();
  try {
    await db.transaction(async (tx) => {
      for (const [name, purchaseUnitType, price, size, packetBase] of seedIngredients) {
        const resolved = resolvePurchaseUnit(purchaseUnitType, { size, packetBase });
        const cost = unitCost(price, resolved.baseQtyPerPurchaseUnit);
        await tx.insert(ingredients).values({
          name, purchaseUnitType, baseUnit: resolved.baseUnit,
          baseQtyPerPurchaseUnit: resolved.baseQtyPerPurchaseUnit.toString(),
          purchasePriceRwf: price, unitCostRwf: cost?.toString()
        }).onConflictDoUpdate({ target: ingredients.name, set: { purchasePriceRwf: sql`excluded.purchase_price_rwf` } });
      }
      for (const name of seedProducts) await tx.insert(products).values({ name }).onConflictDoNothing();
    });
  } finally {
    await client.end();
  }
}

void seed();
