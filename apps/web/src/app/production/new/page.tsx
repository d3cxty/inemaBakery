"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { EmptyState, ErrorState, InputRow, NameSelect, SegmentedControl, Skeleton, StatusBadge, Toast } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { copy } from "../../../lib/copy";
import { formatMoney } from "../../../lib/format";
import { toNameOptions } from "../../../lib/options";
import { calculateReversePreview } from "../../../lib/task13";

type Preview = { lines: Array<{ ingredientId: number; qtyBase: string; lineCost: string | null }>; totalCost: string; warnings: Array<{ ingredientId: number; name: string; need: string; have: string }> };
type Recipe = { id: number; name: string };

export default function NewProductionPage() {
  const [mode, setMode] = useState("Default base batch");
  const [recipeId, setRecipeId] = useState("");
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [recipesError, setRecipesError] = useState("");
  const [scale, setScale] = useState("1");
  const [targetUnits, setTargetUnits] = useState("40");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [saveAsTemplate, setSaveAsTemplate] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const modeValue = mode === "Default base batch" ? "default" : mode === "Inline override" ? "inline_override" : mode === "Custom batch" ? "custom" : "reverse_calculator";

  const loadRecipes = async () => {
    setRecipesError("");
    try {
      const rows = await apiFetch<Recipe[]>("/recipes");
      setRecipes(rows);
      setRecipeId((current) => current || (rows[0] ? String(rows[0].id) : ""));
    } catch (reason) {
      setRecipesError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    }
  };

  useEffect(() => { void loadRecipes(); }, []);

  const loadPreview = async () => {
    if (!recipeId) return;
    try {
      setPreview(await apiFetch<Preview>("/production/preview", { method: "POST", body: JSON.stringify({ mode: modeValue, recipeId: Number(recipeId), scale, targetUnits: modeValue === "reverse_calculator" ? Number(targetUnits) : undefined }) }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.form.previewFailed);
    }
  };
  useEffect(() => { void loadPreview(); }, [mode, recipeId, scale, targetUnits]);

  const save = async () => {
    if (!recipeId) return;
    try {
      await apiFetch("/production", { method: "POST", body: JSON.stringify({ mode: modeValue, recipeId: Number(recipeId), scale, targetUnits: modeValue === "reverse_calculator" ? Number(targetUnits) : undefined, saveAsTemplate: modeValue === "inline_override" ? saveAsTemplate : false }) });
      setToast(copy.screens.batchSaved);
      setTimeout(() => setToast(""), 4000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.form.saveFailed);
    }
  };
  const reverse = modeValue === "reverse_calculator" ? calculateReversePreview(Number(targetUnits), 40, "1000", preview?.totalCost ? preview.totalCost : null) : null;

  const recipeField = recipesError ? <ErrorState message={recipesError} onRetry={() => void loadRecipes()} /> :
    recipes === null ? <Skeleton className="h-12" /> :
      recipes.length === 0 ? <EmptyState message={copy.form.noRecipes} action={<Link href="/recipes/new" className="min-h-12 rounded-xl bg-leaf px-4 py-3 text-surface">{copy.form.addRecipe}</Link>} /> :
        <InputRow label={copy.form.recipeName}><NameSelect ariaLabel={copy.form.recipeName} placeholder={copy.form.chooseRecipe} value={recipeId} onChange={setRecipeId} options={toNameOptions(recipes)} /></InputRow>;

  return (
    <section>
      <PageHeader title={copy.form.logABatch} back="/production" />
      <div className="grid gap-4 p-4 md:max-w-2xl md:p-6">
        <SegmentedControl options={["Default base batch", "Inline override", "Custom batch", "Reverse calculator"]} value={mode} onChange={setMode} />
        {recipeField}
        {modeValue === "inline_override" ? <>
          <div className="rounded-xl border border-mist bg-surface p-4">
            <label className="flex min-h-12 items-center gap-3"><input type="checkbox" className="h-5 w-5" checked={saveAsTemplate} onChange={(event) => setSaveAsTemplate(event.target.checked)} />{copy.screens.saveTemplate}</label>
            <p className="text-sm text-ink-muted">{copy.screens.templateRunOnly}</p>
          </div>
          <InputRow label={copy.form.ingredientScale}><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={scale} onChange={(event) => setScale(event.target.value)} /></InputRow>
        </> : modeValue === "reverse_calculator" ? <>
          <InputRow label={copy.form.targetUnits}><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={targetUnits} onChange={(event) => setTargetUnits(event.target.value)} /></InputRow>
          {reverse ? <div className="rounded-xl border border-mist bg-surface p-4"><p className="text-sm text-ink-muted">Scale {reverse.scale}</p><p className="mt-1 font-tabular">Scaled quantity {reverse.quantityBase}</p>{reverse.estimatedCost ? <p className="font-tabular">Estimated cost {formatMoney(reverse.estimatedCost)}</p> : null}</div> : null}
        </> : <InputRow label={copy.form.scale}><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={scale} onChange={(event) => setScale(event.target.value)} /></InputRow>}
        <div className="grid gap-2">
          {error ? <ErrorState message={error} onRetry={() => void loadPreview()} /> :
            preview === null ? <Skeleton className="h-24" /> :
              preview.warnings.length ? <div className="rounded-xl border border-berry bg-berry-soft p-4 text-berry"><p className="font-medium">{copy.screens.lowStockWarning}</p>{preview.warnings.map((row) => <p key={row.ingredientId} className="text-sm">{row.name}: need {row.need}, have {row.have}</p>)}</div> :
                <StatusBadge status="ok" label={copy.form.stockEnough} />}
          {preview ? <div className="rounded-xl border border-mist bg-surface p-4"><p className="text-sm text-ink-muted">{copy.form.estimatedBatchCost}</p><p className="mt-1 font-heading text-2xl font-tabular">{formatMoney(preview.totalCost)}</p></div> : null}
        </div>
      </div>
      <StickyActionBar><button className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={() => void save()}>{copy.form.logBatch}</button></StickyActionBar>
      {toast ? <Toast message={toast} /> : null}
    </section>
  );
}
