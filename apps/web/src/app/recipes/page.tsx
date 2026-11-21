"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "../../components/app-shell";
import { Icon } from "../../components/icons";
import { EmptyState, ErrorState, Skeleton, StatusBadge } from "../../components/ui";
import { apiFetch } from "../../lib/api";

type Recipe = { id: number; name: string; productId: number; overheadCostRwf: string };
export default function RecipesPage() {
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { apiFetch<Recipe[]>("/recipes").then(setRecipes).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Recipes could not load.")); }, []);
  return <section><PageHeader title="Recipes" actions={<Link href="/recipes/new" className="flex min-h-12 items-center gap-2 rounded-xl bg-leaf px-4 text-surface"><Icon name="add" />Add recipe</Link>} /><div className="grid gap-3 p-4 md:p-6">{error ? <ErrorState message={error} /> : recipes === null ? <Skeleton className="h-20" /> : recipes.length === 0 ? <EmptyState icon="product" message="No recipes yet. Add your first recipe." action={<Link href="/recipes/new" className="rounded-xl bg-leaf px-4 py-3 text-surface">Add recipe</Link>} /> : recipes.map((recipe) => <Link key={recipe.id} href={`/recipes/${recipe.id}`} className="flex min-h-20 items-center gap-3 rounded-xl border border-mist bg-surface p-4"><Icon name="product" className="text-leaf" /><span className="flex-1"><span className="block font-medium">{recipe.name}</span><span className="text-sm text-ink-muted">Overhead RWF {recipe.overheadCostRwf}</span></span><StatusBadge status="ok" label="Complete" /><Icon name="next" /></Link>)}</div></section>;
}
