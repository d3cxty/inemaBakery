import { Decimal } from "decimal.js";
import { describe, expect, it } from "vitest";
import { fromBaseForDisplay, resolvePurchaseUnit, toBase, unitCost } from "../src/units.js";

describe("units", () => {
  it("resolves purchase units", () => {
    expect(resolvePurchaseUnit("sack", { size: 50 }).baseQtyPerPurchaseUnit.toString()).toBe("50000");
    expect(resolvePurchaseUnit("kg").baseQtyPerPurchaseUnit.toString()).toBe("1000");
    expect(resolvePurchaseUnit("litre").baseUnit).toBe("ml");
    expect(resolvePurchaseUnit("packet", { size: 500, packetBase: "g" }).baseQtyPerPurchaseUnit.toString()).toBe("500");
    expect(resolvePurchaseUnit("tray", { size: 30 }).baseUnit).toBe("pc");
    expect(() => resolvePurchaseUnit("packet")).toThrow();
  });
  it("calculates precise costs and conversions", () => {
    expect(unitCost(2000, 1000)?.toString()).toBe("2");
    expect(unitCost(350, 500)?.toString()).toBe("0.7");
    expect(unitCost(3425, 500)?.toString()).toBe("6.85");
    expect(unitCost(270, 90)?.toString()).toBe("3");
    expect(unitCost(null, 1000)).toBeNull();
    expect(() => unitCost(100, 0)).toThrow();
    expect(toBase(4, "kg", "g").toString()).toBe("4000");
    expect(toBase(2, "l", "ml").toString()).toBe("2000");
    expect(toBase("0.1", "pc", "pc").eq(new Decimal("0.1"))).toBe(true);
    expect(() => toBase(1, "kg", "ml")).toThrow("unit family mismatch");
    expect(fromBaseForDisplay(1000, "g")).toEqual({ value: new Decimal(1), unit: "kg" });
  });
});
