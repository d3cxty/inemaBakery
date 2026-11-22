import { describe, expect, it } from "vitest";
import { getMovementLabel, getRestockPrice, getStockActions } from "../src/lib/stock-actions";

describe("ingredient workspace actions", () => {
  it("gives admins every ingredient action", () => {
    expect(getStockActions("admin")).toEqual(["rename", "restock", "adjust", "wastage", "price"]);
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
});
