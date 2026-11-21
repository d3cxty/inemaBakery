"use client";

import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "../../components/app-shell";
import { Icon } from "../../components/icons";
import { EmptyState, ErrorState, FilterChips, SearchField, Skeleton, StatusBadge } from "../../components/ui";
import { apiFetch } from "../../lib/api";

type Ingredient = { id: number; name: string; currentStock: string; baseUnit: "g" | "ml" | "pc"; purchasePriceRwf: string | null };

export default function StockPage() {
  const [ingredients, setIngredients] = useState<Ingredient[] | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [error, setError] = useState("");
  const load = () => apiFetch<Ingredient[]>(`/ingredients?${new URLSearchParams({ ...(search ? { search } : {}), ...(filter !== "All" ? { filter: filter === "Price missing" ? "missing-price" : "low" } : {}) })}`).then(setIngredients).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Stock could not load."));
  if (!ingredients && !error) void load();
  return <section><PageHeader title="Stock" actions={<Link href="/stock/new" className="flex min-h-12 items-center gap-2 rounded-xl bg-leaf px-4 text-surface"><Icon name="add" />Add ingredient</Link>} /><div className="grid gap-4 p-4 md:p-6">
    <SearchField value={search} onChange={setSearch} /><FilterChips options={["All", "Low", "Price missing"]} value={filter} onChange={setFilter} />
    {error ? <ErrorState message={error} onRetry={() => { setError(""); void load(); }} /> : ingredients === null ? <Skeleton className="h-24" /> : ingredients.length === 0 ? <EmptyState message="No ingredients yet. Add your first ingredient." action={<Link href="/stock/new" className="min-h-12 rounded-xl bg-leaf px-4 py-3 text-surface">Add ingredient</Link>} /> : <div className="grid gap-2">{ingredients.map((ingredient) => <Link key={ingredient.id} href={`/stock/${ingredient.id}`} className="flex min-h-16 items-center gap-3 rounded-xl border border-mist bg-surface p-4"><Icon name="ingredient" className="text-leaf" /><span className="flex-1">{ingredient.name}</span><StatusBadge status={ingredient.purchasePriceRwf ? "ok" : "missing"} label={ingredient.purchasePriceRwf ? "OK" : "Price missing"} /><span className="font-tabular">{ingredient.currentStock} {ingredient.baseUnit}</span></Link>)}</div>}
  </div></section>;
}
