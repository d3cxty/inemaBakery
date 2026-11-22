import { Decimal } from "decimal.js";
import { and, eq } from "drizzle-orm";
import type { createDb } from "../db/client.js";
import { productTiers, sales } from "../db/schema.js";

type Db = ReturnType<typeof createDb>["db"];
export async function getDailySales(db: Db, saleDate: string) { return db.select().from(sales).where(eq(sales.saleDate, saleDate)); }
export async function replaceDailySales(db: Db, saleDate: string, rows: Array<{ tierId: number; unitsSold: number; paymentMethod: "cash" | "momo" | "credit" }>) {
  return db.transaction(async (tx) => {
    await tx.delete(sales).where(eq(sales.saleDate, saleDate));
    const values = [];
    for (const row of rows) {
      const [tier] = await tx.select().from(productTiers).where(eq(productTiers.id, row.tierId));
      if (!tier) throw new Error("Tier not found");
      if (tier.priceRwf === null) throw new Error("price missing");
      const unitPrice = new Decimal(tier.priceRwf);
      values.push({ saleDate, tierId: row.tierId, unitsSold: row.unitsSold, unitPriceRwf: unitPrice.toString(), totalRevenueRwf: unitPrice.times(row.unitsSold).toString(), paymentMethod: row.paymentMethod });
    }
    return values.length ? tx.insert(sales).values(values).returning() : [];
  });
}
