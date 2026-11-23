import { Decimal } from "decimal.js";
import { eq } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { products, sales } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
type SaleInsert = typeof sales.$inferInsert;

export async function getDailySales(db: Db, saleDate: string) {
  return db.select().from(sales).where(eq(sales.saleDate, saleDate));
}

export async function replaceDailySales(db: Db, saleDate: string, rows: Array<{ productId: number; unitsSold: number; paymentMethod: "cash" | "momo" | "credit" }>) {
  if (!db) {
    if (rows.length) throw Object.assign(new Error("Sales require a configured database"), { code: "VALIDATION_ERROR", status: 400 });
    return [];
  }
  return db.transaction(async (tx) => {
    await tx.delete(sales).where(eq(sales.saleDate, saleDate));
    const values: SaleInsert[] = [];
    for (const row of rows) {
      const [product] = await tx.select().from(products).where(eq(products.id, row.productId));
      if (!product) throw Object.assign(new Error("Product not found"), { code: "NOT_FOUND", status: 404 });
      if (product.priceRwf === null) throw Object.assign(new Error("price missing"), { code: "VALIDATION_ERROR", status: 400 });
      const unitPrice = new Decimal(product.priceRwf);
      values.push({
        saleDate,
        productId: row.productId,
        tierId: null,
        unitsSold: row.unitsSold,
        unitPriceRwf: unitPrice.toString(),
        totalRevenueRwf: unitPrice.times(row.unitsSold).toString(),
        paymentMethod: row.paymentMethod,
        actorUserId: null
      });
    }
    return values.length ? tx.insert(sales).values(values).returning() : [];
  });
}
