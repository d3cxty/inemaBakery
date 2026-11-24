import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = resolve(__dirname, "..");
const source = (path: string) => readFileSync(resolve(webRoot, path), "utf8");

describe("transfer and shop stock labels", () => {
  it("shows product names on transfer cards without treating transfers as revenue", () => {
    const transfers = source("src/app/transfers/page.tsx");
    expect(transfers).toContain("row.productName");
    expect(transfers).not.toContain("row.tierLabel");
    expect(transfers).not.toContain("Tier ${row.tierId}");
    expect(transfers).toContain("copy.screens.transferNoRevenue");
    expect(transfers).not.toContain("revenue");
    expect(transfers).toContain('role === "alimentation" || role === "admin"');
  });

  it("uses product rows and the product balance fields returned by the API", () => {
    const stock = source("src/app/shop/stock/page.tsx");
    expect(stock).toContain('useApiResource<Product[]>("/products")');
    expect(stock).toContain("/shop/balance/${product.id}");
    expect(stock).toContain("sent: number");
    expect(stock).toContain("sold: number");
    expect(stock).toContain("unsoldOrWasted: number");
    expect(stock).toContain("row.balance");
    expect(stock).not.toContain("row.unitsSent");
  });
});
