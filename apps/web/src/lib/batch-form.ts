import Decimal from "decimal.js";
import { copy } from "./copy";
import { formatMoney } from "./format";

export type BatchLineInput = { ingredientId: string; qtyBase: string; note?: string };
export type BatchOutputInput = { tierId: string; units: string };

export type BatchFormValues = {
  path: "previous" | "scratch";
  sourceBatchId?: string;
  productId?: string;
  batchDate?: string;
  lines: BatchLineInput[];
  outputs: BatchOutputInput[];
  overheadCostRwf?: string;
  saleTierId?: string;
  salePriceRwf?: string;
  saleUnits?: string;
  saveAsTemplate?: boolean;
};

export type BatchPayload = {
  sourceBatchId?: number;
  productId?: number;
  batchDate?: string;
  overheadCostRwf?: string;
  saleTierId?: number;
  salePriceRwf?: string;
  saleUnits?: number;
  saveAsTemplate?: boolean;
  lines: Array<{ ingredientId: number; qtyBase: string; note?: string }>;
  outputs: Array<{ tierId: number; units: number }>;
};

export type BatchSaleSnapshot = {
  profitRwf?: string | null;
  salePriceRwf?: string | null;
  saleUnits?: number | null;
};

export type BatchProfitSummary = { profit: string; salePrice: string; saleUnits: string };

const idPattern = /^\d+$/;
const decimalPattern = /^\d+(\.\d+)?$/;

function readId(value: string | undefined): number {
  const trimmed = value?.trim() ?? "";
  if (!idPattern.test(trimmed) || Number(trimmed) <= 0) throw new Error(copy.production.invalidSelection);
  return Number(trimmed);
}

function readNonNegativeCount(value: string | undefined): number {
  const trimmed = value?.trim() ?? "";
  if (!idPattern.test(trimmed)) throw new Error(copy.production.invalidNumber);
  return Number(trimmed);
}

function readPositiveCount(value: string | undefined): number {
  const trimmed = value?.trim() ?? "";
  if (!idPattern.test(trimmed) || Number(trimmed) <= 0) throw new Error(copy.production.invalidNumber);
  return Number(trimmed);
}

function readDecimal(value: string | undefined, required = false): string | undefined {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) {
    if (required) throw new Error(copy.production.invalidNumber);
    return undefined;
  }
  if (!decimalPattern.test(trimmed) || !new Decimal(trimmed).isFinite()) throw new Error(copy.production.invalidNumber);
  return trimmed;
}

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function buildBatchPayload(values: BatchFormValues): BatchPayload {
  const payload: BatchPayload = {
    lines: values.lines.map((line) => {
      const built: { ingredientId: number; qtyBase: string; note?: string } = {
        ingredientId: readId(line.ingredientId),
        qtyBase: readDecimal(line.qtyBase, true)!
      };
      const note = optional(line.note);
      if (note) built.note = note;
      return built;
    }),
    outputs: values.outputs.map((output) => ({ tierId: readId(output.tierId), units: readPositiveCount(output.units) }))
  };

  if (values.path === "previous") payload.sourceBatchId = readId(values.sourceBatchId);
  else payload.productId = readId(values.productId);

  const batchDate = optional(values.batchDate);
  if (batchDate) payload.batchDate = batchDate;
  const overhead = readDecimal(values.overheadCostRwf);
  if (overhead) payload.overheadCostRwf = overhead;
  const saleTierId = optional(values.saleTierId);
  if (saleTierId) payload.saleTierId = readId(saleTierId);
  const salePrice = readDecimal(values.salePriceRwf);
  if (salePrice) payload.salePriceRwf = salePrice;
  const saleUnits = optional(values.saleUnits);
  if (saleUnits) payload.saleUnits = readNonNegativeCount(saleUnits);
  if (values.saveAsTemplate) payload.saveAsTemplate = true;
  return payload;
}

export function batchProfitSummary(snapshot: BatchSaleSnapshot): BatchProfitSummary {
  const units = snapshot.saleUnits ?? 0;
  const summary: BatchProfitSummary = {
    profit: copy.screens.zeroRevenue,
    salePrice: copy.priceMissing,
    saleUnits: String(units)
  };
  const price = snapshot.salePriceRwf;
  if (price === null || price === undefined || !price.trim() || !decimalPattern.test(price.trim())) return summary;

  summary.salePrice = formatMoney(price.trim());
  if (!Number.isFinite(units) || units <= 0) return summary;
  const profit = snapshot.profitRwf;
  if (profit === null || profit === undefined || !/^-?\d+(\.\d+)?$/.test(profit.trim())) return summary;
  const amount = new Decimal(profit.trim());
  if (!amount.isFinite()) return summary;
  summary.profit = formatMoney(amount);
  return summary;
}
