import { describe, expect, it } from "vitest";
import { weightedAverageCost } from "@inema/domain";

describe("stock", () => {
  it("uses weighted average costing for restock math", () => {
    expect(weightedAverageCost("1000", "2", "500", "1500").toString()).toBe("2.3333333333333333333");
  });
});
