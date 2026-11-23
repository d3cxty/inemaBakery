import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getMovementLabel, getRestockPrice, getStockActions, needsPurchaseUnitSize, previewPurchaseUnit } from "../src/lib/stock-actions";

const page = readFileSync(resolve(__dirname, "../src/app/stock/[id]/page.tsx"), "utf8");

describe("ingredient workspace actions", () => {
  it("gives admins every ingredient action", () => {
    expect(getStockActions("admin")).toEqual(["edit", "restock", "adjust", "wastage"]);
  });

  it("gives other roles no ingredient actions", () => {
    expect(getStockActions("worker")).toEqual([]);
    expect(getStockActions("alimentation")).toEqual([]);
  });

  it("uses the price entered for a restock instead of the stored one", () => {
    expect(getRestockPrice("1500", "1200")).toBe("1500");
    expect(getRestockPrice(" 1500 ", "1200")).toBe("1500");
    expect(getRestockPrice("", "1200")).toBe("1200");
    expect(getRestockPrice("", null)).toBe("");
  });

  it("labels movement types in sentence case", () => {
    expect(getMovementLabel("production_use")).toBe("Production use");
    expect(getMovementLabel("restock")).toBe("Restock");
    expect(getMovementLabel("unknown_type")).toBe("unknown_type");
  });

  it("previews purchase-unit conversions with domain math", () => {
    expect(previewPurchaseUnit("kg", "", "g")).toEqual({ baseUnit: "gram", baseQtyPerPurchaseUnit: "1000" });
    expect(previewPurchaseUnit("packet", "500", "g")).toEqual({ baseUnit: "gram", baseQtyPerPurchaseUnit: "500" });
    expect(previewPurchaseUnit("packet", "0", "g")).toBeNull();
    expect(needsPurchaseUnitSize("kg")).toBe(false);
    expect(needsPurchaseUnitSize("sack")).toBe(true);
  });

  it("replaces the split rename, price and unit sheets with one full-field editor", () => {
    expect(page).toContain('action === "edit"');
    expect(page).toContain("IngredientForm");
    expect(page).toContain("toIngredientFormValues(row)");
    expect(page).toContain('mode="edit"');
    expect(page).toContain("/ingredients/${id}");
    expect(page).toContain('method: "PATCH"');
  });
});
