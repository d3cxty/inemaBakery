import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = resolve(__dirname, "..");
const source = (path: string) => readFileSync(resolve(webRoot, path), "utf8");
const form = source("src/components/product-form.tsx");
const page = source("src/app/products/page.tsx");
const create = source("src/app/products/new/page.tsx");

describe("unified product form", () => {
  it("submits a name, nullable price, ingredient lines and overhead", () => {
    expect(form).toContain("export type ProductLine = { ingredientId: number; qtyBase: string; note: string }");
    expect(form).toContain("export type ProductFormValues = { name: string; priceRwf: string; active: boolean; overheadCostRwf: string; ingredients: ProductLine[] }");
    expect(form.match(/inputMode="decimal"/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(form).toContain('priceRwf: values.priceRwf.trim() === "" ? null : values.priceRwf.trim()');
    expect(form).toContain("ingredients: values.ingredients.map((line) => ({");
    expect(form).toContain("overheadCostRwf: values.overheadCostRwf");
    expect(create).toContain('apiFetch("/products", { method: "POST", body: JSON.stringify(values) })');
  });

  it("renders a missing product price instead of zero and asks the owner for access", () => {
    expect(page).toContain("formatProductPrice(product.priceRwf)");
    expect(page).toContain("copy.screens.askOwner");
    expect(page).not.toContain('"/products/tiers"');
  });

  it("edits the product and its recipe in one sheet", () => {
    expect(page).toMatch(/<ProductForm\s+key=\{editing\.id\}/);
    expect(page).toContain('apiFetch(`/products/${editing.id}`, { method: "PATCH", body: JSON.stringify(values) })');
    expect(page).toContain("apiFetch<ProductDetail>(`/products/${product.id}`)");
  });
});

describe("recipe paths", () => {
  it.each([
    "src/app/recipes/page.tsx",
    "src/app/recipes/new/page.tsx",
    "src/app/recipes/[id]/edit/page.tsx"
  ])("redirects %s to products", (path) => {
    expect(source(path)).toContain('redirect("/products")');
  });
});
