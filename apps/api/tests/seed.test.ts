import postgres from "postgres";
import { Decimal } from "decimal.js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createDb } from "../src/db/client.js";
import { seedDatabase } from "../src/db/seed.js";
import {
  goldenBatchTotals,
  goldenCost,
  goldenRevenue,
  seedProductTiers,
  seedRecipeItems,
  seedRecipes,
  seedRecipeYields
} from "../src/db/seedData.js";

const testUrl = process.env.TEST_DATABASE_URL;

describe("seed golden expectations", () => {
  it("defines the complete product, recipe, item, and yield fixtures", () => {
    expect(seedProductTiers).toHaveLength(10);
    expect(seedRecipes).toHaveLength(6);
    expect(seedRecipeItems).toHaveLength(41);
    expect(seedRecipeYields).toHaveLength(8);

    const sandwichIfarini = seedRecipeItems.find(
      (item) => item.recipeName === "Sandwich" && item.ingredientName === "Ifarini"
    );
    expect(sandwichIfarini?.overrideUnitCostRwf).toBe("1.32");
    expect(sandwichIfarini?.note).toBeUndefined();

    const umundaziSugar = seedRecipeItems.filter(
      (item) => item.recipeName === "Umundazi" && item.ingredientName === "Isukari"
    );
    expect(umundaziSugar.map((item) => item.qtyBase)).toEqual(["20", "800"]);
  });

  it("matches the six recipe totals and revenue", () => {
    const total = goldenBatchTotals.reduce((sum, value) => sum.plus(value), new Decimal(0));
    expect(total.toString()).toBe(goldenCost.toString());
    expect(goldenRevenue.toString()).toBe("127500");
    expect(goldenRevenue.minus(goldenCost).toString()).toBe("61165.05");
  });
});

describe.skipIf(!testUrl)("Task 11 database seed", () => {
  it("is idempotent, canonical, and contains no demo batches or sales", async () => {
    if (!testUrl) throw new Error("TEST_DATABASE_URL is required");

    const previousPhone = process.env.SEED_ADMIN_PHONE;
    const previousPin = process.env.SEED_ADMIN_PIN;
    process.env.SEED_ADMIN_PHONE = "0781234567";
    process.env.SEED_ADMIN_PIN = "123456";

    const { db, client } = createDb(testUrl);
    const sql = postgres(testUrl);
    try {
      await migrate(db, { migrationsFolder: fileURLToPath(new URL("../src/db/migrations", import.meta.url)) });
      await sql`TRUNCATE TABLE "audit_log", "production_batch_items", "production_batch_outputs", "production_batches", "production_requests", "sales", "shop_reconciliations", "shop_stock", "shop_transfers", "stock_movements", "recipe_items", "recipe_yields", "recipes", "product_tiers", "products", "ingredients", "users" RESTART IDENTITY CASCADE`;

      await seedDatabase(db);
      await seedDatabase(db);

      const countTable = async (table: string) => {
        const safeNames: Record<string, string> = {
          ingredients: "ingredients", products: "products", product_tiers: "product_tiers",
          recipes: "recipes", recipe_items: "recipe_items", recipe_yields: "recipe_yields",
          users: "users", production_batches: "production_batches", sales: "sales",
          stock_movements: "stock_movements"
        };
        const tableName = safeNames[table];
        if (!tableName) throw new Error(`Unknown test table: ${table}`);
        const [row] = await sql<{ count: number }[]>`SELECT COUNT(*)::int AS count FROM ${sql(tableName)}`;
        return row.count;
      };

      expect(await countTable("ingredients")).toBe(15);
      expect(await countTable("products")).toBe(6);
      expect(await countTable("product_tiers")).toBe(10);
      expect(await countTable("recipes")).toBe(6);
      expect(await countTable("recipe_items")).toBe(41);
      expect(await countTable("recipe_yields")).toBe(8);
      expect(await countTable("users")).toBe(1);
      expect(await countTable("production_batches")).toBe(0);
      expect(await countTable("sales")).toBe(0);
      expect(await countTable("stock_movements")).toBe(0);

      const [admin] = await sql<{ phone: string; role: string; pin_hash: string }[]>`
        SELECT "phone", "role", "pin_hash" FROM "users"
      `;
      expect(admin.phone).toBe("0781234567");
      expect(admin.role).toBe("admin");
      expect(admin.pin_hash).toMatch(/^scrypt\$/);

      const sugarLines = await sql<{ qty_base: string }[]>`
        SELECT ri."qty_base"::text AS qty_base
        FROM "recipe_items" ri
        JOIN "recipes" r ON r."id" = ri."recipe_id"
        JOIN "ingredients" i ON i."id" = ri."ingredient_id"
        WHERE r."name" = 'Umundazi' AND i."name" = 'Isukari'
        ORDER BY ri."qty_base"::numeric
      `;
      expect(sugarLines.map((row) => row.qty_base)).toEqual(["20.0000", "800.0000"]);

      const tcco = await sql<{ base_unit: string; qty_per_unit: string }[]>`
        SELECT "base_unit", "base_qty_per_purchase_unit"::text AS qty_per_unit
        FROM "ingredients" WHERE "name" IN ('Tocco', 'Beef Masala') ORDER BY "name"
      `;
      expect(tcco).toHaveLength(2);
      expect(tcco.every((row) => row.base_unit === "fraction" && row.qty_per_unit === "0.1000")).toBe(true);
    } finally {
      await sql.end();
      await client.end();
      if (previousPhone === undefined) delete process.env.SEED_ADMIN_PHONE;
      else process.env.SEED_ADMIN_PHONE = previousPhone;
      if (previousPin === undefined) delete process.env.SEED_ADMIN_PIN;
      else process.env.SEED_ADMIN_PIN = previousPin;
    }
  });
});
