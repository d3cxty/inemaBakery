import { describe, expect, it } from "vitest";
import { Decimal } from "decimal.js";
import { products, sales } from "../src/db/schema.js";
import { replaceDailySales } from "../src/services/sales.js";
import { fakeDb, type FakeWrite } from "./helpers/fake-db.js";

describe("sales", () => {
  it("calculates revenue without floating point arithmetic", () => {
    expect(new Decimal("200").times(12).toString()).toBe("2400");
  });

  it("snapshots the product price on a product-keyed sale", async () => {
    const writes: FakeWrite[] = [];
    const db = fakeDb({
      select: (table) => table === products ? [{ id: 5, name: "Sandwich", priceRwf: "1500" }] : [],
      insert: (write) => writes.push(write)
    });
    const rows = await replaceDailySales(db, "2026-11-24", [{ productId: 5, unitsSold: 2, paymentMethod: "cash" }]);
    expect(rows[0]).toMatchObject({
      productId: 5,
      tierId: null,
      unitPriceRwf: "1500",
      totalRevenueRwf: "3000",
      paymentMethod: "cash"
    });
    const saleWrite = writes.find((write) => write.table === sales)?.values;
    expect(Array.isArray(saleWrite) ? saleWrite[0] : saleWrite).toMatchObject({ productId: 5, tierId: null });
  });

  it("rejects a sale when the product price is missing", async () => {
    const db = fakeDb({ select: () => [{ id: 6, name: "Amandazi ipaki", priceRwf: null }] });
    await expect(replaceDailySales(db, "2026-11-24", [{ productId: 6, unitsSold: 1, paymentMethod: "cash" }]))
      .rejects.toMatchObject({ code: "VALIDATION_ERROR", status: 400 });
  });
});
