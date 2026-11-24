"use client";

import Link from "next/link";
import Decimal from "decimal.js";
import { useState } from "react";
import { PageHeader } from "../../components/app-shell";
import { Icon } from "../../components/icons";
import { DataState, FilterChips, SearchField, Skeleton, StockLevelCard } from "../../components/ui";
import { useApiResource } from "../../lib/use-api-resource";
import { useRole } from "../../lib/use-role";
import { copy } from "../../lib/copy";

type Ingredient = { id: number; name: string; currentStock: string; baseUnit: "gram" | "piece" | "fraction" | "flat"; purchasePriceRwf: string | null; unitCostRwf?: string | null; lowStockThreshold?: string | null };

const filters = [copy.form.filters.all, copy.form.filters.low, copy.form.filters.priceMissing];

export default function StockPage() {
  const { role } = useRole();
  const isAdmin = role === "admin";
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<string>(filters[0]);
  const apiFilter = filter === copy.form.filters.low ? "low" : filter === copy.form.filters.priceMissing ? "missing-price" : undefined;
  const ingredients = useApiResource<Ingredient[]>(`/ingredients?${new URLSearchParams({ ...(search ? { search } : {}), ...(apiFilter ? { filter: apiFilter } : {}) })}`);

  return (
    <section>
      <PageHeader title={copy.navigation.stock} actions={<div className="flex gap-2">{isAdmin ? <Link href="/stock/prices" className="flex min-h-12 items-center gap-1 rounded-xl border border-mist px-3 text-sm"><Icon name="prices" size={18} />{copy.navigation.allPrices}</Link> : null}<Link href="/stock/new" className="flex min-h-12 items-center gap-2 rounded-xl bg-leaf px-4 text-surface"><Icon name="add" />{copy.form.addIngredient}</Link></div>} />
      <div className="grid gap-4 p-4 md:p-6">
        <SearchField value={search} onChange={setSearch} />
        <FilterChips options={filters} value={filter} onChange={setFilter} />
        <DataState
          state={ingredients}
          emptyText={copy.screens.noIngredients}
          emptyAction={<Link href="/stock/new" className="min-h-12 rounded-xl bg-leaf px-4 py-3 text-surface">{copy.form.addIngredient}</Link>}
          skeleton={<Skeleton className="h-24" />}
        >
          {(rows) => (
            <div className="grid gap-3 md:grid-cols-2">
              {rows.map((ingredient) => {
                const negative = new Decimal(ingredient.currentStock).isNegative();
                const low = !negative && ingredient.lowStockThreshold !== null && ingredient.lowStockThreshold !== undefined && new Decimal(ingredient.currentStock).lte(ingredient.lowStockThreshold);
                const status = negative ? copy.form.statusLabels.negative : low ? copy.form.statusLabels.low : ingredient.purchasePriceRwf === null ? copy.form.statusLabels.priceMissing : copy.form.statusLabels.ok;
                return <StockLevelCard key={ingredient.id} name={ingredient.name} quantity={ingredient.currentStock} unit={ingredient.baseUnit} unitCost={ingredient.unitCostRwf ?? ingredient.purchasePriceRwf} status={status} levelPct={negative ? 10 : low ? 35 : 100} onClick={() => { window.location.href = `/stock/${ingredient.id}`; }} />;
              })}
            </div>
          )}
        </DataState>
      </div>
    </section>
  );
}
