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
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const changed = Object.keys(drafts).length;
  const save = async () => {
    await apiFetch("/ingredients/prices/bulk", { method: "POST", body: JSON.stringify({ rows: Object.entries(drafts).map(([ingredientId, purchasePriceRwf]) => ({ ingredientId: Number(ingredientId), purchasePriceRwf })) }) });
    setDrafts({});
  };
  const exportCsv = async () => {
    const response = await fetch("/api/v1/ingredients/prices/export.csv", { credentials: "include" });
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "prices.csv"; anchor.click(); URL.revokeObjectURL(url);
  };
  return <section><PageHeader title="Prices" actions={<div className="flex gap-2"><button className="flex min-h-12 items-center gap-2 rounded-xl border border-mist px-3"><Icon name="import" />Import CSV</button><button onClick={exportCsv} className="flex min-h-12 items-center gap-2 rounded-xl border border-mist px-3"><Icon name="export" />Export CSV</button></div>} /><div className="grid gap-4 p-4 md:p-6"><SearchField value={search} onChange={setSearch} /><FilterChips options={["All", "Missing"]} value={filter} onChange={setFilter} />{error ? <ErrorState message={error} onRetry={() => { setError(""); void load(); }} /> : rows === null ? <Skeleton className="h-24" /> : rows.length === 0 ? <EmptyState icon="product" message="No prices need cleaning." /> : <div className="grid gap-2">{rows.map((row) => <label key={row.id} className="grid gap-2 rounded-xl border border-mist bg-surface p-4"><span className="font-medium">{row.name}</span><span className="text-sm text-ink-muted">{row.purchaseUnitType}</span><input className="min-h-12 rounded-xl border border-mist px-3 font-tabular" inputMode="decimal" placeholder="Price you pay" value={drafts[row.id] ?? row.purchasePriceRwf ?? ""} onChange={(event) => setDrafts({ ...drafts, [row.id]: event.target.value })} /></label>)}</div>}</div><StickyActionBar><button onClick={save} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-leaf text-surface">Save all{changed ? ` (${changed})` : ""}</button></StickyActionBar></section>;
}
