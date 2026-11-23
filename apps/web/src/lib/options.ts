import { copy } from "./copy";

export type NameOption = { value: string; label: string };

export function toNameOptions(rows: Array<{ id: number; name?: string; label?: string }>): NameOption[] {
  return rows
    .map((row) => ({ value: String(row.id), label: row.name ?? row.label ?? "" }))
    .filter((option) => option.label.trim().length > 0)
    .sort((left, right) => left.label.localeCompare(right.label));
}

type TierRow = { id: number; label?: string; productName?: string | null };

export function tierLabel(row: TierRow): string {
  const tier = row.label?.trim() ?? "";
  const product = row.productName?.trim() ?? "";
  if (product && tier) return `${product}${copy.products.tierSeparator}${tier}`;
  return product || tier;
}

export function toTierOptions(rows: TierRow[]): NameOption[] {
  return rows
    .map((row) => ({ value: String(row.id), label: tierLabel(row) }))
    .filter((option) => option.label.length > 0)
    .sort((left, right) => left.label.localeCompare(right.label));
}
