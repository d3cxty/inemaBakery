import { describe, expect, it } from "vitest";
import { getStockActions } from "../src/lib/stock-actions";

describe("ingredient workspace actions", () => {
  it("gives admins every ingredient action", () => {
    expect(getStockActions("admin")).toEqual(["rename", "restock", "adjust", "wastage", "price"]);
  });

  it("gives other roles no ingredient actions", () => {
    expect(getStockActions("worker")).toEqual([]);
    expect(getStockActions("alimentation")).toEqual([]);
  });
});
