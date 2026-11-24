import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = resolve(__dirname, "..");
const source = (path: string) => readFileSync(resolve(webRoot, path), "utf8");

describe("product-based responsive shop screens", () => {
  it("loads products rather than legacy tiers for sales and end-of-day counts", () => {
    const shop = source("src/app/shop/page.tsx");
    expect(shop).toContain('useApiResource<Product[]>(sells ? "/products" : null)');
    expect(shop).toContain("productId: product.id");
    expect(shop).toContain("row.productId");
    expect(shop).not.toContain("/products/tiers");
    expect(shop).not.toContain("tierId");
  });

  it("keeps long product names and steppers usable at 360px", () => {
    const shop = source("src/app/shop/page.tsx");
    expect(shop).toContain("flex-wrap");
    expect(shop).toContain("min-w-0");
    expect(shop).toContain("break-words");
    expect(shop).not.toContain("overflow-hidden");
  });

  it("keeps shop stock rows readable at 360px", () => {
    const stock = source("src/app/shop/stock/page.tsx");
    expect(stock).toContain("min-w-0");
    expect(stock).toContain("break-words");
    expect(stock).not.toContain("overflow-hidden");
  });

  it("keys shop workspace helpers by product", () => {
    const helper = source("src/lib/shop-workspace.ts");
    expect(helper).toContain("productId: number");
    expect(helper).toContain("{ id: number; priceRwf: string | null }");
    expect(helper).not.toContain("tierId");
  });

  it("removes retired tier helpers from the shared options module", () => {
    const options = source("src/lib/options.ts");
    expect(options).not.toContain("export function tierLabel");
    expect(options).not.toContain("export function toTierOptions");
  });
});
