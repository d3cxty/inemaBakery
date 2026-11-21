import { describe, expect, it } from "vitest";
import { profit } from "@inema/domain";

describe("reports", () => {
  it("uses the shared profit calculation", () => {
    expect(profit("100", "40").grossProfit.toString()).toBe("60");
  });
});
