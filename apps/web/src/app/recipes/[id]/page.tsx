"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { EmptyState, ErrorState, Skeleton, StatusBadge } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { formatMoney } from "../../../lib/format";

type RecipeCost = { lines: Array<{ ingredientId: number; qtyBase: string }>; ingredientCost: string; overhead: string; totalCost: string; complete: boolean };
export default function RecipeDetailPage() {
  const params = useParams<{ id: string }>(); const [cost, setCost] = useState<RecipeCost | null>(null); const [error, setError] = useState("");
  useEffect(() => { apiFetch<RecipeCost>(`/recipes/${params.id}/cost`).then(setCost).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Recipe cost could not load.")); }, [params.id]);
  return <section><PageHeader title={`Recipe ${params.id}`} back="/recipes" actions={<Link href={`/recipes/${params.id}/edit`} className="min-h-12 rounded-xl border border-mist px-4 py-3">Edit</Link>} /><div className="grid gap-3 p-4 md:max-w-2xl md:p-6">{error ? <ErrorState message={error} /> : cost === null ? <Skeleton className="h-24" /> : cost.lines.length === 0 ? <EmptyState icon="product" message="No ingredient lines yet. Edit this recipe." /> : <><StatusBadge status={cost.complete ? "ok" : "incomplete"} label={cost.complete ? "Complete" : "Incomplete cost"} /><div className="grid gap-2">{cost.lines.map((line) => <div key={line.ingredientId} className="flex min-h-16 items-center justify-between rounded-xl border border-mist bg-surface p-4"><span>Ingredient {line.ingredientId}</span><span className="font-tabular">{line.qtyBase} base units</span></div>)}</div><div className="rounded-xl border border-mist bg-surface p-4"><p>Ingredient cost {formatMoney(cost.ingredientCost)}</p><p>Overhead {formatMoney(cost.overhead)}</p><p className="mt-2 font-heading text-2xl">Total {formatMoney(cost.totalCost)}</p></div></>}</div><StickyActionBar><Link href={`/recipes/${params.id}/edit`} className="flex min-h-12 items-center justify-center rounded-xl bg-leaf text-surface">Edit recipe</Link></StickyActionBar></section>;
}
