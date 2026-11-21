import { Decimal } from "decimal.js";
import { describe, expect, it } from "vitest";
import { goldenBatchTotals, goldenCost, goldenRevenue } from "../src/db/seedData.js";

describe("seed golden expectations", () => {
  it("matches the six recipe totals and revenue", () => {
    const total = goldenBatchTotals.reduce((sum, value) => sum.plus(value), new Decimal(0));
    expect(total.toString()).toBe(goldenCost.toString());
    expect(goldenRevenue.toString()).toBe("127500");
    expect(goldenRevenue.minus(goldenCost).toString()).toBe("61165.05");
  });
});
