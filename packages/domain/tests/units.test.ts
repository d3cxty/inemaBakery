import { Decimal } from "decimal.js";
import { describe, expect, it } from "vitest";
import { preservesBaseUnit } from "../src/units.js";
import { fromBaseForDisplay, resolvePurchaseUnit, toBase, unitCost } from "../src/units.js";

describe("units", () => {
  it("resolves purchase units", () => {
    expect(resolvePurchaseUnit("kg")).toEqual({
      baseUnit: "gram",
      baseQtyPerPurchaseUnit: new Decimal(1000)
    });
    expect(resolvePurchaseUnit("packet", { size: 500, packetBase: "gram" })).toEqual({
      baseUnit: "gram",
      baseQtyPerPurchaseUnit: new Decimal(500)
    });
    expect(resolvePurchaseUnit("packet", { packetShare: "0.10", packetBase: "fraction" })).toEqual({
      baseUnit: "fraction",
      baseQtyPerPurchaseUnit: new Decimal("0.1")
    });
    expect(resolvePurchaseUnit("piece")).toEqual({
      baseUnit: "piece",
      baseQtyPerPurchaseUnit: new Decimal(1)
    });

    expect(resolvePurchaseUnit("sack", { size: 50 }).baseQtyPerPurchaseUnit.toString()).toBe("50000");
    expect(resolvePurchaseUnit("tray", { size: 30 }).baseUnit).toBe("piece");
    expect(() => resolvePurchaseUnit("packet")).toThrow();
  });
  it("treats litre and ml as gram-equivalent purchase units", () => {
    expect(resolvePurchaseUnit("litre")).toEqual({
      baseUnit: "gram",
      baseQtyPerPurchaseUnit: new Decimal(1000)
    });
    expect(resolvePurchaseUnit("ml")).toEqual({
      baseUnit: "gram",
      baseQtyPerPurchaseUnit: new Decimal(1)
    });
    expect(resolvePurchaseUnit("packet", { size: 1, packetBase: "ml" }).baseUnit).toBe("gram");
  });

  it("resolves cartons as sized piece purchases", () => {
    expect(resolvePurchaseUnit("carton", { size: 24 })).toEqual({
      baseUnit: "piece",
      baseQtyPerPurchaseUnit: new Decimal(24)
    });
    expect(() => resolvePurchaseUnit("carton")).toThrow();
  });

  it("calculates precise costs and conversions", () => {
    expect(unitCost(2000, 1000)?.toString()).toBe("2");
    expect(unitCost(350, 500)?.toString()).toBe("0.7");
    expect(unitCost(3425, 500)?.toString()).toBe("6.85");
    expect(unitCost(270, 90)?.toString()).toBe("3");
    expect(unitCost(null, 1000)).toBeNull();
    expect(() => unitCost(100, 0)).toThrow();
    expect(toBase("1.5", "kg", "gram").toString()).toBe("1500");
    expect(toBase("2", "pc", "piece").toString()).toBe("2");
    expect(toBase("0.1", "fraction", "fraction").toString()).toBe("0.1");
    expect(toBase("3", "flat", "flat").toString()).toBe("3");
    expect(() => toBase(1, "kg", "piece")).toThrow("unit family mismatch");
    expect(() => toBase(1, "kg", "fraction")).toThrow("unit family mismatch");
    expect(() => toBase(1, "kg", "ml" as never)).toThrow("unit family mismatch");
    expect(fromBaseForDisplay(1000, "gram")).toEqual({ value: new Decimal(1), unit: "kg" });
  });
});

describe("preservesBaseUnit", () => {
  it("allows purchase-unit edits inside the same base family", () => {
    expect(preservesBaseUnit("gram", "gram")).toBe(true);
    expect(preservesBaseUnit("piece", "piece")).toBe(true);
  });

  it("blocks edits that would reinterpret stored quantities", () => {
    expect(preservesBaseUnit("piece", "gram")).toBe(false);
    expect(preservesBaseUnit("gram", "flat")).toBe(false);
  });
});
