import Decimal from "decimal.js";

export type StaffRole = "admin" | "worker" | "alimentation";

export function calculateReversePreview(targetUnits: number, baseRecipeUnits: number, quantityBase: Decimal.Value, unitCost: Decimal.Value | null) {
  if (targetUnits <= 0 || baseRecipeUnits <= 0) {
    return { scale: "0", quantityBase: "0", estimatedCost: unitCost === null ? null : "0" };
  }
  const scale = new Decimal(targetUnits).dividedBy(baseRecipeUnits);
  const scaledQuantity = new Decimal(quantityBase).times(scale);
  const estimatedCost = unitCost === null ? null : scaledQuantity.times(unitCost).toDecimalPlaces(2).toString();
  return { scale: scale.toString(), quantityBase: scaledQuantity.toDecimalPlaces(2).toString(), estimatedCost };
}

export function canSaveBatchWithWarnings(_warnings: readonly unknown[]) {
  return true;
}

export function isTransferRevenue(_transfer: { unitsSent: number; unitsSold: number }) {
  return false;
}

export function reportMetric(metric: "marginPct" | "costToRevenuePct", value: Decimal.Value, revenue: Decimal.Value) {
  if (new Decimal(revenue).isZero()) return "N/A";
  return `${new Decimal(value).toDecimalPlaces(1).toString()}%`;
}

export function getReportRange(period: "Day" | "Week" | "Month" | "Custom", date: string): { from: string; to: string } {
  const selected = new Date(`${date}T12:00:00`);
  if (period === "Week") {
    const day = selected.getDay();
    const mondayOffset = day === 0 ? -6 : 1 - day;
    const from = new Date(selected);
    from.setDate(selected.getDate() + mondayOffset);
    const to = new Date(from);
    to.setDate(from.getDate() + 6);
    return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
  }
  if (period === "Month") {
    const from = new Date(selected.getFullYear(), selected.getMonth(), 1, 12);
    const to = new Date(selected.getFullYear(), selected.getMonth() + 1, 0, 12);
    return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
  }
  return { from: date, to: date };
}

export function stripSensitiveFields<T extends Record<string, unknown>>(payload: T, role: StaffRole): T {
  if (role === "admin") return payload;
  const sensitive = new Set([
    "unitCostRwf", "unit_cost_at_move_rwf", "totalCostRwf", "grossProfit", "marginPct",
    "productionCost", "wastageImpact", "costToRevenuePct", "revenue", "cost", "unit_cost_rwf",
    "price_tiers", "priceTiers", "profit", "ingredientCost"
  ]);
  return Object.fromEntries(Object.entries(payload).filter(([key]) => !sensitive.has(key))) as T;
}
