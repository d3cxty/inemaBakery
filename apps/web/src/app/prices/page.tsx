"use client";

import { useState } from "react";
import { PageHeader, StickyActionBar } from "../../components/app-shell";
import { Icon } from "../../components/icons";
import { EmptyState, ErrorState, FilterChips, SearchField, Skeleton } from "../../components/ui";
import { apiFetch } from "../../lib/api";

type PriceRow = { id: number; name: string; purchaseUnitType: string; purchasePriceRwf: string | null };
export default function PricesPage() {
  const [rows, setRows] = useState<PriceRow[] | null>(null);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const load = () => apiFetch<PriceRow[]>(`/ingredients?${new URLSearchParams({ ...(search ? { search } : {}), ...(filter === "Missing" ? { filter: "missing-price" } : {}) })}`).then(setRows).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Prices could not load."));
  if (!rows && !error) void load();
  const changed = rows?.filter((row) => row.purchasePriceRwf !== null).length ?? 0;
  return <section><PageHeader title="Prices" actions={<div className="flex gap-2"><button className="flex min-h-12 items-center gap-2 rounded-xl border border-mist px-3"><Icon name="import" />Import CSV</button><button className="flex min-h-12 items-center gap-2 rounded-xl border border-mist px-3"><Icon name="export" />Export CSV</button></div>} /><div className="grid gap-4 p-4 md:p-6"><SearchField value={search} onChange={setSearch} /><FilterChips options={["All", "Missing"]} value={filter} onChange={setFilter} />{error ? <ErrorState message={error} onRetry={() => { setError(""); void load(); }} /> : rows === null ? <Skeleton className="h-24" /> : rows.length === 0 ? <EmptyState icon="product" message="No prices need cleaning." /> : <div className="grid gap-2">{rows.map((row) => <label key={row.id} className="grid gap-2 rounded-xl border border-mist bg-surface p-4"><span className="font-medium">{row.name}</span><span className="text-sm text-ink-muted">{row.purchaseUnitType}</span><input className="min-h-12 rounded-xl border border-mist px-3 font-tabular" inputMode="decimal" placeholder="Price you pay" defaultValue={row.purchasePriceRwf ?? ""} /></label>)}</div>}</div><StickyActionBar><button className="flex min-h-12 w-full items-center justify-center rounded-xl bg-leaf text-surface">Save all{changed ? ` (${changed})` : ""}</button></StickyActionBar></section>;
}
