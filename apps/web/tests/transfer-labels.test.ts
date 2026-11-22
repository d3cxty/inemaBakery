import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = resolve(__dirname, "..");
const source = (path: string) => readFileSync(resolve(webRoot, path), "utf8");

describe("transfer and shop stock labels", () => {
  it("shows product and tier names on transfer cards", () => {
    const transfers = source("src/app/transfers/page.tsx");
    expect(transfers).toContain("row.tierLabel");
    expect(transfers).toContain("row.productName");
    expect(transfers).not.toContain("Tier ${row.tierId}");
    expect(transfers).toContain("copy.screens.transferNoRevenue");
    expect(transfers).toContain('role === "alimentation" || role === "admin"');
  });

  it("uses the shop balance fields returned by the API", () => {
    const stock = source("src/app/shop/stock/page.tsx");
    expect(stock).toContain("sent: number");
    expect(stock).toContain("sold: number");
    expect(stock).toContain("unsoldOrWasted: number");
    expect(stock).toContain("row.balance");
    expect(stock).not.toContain("row.unitsSent");
  });
});
