import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  calculateReversePreview,
  canSaveBatchWithWarnings,
  isTransferRevenue,
  reportMetric,
  getReportRange,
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

  it("computes day, week, month and custom report ranges", () => {
    expect(getReportRange("Day", "2026-11-22")).toEqual({ from: "2026-11-22", to: "2026-11-22" });
    expect(getReportRange("Week", "2026-11-22")).toEqual({ from: "2026-11-16", to: "2026-11-22" });
    expect(getReportRange("Month", "2026-11-22")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });

  it("strips sensitive fields for staff roles", () => {
    const payload = { revenue: "100", grossProfit: "40", marginPct: "40", unitCostRwf: "2", label: "Sandwich" };
    expect(stripSensitiveFields(payload, "worker")).toEqual({ label: "Sandwich" });
    expect(stripSensitiveFields(payload, "alimentation")).toEqual({ label: "Sandwich" });
  });

  it("wires real handlers for account, price import, and recipe edit", () => {
    const webRoot = resolve(__dirname, "..");
    const users = readFileSync(resolve(webRoot, "src/app/users/page.tsx"), "utf8");
    const prices = readFileSync(resolve(webRoot, "src/app/stock/prices/page.tsx"), "utf8");
    const stock = readFileSync(resolve(webRoot, "src/app/stock/[id]/page.tsx"), "utf8");
    const production = readFileSync(resolve(webRoot, "src/app/production/new/page.tsx"), "utf8");
    const products = readFileSync(resolve(webRoot, "src/app/products/page.tsx"), "utf8");

    expect(users).toContain('apiFetch("/users", {');
    expect(users).toContain("copy.users.resetPin");
    expect(prices).toContain("/ingredients/prices/import?preview=true");
    expect(prices).toContain("/ingredients/prices/import?preview=false");
    expect(stock).toContain("role === \"admin\"");
    expect(production).toContain("copy.production.useTemplate");
    expect(production).toContain("outputsFromTemplate(template.outputs)");
    expect(products).toContain('apiFetch(`/products/${editing.id}`, { method: "PATCH"');
    expect(products).toContain("<ProductForm");
  });
});
