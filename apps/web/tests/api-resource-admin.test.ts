import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(resolve(__dirname, "..", "src/app", path), "utf8");

const screens = [
  "products/page.tsx",
  "products/new/page.tsx",
  "templates/page.tsx",
  "stock/page.tsx",
  "stock/[id]/page.tsx",
  "stock/prices/page.tsx",
  "users/page.tsx",
  "audit/page.tsx",
  "settings/page.tsx",
];

const roleAware = [
  "products/page.tsx",
  "products/new/page.tsx",
  "templates/page.tsx",
  "stock/page.tsx",
  "stock/[id]/page.tsx",
];

describe("admin screens use shared resource state", () => {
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
      ["products/page.tsx", '"/products"'],
      ["products/new/page.tsx", '"/products"'],
      ["templates/page.tsx", '"/batch-templates"'],
      ["stock/[id]/page.tsx", "`/stock/movements?ingredientId=${id}`"],
      ["users/page.tsx", '"/users"'],
      ["audit/page.tsx", '"/audit"'],
      ["settings/page.tsx", '"/reports/settings"'],
    ];
    for (const [path, endpoint] of endpoints) {
      expect(source(path)).toContain(endpoint);
    }
  });
});
