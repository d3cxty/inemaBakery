import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = (path: string) => readFileSync(resolve(__dirname, "..", "src/app", path), "utf8");

const roleAware = [
  "production/page.tsx",
  "production/new/page.tsx",
  "production/[id]/page.tsx",
];

const screens = [...roleAware, "recipes/[id]/page.tsx"];

describe("production screens use shared resource state", () => {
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
      ["production/page.tsx", '"/production"'],
      ["production/new/page.tsx", '"/ingredients"'],
      ["production/new/page.tsx", '"/products"'],
      ["production/new/page.tsx", '"/batch-templates"'],
      ["production/new/page.tsx", '"/production"'],
      ["production/[id]/page.tsx", "`/production/${params.id}`"],
      ["production/[id]/page.tsx", '"/production-requests"'],
      ["production/[id]/page.tsx", '"/products"'],
      ["recipes/[id]/page.tsx", "`/recipes/${params.id}/cost`"],
    ];
    for (const [path, endpoint] of endpoints) {
      expect(source(path)).toContain(endpoint);
    }
  });
});
