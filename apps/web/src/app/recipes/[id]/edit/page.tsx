"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { PageHeader, StickyActionBar } from "../../../../components/app-shell";
import { ErrorState, InputRow, Skeleton } from "../../../../components/ui";
import { apiFetch } from "../../../../lib/api";
import { copy } from "../../../../lib/copy";

type Recipe = {
  id: number;
  name: string;
  productId: number;
  overheadCostRwf: string;
  items: Array<{ ingredientId: number; qtyBase: string }>;
  yields: Array<{ tierId: number; units: number }>;
};

export default function EditRecipePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [name, setName] = useState("");
  const [productId, setProductId] = useState("");
  const [overhead, setOverhead] = useState("0");
  const [items, setItems] = useState<Array<{ ingredientId: number; qtyBase: string }>>([]);
  const [tierId, setTierId] = useState("1");
  const [yieldUnits, setYieldUnits] = useState("1");
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<Recipe>(`/recipes/${params.id}`).then((row) => {
      setRecipe(row); setName(row.name); setProductId(String(row.productId)); setOverhead(row.overheadCostRwf);
      setItems(row.items.map((item) => ({ ingredientId: item.ingredientId, qtyBase: item.qtyBase })));
      setTierId(String(row.yields[0]?.tierId ?? 1)); setYieldUnits(String(row.yields[0]?.units ?? 1));
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad));
  }, [params.id]);

  const save = async () => {
    if (new Set(items.map((item) => item.ingredientId)).size !== items.length) {
      setError("Each ingredient can appear only once in a recipe.");
      return;
    }
    try {
      await apiFetch(`/recipes/${params.id}`, { method: "PUT", body: JSON.stringify({ name, productId: Number(productId), overheadCostRwf: overhead, items, yields: [{ tierId: Number(tierId), units: Number(yieldUnits) }] }) });
      router.push(`/recipes/${params.id}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Recipe could not save."); }
  };

  return <section><PageHeader title="Edit recipe" back={`/recipes/${params.id}`} /><div className="grid gap-4 p-4 md:max-w-2xl md:p-6">{error ? <ErrorState message={error} onRetry={() => setError("")} /> : recipe === null ? <Skeleton className="h-28" /> : <><InputRow label="Recipe name"><input className="min-h-12 rounded-xl border border-mist px-3" value={name} onChange={(event) => setName(event.target.value)} /></InputRow><InputRow label="Product ID"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={productId} onChange={(event) => setProductId(event.target.value)} /></InputRow><InputRow label="Overhead cost"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={overhead} onChange={(event) => setOverhead(event.target.value)} /></InputRow><div className="grid gap-2"><h2 className="font-heading text-xl">Ingredients</h2>{items.map((item, index) => <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" aria-label="Ingredient ID" value={item.ingredientId} onChange={(event) => { const next = [...items]; next[index] = { ...item, ingredientId: Number(event.target.value) }; setItems(next); }} /><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" aria-label="Quantity in base units" value={item.qtyBase} onChange={(event) => { const next = [...items]; next[index] = { ...item, qtyBase: event.target.value }; setItems(next); }} /><button type="button" className="min-h-12 min-w-12 text-berry" aria-label="Remove ingredient" onClick={() => setItems(items.filter((_, itemIndex) => itemIndex !== index))}>x</button></div>)}<button type="button" className="min-h-12 rounded-xl border border-mist" onClick={() => setItems([...items, { ingredientId: 1, qtyBase: "0" }])}>Add ingredient</button></div><InputRow label="Tier ID"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={tierId} onChange={(event) => setTierId(event.target.value)} /></InputRow><InputRow label="Yield per tier"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={yieldUnits} onChange={(event) => setYieldUnits(event.target.value)} /></InputRow></>}</div><StickyActionBar><button type="button" className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={() => void save()} disabled={recipe === null}>Save recipe</button></StickyActionBar></section>;
}
