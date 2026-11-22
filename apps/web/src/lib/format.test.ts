import { describe, expect, it } from "vitest";
import { formatKigaliDate, formatMoney, formatQuantity, formatUnitCost } from "./format";

describe("format helpers", () => {
  it("formats RWF and missing prices", () => {
    expect(formatMoney("127500")).toBe("RWF 127,500");
    expect(formatUnitCost(null)).toBe("price missing");
  });

  it("scales base quantities for display", () => {
    expect(formatQuantity("50000", "gram")).toBe("50 kg");
    expect(formatQuantity("0.1", "piece")).toBe("0.1 piece");
  });

  it("formats dates in Kigali", () => {
    expect(formatKigaliDate("2026-11-21T00:00:00Z")).toBe("Sat 21 Nov");
  });
});
