import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { copy } from "../src/lib/copy";

const source = (path: string) => readFileSync(resolve(__dirname, "..", path), "utf8");

const actionErrorPages = [
  "src/app/products/page.tsx",
  "src/app/templates/page.tsx",
  "src/app/users/page.tsx",
  "src/app/transfers/page.tsx",
  "src/app/stock/prices/page.tsx",
  "src/app/shop/page.tsx",
  "src/app/settings/page.tsx",
  "src/app/requests/page.tsx"
];

describe("review fixes", () => {
  it("does not label clear-only action errors as Retry", () => {
    expect(copy.screens.dismiss).toBe("Dismiss");
    expect(source("src/components/ui.tsx")).toContain("actionLabel = copy.screens.retry");
    for (const page of actionErrorPages) {
      const contents = source(page);
      const clearRetries = contents.match(/onRetry=\{\(\) => setError\(""\)\}/g) ?? [];
      const dismissLabels = contents.match(/actionLabel=\{copy\.screens\.dismiss\}/g) ?? [];
      expect(clearRetries.length).toBeGreaterThan(0);
      expect(clearRetries.length).toBe(dismissLabels.length);
    }
  });

  it("waits for the role before showing the product empty state", () => {
    const products = source("src/app/products/page.tsx");
    const roleHook = products.indexOf("loading: roleLoading");
    const roleSkeleton = products.indexOf("{roleLoading ? <Skeleton");
    const dataState = products.indexOf("<DataState");
    expect(roleHook).toBeGreaterThan(-1);
    expect(roleSkeleton).toBeGreaterThan(roleHook);
    expect(roleSkeleton).toBeLessThan(dataState);
    expect(products).not.toContain("{!isAdmin ? <p");
  });

  it("renders the refresh error beside a cached empty result", () => {
    const ui = source("src/components/ui.tsx");
    expect(ui).toContain("hasRefreshError(state)");
    expect(ui).toContain("state.reload");
  });
});
