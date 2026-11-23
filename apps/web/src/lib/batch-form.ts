import Decimal from "decimal.js";
import { copy } from "./copy";
import { formatMoney } from "./format";

export type BatchLineInput = { ingredientId: string; qtyBase: string; note?: string };
export type BatchOutputInput = { productId: string | number; units: string | number; priceRwf?: string; priceRwfSnapshot?: string | null };
export type BatchPath = "template" | "previous" | "scratch";

export type BatchFormValues = {
  path: BatchPath;
  templateId?: string;
  sourceBatchId?: string;
  productId?: string;
  batchDate?: string;
  lines: BatchLineInput[];
  outputs: BatchOutputInput[];
  overheadCostRwf?: string;
};

export type BatchPayload = {
  templateId?: number;
  sourceBatchId?: number;
  productId?: number;
  batchDate?: string;
  overheadCostRwf?: string;
  lines: Array<{ ingredientId: number; qtyBase: string; note?: string }>;
  outputs: Array<{ productId: number; units: number; priceRwf?: string }>;
};

export type ProductPriceRow = { id: number; name?: string; priceRwf?: string | null };
export type TemplateOutputRow = { productId: number; units: number };
export type BatchOutputSummary = { expectedSaleRwf: string | null; expectedSale: string };

const idPattern = /^\d+$/;
const decimalPattern = /^\d+(\.\d+)?$/;
const moneyPattern = /^\d+(\.\d{1,2})?$/;
const signedDecimalPattern = /^-?\d+(\.\d+)?$/;

function readId(value: string | number | undefined): number {
  const trimmed = String(value ?? "").trim();
  if (!idPattern.test(trimmed) || Number(trimmed) <= 0) throw new Error(copy.production.invalidSelection);
  return Number(trimmed);
}

function readPositiveCount(value: string | number | undefined): number {
  const trimmed = String(value ?? "").trim();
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

function readPrice(value: string | undefined): string | undefined {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return undefined;
  if (!moneyPattern.test(trimmed) || !new Decimal(trimmed).isFinite()) throw new Error(copy.production.invalidNumber);
  return trimmed;
}

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/** Template outputs inherit the product's current price; only the batch may override it. */
export function outputsFromTemplate(outputs: TemplateOutputRow[]): BatchOutputInput[] {
  return outputs.map((output) => ({ productId: String(output.productId), units: String(output.units) }));
}

export function batchOutputSummary(outputs: BatchOutputInput[], products: ProductPriceRow[]): BatchOutputSummary {
  const productPrices = new Map(products.map((product) => [product.id, product.priceRwf]));
  if (outputs.length === 0) return { expectedSaleRwf: null, expectedSale: copy.screens.zeroRevenue };
  try {
    let total = new Decimal(0);
    for (const output of outputs) {
      const productId = readId(output.productId);
      const units = readPositiveCount(output.units);
      const snapshot = output.priceRwfSnapshot ?? undefined;
      const override = readPrice(output.priceRwf ?? snapshot);
      const price = override ?? productPrices.get(productId);
      if (price === null || price === undefined || price.trim() === "") {
        return { expectedSaleRwf: null, expectedSale: copy.screens.zeroRevenue };
      }
      total = total.plus(new Decimal(price).times(units));
    }
    const expected = total.toDecimalPlaces(2);
    return { expectedSaleRwf: expected.toString(), expectedSale: formatMoney(expected) };
  } catch {
    return { expectedSaleRwf: null, expectedSale: copy.screens.zeroRevenue };
  }
}

export function formatBatchProfit(profitRwf: string | null | undefined): string {
  if (typeof profitRwf !== "string" || !signedDecimalPattern.test(profitRwf.trim())) return copy.screens.zeroRevenue;
  const amount = new Decimal(profitRwf.trim());
  if (!amount.isFinite()) return copy.screens.zeroRevenue;
  return formatMoney(amount);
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
    outputs: values.outputs.map((output) => {
      const built: { productId: number; units: number; priceRwf?: string } = {
        productId: readId(output.productId),
        units: readPositiveCount(output.units)
      };
      const price = readPrice(output.priceRwf);
      if (price) built.priceRwf = price;
      return built;
    })
  };

  if (values.path === "template") payload.templateId = readId(values.templateId);
  else if (values.path === "previous") payload.sourceBatchId = readId(values.sourceBatchId);
  else payload.productId = readId(values.productId);

  const batchDate = optional(values.batchDate);
  if (batchDate) payload.batchDate = batchDate;
  const overhead = readDecimal(values.overheadCostRwf);
  if (overhead) payload.overheadCostRwf = overhead;
  return payload;
}
