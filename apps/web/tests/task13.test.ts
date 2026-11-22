import { describe, expect, it } from "vitest";
import {
  calculateReversePreview,
  canSaveBatchWithWarnings,
  isTransferRevenue,
  reportMetric,
  stripSensitiveFields
} from "../src/lib/task13";

describe("Task 13 role-safe core screens", () => {
  it("scales a reverse batch quantity and estimated cost", () => {
    expect(calculateReversePreview(80, 40, "1000", "2")).toEqual({
      scale: "2",
      quantityBase: "2000",
      estimatedCost: "4000"
    });
  });

  it("allows batch save when low-stock warnings exist", () => {
    expect(canSaveBatchWithWarnings([{ ingredientId: 1, name: "Ifarini", need: "100", have: "50" }])).toBe(true);
  });

  it("does not count a transfer as revenue", () => {
    expect(isTransferRevenue({ unitsSent: 30, unitsSold: 0 })).toBe(false);
  });

  it("renders N/A for every report metric when revenue is zero", () => {
    expect(reportMetric("marginPct", "0", "0")).toBe("N/A");
    expect(reportMetric("costToRevenuePct", "100", "0")).toBe("N/A");
  });

  it("strips sensitive fields for staff roles", () => {
    const payload = { revenue: "100", grossProfit: "40", marginPct: "40", unitCostRwf: "2", label: "Sandwich" };
    expect(stripSensitiveFields(payload, "worker")).toEqual({ label: "Sandwich" });
    expect(stripSensitiveFields(payload, "alimentation")).toEqual({ label: "Sandwich" });
  });
});
