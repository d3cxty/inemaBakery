import postgres from "postgres";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb } from "../src/db/client.js";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const testUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testUrl)("Task 2 schema migration", () => {
  it("creates the new workflow schema and preserves append-only stock movements", async () => {
    if (!testUrl) throw new Error("TEST_DATABASE_URL is required");
    const { db, client } = createDb(testUrl);

    await migrate(db, {
      migrationsFolder: fileURLToPath(new URL("../src/db/migrations", import.meta.url))
    });

    const sql = postgres(testUrl);
    try {
      const enums = await sql<{ enum_name: string; enum_value: string }[]>`
        SELECT t.typname AS enum_name, e.enumlabel AS enum_value
        FROM pg_type t
        JOIN pg_enum e ON e.enumtypid = t.oid
        WHERE t.typname IN ('base_unit', 'role')
        ORDER BY t.typname, e.enumsortorder
      `;
      expect(enums.filter((row) => row.enum_name === "role").map((row) => row.enum_value)).toEqual([
        "admin", "worker", "alimentation"
      ]);
      expect(enums.filter((row) => row.enum_name === "base_unit").map((row) => row.enum_value)).toEqual([
        "gram", "piece", "fraction", "flat"
      ]);

      const requiredTables = [
        "users", "production_requests", "shop_transfers", "shop_stock", "audit_log",
        "production_batch_items", "stock_movements", "product_tiers", "production_batches"
      ];
      const tables = await sql<{ table_name: string }[]>`
        SELECT table_name FROM information_schema.tables
        WHERE table_schema = 'public'
      `;
      for (const tableName of requiredTables) {
        expect(tables.map((row) => row.table_name)).toContain(tableName);
      }

      const nonNegative = await sql<{ constraint_name: string }[]>`
        SELECT constraint_name FROM information_schema.table_constraints
        WHERE table_schema = 'public' AND table_name = 'ingredients'
          AND constraint_name = 'stock_non_negative'
      `;
      expect(nonNegative).toHaveLength(0);

      const tierColumns = await sql<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'product_tiers'
      `;
      expect(tierColumns.map((row) => row.column_name)).toEqual(expect.arrayContaining([
        "effective_date", "active", "actor_user_id"
      ]));

      const [ingredient] = await sql<{ id: number }[]>`
        INSERT INTO "ingredients" ("name", "base_unit", "purchase_unit_type", "base_qty_per_purchase_unit", "current_stock")
        VALUES ('Schema Test Ingredient', 'gram', 'kg', '1000', '-1')
        ON CONFLICT ("name") DO UPDATE SET "current_stock" = '-1'
        RETURNING "id"
      `;

      const [movement] = await sql<{ id: number }[]>`
        INSERT INTO "stock_movements" ("ingredient_id", "movement_type", "qty_delta")
        VALUES (${ingredient.id}, 'adjustment', '1')
        RETURNING "id"
      `;
      await expect(sql`UPDATE "stock_movements" SET "note" = 'changed' WHERE "id" = ${movement.id}`).rejects.toThrow();
      await expect(sql`DELETE FROM "stock_movements" WHERE "id" = ${movement.id}`).rejects.toThrow();
    } finally {
      await sql.end();
      await client.end();
    }
  });
});

describe("products-first migration SQL", () => {
  it("backfills product prices with numeric literals", () => {
    const migration = readFileSync(new URL("../src/db/migrations/0005_products_first.sql", import.meta.url), "utf8");
    const backfill = migration.match(/UPDATE "products" SET price_rwf = CASE name[\s\S]*?WHERE name IN/)?.[0];
    expect(backfill).toBeDefined();
    expect(backfill).not.toMatch(/THEN '\d+'/);
    expect(backfill).toContain("THEN 1500");
    expect(backfill).toContain("THEN 300");
  });
});
