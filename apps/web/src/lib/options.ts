import { copy } from "./copy";
import { formatMoney } from "./format";

export type NameOption = { value: string; label: string };
export type ProductOptionRow = { id: number; name: string; priceRwf?: string | null };

export function toNameOptions(rows: Array<{ id: number; name?: string; label?: string }>): NameOption[] {
  return rows
    .map((row) => ({ value: String(row.id), label: row.name ?? row.label ?? "" }))
    .filter((option) => option.label.trim().length > 0)
    .sort((left, right) => left.label.localeCompare(right.label));
}

export function toProductOptions(rows: ProductOptionRow[]): NameOption[] {
  return rows
    .map((row) => ({ value: String(row.id), label: row.name.trim() }))
    .filter((option) => option.label.length > 0)
    .sort((left, right) => left.label.localeCompare(right.label));
}

export function formatProductPrice(priceRwf: string | null | undefined): string {
  if (priceRwf === null || priceRwf === undefined || priceRwf.trim() === "") return copy.priceMissing;
  return formatMoney(priceRwf);
}

type TierRow = { id: number; label?: string; productName?: string | null };

/** @deprecated Legacy tier history only; use toProductOptions for new screens. */
export function tierLabel(row: TierRow): string {
  const tier = row.label?.trim() ?? "";
  const product = row.productName?.trim() ?? "";
  if (product && tier) return `${product}${copy.products.tierSeparator}${tier}`;
  return product || tier;
}

/** @deprecated Legacy tier history only; use toProductOptions for new screens. */
export function toTierOptions(rows: TierRow[]): NameOption[] {
  return rows
    .map((row) => ({ value: String(row.id), label: tierLabel(row) }))
    .filter((option) => option.label.length > 0)
    .sort((left, right) => left.label.localeCompare(right.label));
}
