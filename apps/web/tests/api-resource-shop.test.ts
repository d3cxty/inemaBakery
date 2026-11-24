import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(resolve(__dirname, "..", "src/app", path), "utf8");

const screens = [
  "page.tsx",
  "shop/page.tsx",
  "shop/stock/page.tsx",
  "requests/page.tsx",
  "transfers/page.tsx",
  "reports/page.tsx",
];

const roleAware = [
  "page.tsx",
  "shop/page.tsx",
  "requests/page.tsx",
  "transfers/page.tsx",
  "reports/page.tsx",
];

describe("home and shop screens use shared resource state", () => {
  it.each(screens)("%s uses useApiResource and DataState without a load effect", (path) => {
    const contents = source(path);
    expect(contents).toContain("useApiResource");
    expect(contents).toContain("DataState");
    expect(contents).not.toContain("void load();");
  });

  it.each(roleAware)("%s uses the shared role hook", (path) => {
    expect(source(path)).toContain("useRole");
  });

  it("keeps the existing endpoints", () => {
    const endpoints: Array<[string, string]> = [
      ["page.tsx", '"/reports/dashboard/today"'],
      ["shop/page.tsx", '"/products"'],
      ["shop/page.tsx", "`/shop/sales?date=${date}`"],
      ["shop/page.tsx", "`/shop/reconcile/${date}`"],
      ["shop/stock/page.tsx", '"/products"'],
      ["shop/stock/page.tsx", "`/shop/balance/${product.id}`"],
      ["requests/page.tsx", '"/production-requests"'],
      ["transfers/page.tsx", '"/shop-transfers"'],
      ["reports/page.tsx", "`/reports/summary?from=${range.from}&to=${range.to}`"],
    ];
    for (const [path, endpoint] of endpoints) {
      expect(source(path)).toContain(endpoint);
    }
  });
});
