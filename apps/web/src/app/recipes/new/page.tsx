"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { apiFetch } from "../../../lib/api";
import { batchCost } from "@inema/domain";

export default function NewRecipePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [productId, setProductId] = useState("1");
  const [overhead, setOverhead] = useState("0");
  const [error, setError] = useState("");
  const [items, setItems] = useState<Array<{ ingredientId: number; qtyBase: string; unitCost: string }>>([]);
  const [yieldUnits, setYieldUnits] = useState("1");
  const preview = batchCost(items.map((item) => ({ ingredientId: item.ingredientId, qtyBase: item.qtyBase, unitCost: item.unitCost })), overhead);
  const save = async () => {
    if (new Set(items.map((item) => item.ingredientId)).size !== items.length) {
      setError("Each ingredient can appear only once in a recipe.");
      return;
    }
    try { await apiFetch("/recipes", { method: "POST", body: JSON.stringify({ name, productId: Number(productId), overheadCostRwf: overhead, items: items.map(({ ingredientId, qtyBase }) => ({ ingredientId, qtyBase })), yields: [{ tierId: Number(productId), units: Number(yieldUnits) }] }) }); router.push("/recipes"); } catch (reason) { setError(reason instanceof Error ? reason.message : "Recipe could not save."); }
  };
  const addItem = () => setItems([...items, { ingredientId: 1, qtyBase: "0", unitCost: "0" }]);
  return <section><PageHeader title="New recipe" back="/recipes" /><div className="grid gap-4 p-4 md:max-w-2xl md:p-6">
    <label className="grid gap-2">Recipe name<input className="min-h-12 rounded-xl border border-mist px-3" value={name} onChange={(event) => setName(event.target.value)} /></label>
    <label className="grid gap-2">Product ID<input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={productId} onChange={(event) => setProductId(event.target.value)} /></label>
    <label className="grid gap-2">Yield per tier<input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={yieldUnits} onChange={(event) => setYieldUnits(event.target.value)} /></label>
    <div className="grid gap-2"><h2 className="font-heading text-xl">Ingredients</h2>{items.map((item, index) => <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" aria-label="Ingredient ID" value={item.ingredientId} onChange={(event) => { const next = [...items]; next[index] = { ...item, ingredientId: Number(event.target.value) }; setItems(next); }} /><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" aria-label="Quantity in base units" value={item.qtyBase} onChange={(event) => { const next = [...items]; next[index] = { ...item, qtyBase: event.target.value }; setItems(next); }} /><button className="min-h-12 min-w-12 text-berry" aria-label="Remove ingredient" onClick={() => setItems(items.filter((_, itemIndex) => itemIndex !== index))}>×</button></div>)}<button className="min-h-12 rounded-xl border border-mist" onClick={addItem}>Add ingredient</button></div>
    <label className="grid gap-2">Overhead cost<input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={overhead} onChange={(event) => setOverhead(event.target.value)} /></label>
    <div className="rounded-xl bg-leaf-soft p-4"><p>Batch cost: RWF {preview.totalCost.toDecimalPlaces(2).toString()}</p><p>Per unit: RWF {preview.totalCost.dividedBy(Math.max(1, Number(yieldUnits))).toDecimalPlaces(2).toString()}</p>{!preview.complete ? <p className="text-berry">Price missing for one or more ingredients.</p> : null}</div>
    {error ? <p className="text-berry">{error}</p> : null}</div><StickyActionBar><button className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={save}>Save recipe</button></StickyActionBar></section>;
}
