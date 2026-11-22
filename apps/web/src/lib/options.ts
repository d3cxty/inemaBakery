export type NameOption = { value: string; label: string };

export function toNameOptions(rows: Array<{ id: number; name?: string; label?: string }>): NameOption[] {
  return rows
    .map((row) => ({ value: String(row.id), label: row.name ?? row.label ?? "" }))
    .filter((option) => option.label.trim().length > 0)
    .sort((left, right) => left.label.localeCompare(right.label));
}
