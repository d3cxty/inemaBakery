"use client";

import { useState } from "react";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { ErrorState, SegmentedControl, StatusBadge } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";

export default function NewProductionPage() {
  const [recipeId, setRecipeId] = useState("1");
  const [scale, setScale] = useState("1");
  const [requirements, setRequirements] = useState<Array<{ name: string; need: string; have: string; shortfall: string }> | null>(null);
  const [error, setError] = useState("");
  const preview = async () => { try { setRequirements(await apiFetch(`/production/preview?recipeId=${recipeId}&scale=${scale}`)); } catch (reason) { setError(reason instanceof Error ? reason.message : "Requirements could not load."); } };
  return <section><PageHeader title="Log a batch" back="/production" /><div className="grid gap-4 p-4 md:max-w-2xl md:p-6"><label className="grid gap-2">Recipe ID<input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={recipeId} onChange={(event) => setRecipeId(event.target.value)} onBlur={preview} /></label><SegmentedControl options={["0.5", "1", "2"]} value={scale} onChange={(value) => { setScale(value); void preview(); }} /><div className="grid gap-2">{error ? <ErrorState message={error} /> : requirements?.map((row) => <div key={row.name} className="flex items-center gap-3 rounded-xl border border-mist bg-surface p-4"><span className="flex-1">{row.name}<span className="block text-sm text-ink-muted">Need {row.need} / Have {row.have}</span></span><StatusBadge status={row.shortfall === "0" ? "ok" : "low"} label={row.shortfall === "0" ? "Enough" : `Short ${row.shortfall}`} /></div>)}</div></div><StickyActionBar><button className="min-h-12 w-full rounded-xl bg-leaf text-surface disabled:opacity-50" disabled={requirements?.some((row) => row.shortfall !== "0") !== false}>Log batch</button></StickyActionBar></section>;
}
