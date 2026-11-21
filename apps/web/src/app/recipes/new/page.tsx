"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { apiFetch } from "../../../lib/api";

export default function NewRecipePage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [productId, setProductId] = useState("1");
  const [overhead, setOverhead] = useState("0");
  const [error, setError] = useState("");
  const save = async () => {
    try { await apiFetch("/recipes", { method: "POST", body: JSON.stringify({ name, productId: Number(productId), overheadCostRwf: overhead, items: [], yields: [] }) }); router.push("/recipes"); } catch (reason) { setError(reason instanceof Error ? reason.message : "Recipe could not save."); }
  };
  return <section><PageHeader title="New recipe" back="/recipes" /><div className="grid gap-4 p-4 md:max-w-2xl md:p-6"><label className="grid gap-2">Recipe name<input className="min-h-12 rounded-xl border border-mist px-3" value={name} onChange={(event) => setName(event.target.value)} /></label><label className="grid gap-2">Product ID<input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={productId} onChange={(event) => setProductId(event.target.value)} /></label><label className="grid gap-2">Overhead cost<input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={overhead} onChange={(event) => setOverhead(event.target.value)} /></label>{error ? <p className="text-berry">{error}</p> : null}</div><StickyActionBar><button className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={save}>Save recipe</button></StickyActionBar></section>;
}
