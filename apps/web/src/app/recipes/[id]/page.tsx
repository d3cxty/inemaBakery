"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { DataState, EmptyState, Skeleton, StatusBadge } from "../../../components/ui";
import { useApiResource } from "../../../lib/use-api-resource";
import { formatMoney, formatQuantity } from "../../../lib/format";

type BaseUnit = "gram" | "piece" | "fraction" | "flat";
type RecipeCost = {
  recipeName: string;
  lines: Array<{ ingredientId: number; name: string; baseUnit: BaseUnit; qtyBase: string; unitCost: string | null; lineCost: string | null }>;
  ingredientCost: string;
  overhead: string;
  totalCost: string;
  complete: boolean;
};

export default function RecipeDetailPage() {
  const params = useParams<{ id: string }>();
  const cost = useApiResource<RecipeCost>(`/recipes/${params.id}/cost`);

  return (
    <section>
      <PageHeader title={cost.data?.recipeName ?? "Recipe"} back="/recipes" />
      <div className="grid gap-3 p-4 md:max-w-2xl md:p-6">
        <DataState state={cost} emptyText="No ingredient lines yet. Edit this recipe." skeleton={<Skeleton className="h-24" />}>
          {(row) => row.lines.length === 0 ? (
            <EmptyState icon="product" message="No ingredient lines yet. Edit this recipe." />
          ) : (
            <>
              <StatusBadge status={row.complete ? "ok" : "incomplete"} label={row.complete ? "Complete" : "Incomplete cost"} />
              <div className="grid gap-2">
                <h2 className="font-heading text-xl">Ingredients</h2>
                {row.lines.map((line) => (
                  <div key={line.ingredientId} className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-mist bg-surface p-4">
                    <span className="font-medium text-ink">{line.name}</span>
                    <span className="text-right">
                      <span className="block font-tabular">{formatQuantity(line.qtyBase, line.baseUnit)}</span>
                      {line.lineCost ? <span className="text-sm text-ink-muted">{formatMoney(line.lineCost)}</span> : null}
                    </span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-mist bg-surface p-4">
                <p>Ingredient cost {formatMoney(row.ingredientCost)}</p>
                <p>Overhead {formatMoney(row.overhead)}</p>
                <p className="mt-2 font-heading text-2xl">Total {formatMoney(row.totalCost)}</p>
              </div>
            </>
          )}
        </DataState>
      </div>
      <StickyActionBar><Link href={`/recipes/${params.id}/edit`} className="flex min-h-12 items-center justify-center rounded-xl bg-leaf text-surface">Edit recipe</Link></StickyActionBar>
    </section>
  );
}
