import { describe, expect, it } from "vitest";
import { productTiers, products } from "../src/db/schema.js";
import { listProducts, listTiers } from "../src/services/products.js";

type Row = Record<string, unknown>;

function fakeDb(rowsByTable: Map<unknown, Row[]>) {
  return {
    select: () => ({
      from: (table: unknown) => Promise.resolve(rowsByTable.get(table) ?? [])
    })
  };
}

describe("product tier catalog", () => {
  it("attaches the product name to stored tiers so labels are not mistaken for products", async () => {
    const rows = new Map<unknown, Row[]>([
      [products, [{ id: 3, name: "Sandwich", active: true }]],
      [productTiers, [
        { id: 7, productId: 3, label: "Standard", priceRwf: "1500", effectiveDate: "2026-01-01", active: true },
        { id: 8, productId: 3, label: "Large", priceRwf: "2000", effectiveDate: "2026-01-01", active: true }
      ]]
    ]);

    const tiers = await listTiers(fakeDb(rows) as never);

    expect(tiers).toMatchObject([
      { id: 7, productName: "Sandwich", label: "Standard", priceRwf: "1500" },
      { id: 8, productName: "Sandwich", label: "Large", priceRwf: "2000" }
    ]);
  });

  it("keeps product names in the empty-catalog fallback", async () => {
    const tiers = await listTiers(fakeDb(new Map()) as never);

    expect(tiers.length).toBeGreaterThan(0);
    expect(tiers.every((tier) => typeof tier.productName === "string" && tier.productName.length > 0)).toBe(true);
  });

  it("lists current product prices with the product, including missing prices", async () => {
    const rows = new Map<unknown, Row[]>([
      [products, [
        { id: 1, name: "Cake big", active: true, priceRwf: "500" },
        { id: 2, name: "Amandazi ipaki", active: true, priceRwf: null }
      ]]
    ]);
    await expect(listProducts(fakeDb(rows) as never)).resolves.toEqual([
      { id: 1, name: "Cake big", active: true, priceRwf: "500" },
      { id: 2, name: "Amandazi ipaki", active: true, priceRwf: null }
    ]);
  });
});
