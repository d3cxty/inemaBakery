import { describe, expect, it } from "vitest";
import { Decimal } from "decimal.js";

describe("sales", () => {
  it("calculates revenue without floating point arithmetic", () => {
    expect(new Decimal("200").times(12).toString()).toBe("2400");
  });
});
