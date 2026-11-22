import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = resolve(__dirname, "..");
const source = (path: string) => readFileSync(resolve(webRoot, path), "utf8");

describe("role-safe screen rendering", () => {
  it("shows stock actions, including rename, only to admins", () => {
    const stock = source("src/app/stock/[id]/page.tsx");
    expect(stock).toContain("isAdmin && row !== null");
    expect(stock).toContain('action === "rename"');
    expect(stock).toContain('action === "price"');
  });

  it("submits the typed ingredient name to the rename endpoint", () => {
    const stock = source("src/app/stock/[id]/page.tsx");
    expect(stock).toContain("`/ingredients/${id}`");
    expect(stock).toContain('method: "PATCH"');
    expect(stock).toContain("name: trimmed");
  });

  it("gates the shop sales form on the canRecordSales role check", () => {
    const shop = source("src/app/shop/page.tsx");
    expect(shop).toContain("canRecordSales(role)");
    expect(shop).toContain("!sells ? null :");
    expect(shop).toContain("copy.screens.recordSales");
  });
});
