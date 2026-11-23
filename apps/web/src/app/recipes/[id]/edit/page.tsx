"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { batchCost, type BaseUnit } from "@inema/domain";
import { PageHeader, StickyActionBar } from "../../../../components/app-shell";
import { EmptyState, ErrorState, InputRow, NameSelect, Skeleton } from "../../../../components/ui";
import { apiFetch } from "../../../../lib/api";
import { copy } from "../../../../lib/copy";
import { formatMoney } from "../../../../lib/format";
import { toNameOptions, toTierOptions } from "../../../../lib/options";

type Product = { id: number; name: string };
type Tier = { id: number; productId?: number; productName?: string; label: string };
type Ingredient = { id: number; name: string; baseUnit: BaseUnit; unitCostRwf: string | null };
type Recipe = {
  id: number;
  name: string;
  productId: number;
  overheadCostRwf: string;
  items: Array<{ ingredientId: number; qtyBase: string }>;
  yields: Array<{ tierId: number; units: number }>;
};
type Item = { ingredientId: number; baseUnit: BaseUnit; qtyBase: string; unitCost: string };

function quantityLabel(baseUnit: BaseUnit) {
  return baseUnit === "gram" ? copy.form.quantityGram
    : baseUnit === "piece" ? copy.form.quantityPiece
      : baseUnit === "fraction" ? copy.form.quantityFraction
        : copy.form.quantityFlat;
}

export default function EditRecipePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [name, setName] = useState("");
  const [productId, setProductId] = useState("");
  const [tierId, setTierId] = useState("");
  const [products, setProducts] = useState<Product[] | null>(null);
  const [tiers, setTiers] = useState<Tier[] | null>(null);
  const [ingredients, setIngredients] = useState<Ingredient[] | null>(null);
  const [overhead, setOverhead] = useState("0");
  const [items, setItems] = useState<Item[]>([]);
  const [yieldUnits, setYieldUnits] = useState("1");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  const load = async () => {
    setLoadError("");
    try {
      const [row, productRows, tierRows, ingredientRows] = await Promise.all([
        apiFetch<Recipe>(`/recipes/${params.id}`),
        apiFetch<Product[]>("/products"),
        apiFetch<Tier[]>("/products/tiers"),
        apiFetch<Ingredient[]>("/ingredients")
      ]);
      const usableProducts = productRows.filter((entry) => entry.id > 0);
      setRecipe(row);
      setName(row.name);
      setProductId(String(row.productId));
      setOverhead(row.overheadCostRwf);
      setTierId(String(row.yields[0]?.tierId ?? ""));
      setYieldUnits(String(row.yields[0]?.units ?? 1));
      setProducts(usableProducts);
      setTiers(tierRows);
      setIngredients(ingredientRows);
      setItems(row.items.map((item) => {
        const ingredient = ingredientRows.find((entry) => entry.id === item.ingredientId);
        return { ingredientId: item.ingredientId, baseUnit: ingredient?.baseUnit ?? "gram", qtyBase: item.qtyBase, unitCost: ingredient?.unitCostRwf ?? "" };
      }));
    } catch (reason) {
      setLoadError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    }
  };

  useEffect(() => { void load(); }, [params.id]);

  const selectedProduct = products?.find((entry) => entry.id === Number(productId));
  const productOptions = toNameOptions(products ?? []);
  const ingredientOptions = toNameOptions(ingredients ?? []);
  const tierOptions = toTierOptions((tiers ?? []).filter((tier) => tier.productId !== undefined ? tier.productId === Number(productId) : tier.productName === selectedProduct?.name));

  const changeProduct = (value: string) => {
    setProductId(value);
    const product = products?.find((entry) => entry.id === Number(value));
    const nextTier = (tiers ?? []).find((tier) => tier.productId === Number(value) || tier.productName === product?.name);
    setTierId(nextTier ? String(nextTier.id) : "");
  };

  const changeIngredient = (index: number, value: string) => {
    const ingredient = ingredients?.find((entry) => entry.id === Number(value));
    if (!ingredient) return;
    const next = [...items];
    next[index] = { ...next[index], ingredientId: ingredient.id, baseUnit: ingredient.baseUnit, unitCost: ingredient.unitCostRwf ?? "" };
    setItems(next);
  };

  const addItem = () => {
    const first = ingredientOptions[0];
    const ingredient = ingredients?.find((entry) => String(entry.id) === first?.value);
    if (!ingredient) return;
    setItems([...items, { ingredientId: ingredient.id, baseUnit: ingredient.baseUnit, qtyBase: "0", unitCost: ingredient.unitCostRwf ?? "" }]);
  };

  const preview = batchCost(items.map((item) => ({ ingredientId: item.ingredientId, qtyBase: item.qtyBase, unitCost: item.unitCost || null })), overhead);

  const save = async () => {
    if (!productId || !tierId) {
      setError(copy.form.chooseTier);
      return;
    }
    if (new Set(items.map((item) => item.ingredientId)).size !== items.length) {
      setError(copy.form.duplicateIngredient);
      return;
    }
    try {
      await apiFetch(`/recipes/${params.id}`, { method: "PUT", body: JSON.stringify({ name, productId: Number(productId), overheadCostRwf: overhead, items: items.map(({ ingredientId, qtyBase }) => ({ ingredientId, qtyBase })), yields: [{ tierId: Number(tierId), units: Number(yieldUnits) }] }) });
      router.push(`/recipes/${params.id}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.form.recipeCouldNotSave);
    }
  };

  return (
    <section>
      <PageHeader title={copy.form.editRecipe} back={`/recipes/${params.id}`} />
      <div className="grid gap-4 p-4 md:max-w-2xl md:p-6">
        {loadError ? <ErrorState message={loadError} onRetry={() => void load()} /> :
          recipe === null || products === null || tiers === null || ingredients === null ? <Skeleton className="h-28" /> :
            <>
              <label className="grid gap-2">{copy.form.recipeName}<input className="min-h-12 rounded-xl border border-mist px-3" value={name} onChange={(event) => setName(event.target.value)} /></label>
              {productOptions.length === 0 ? <EmptyState message={copy.form.noProducts} /> :
                <InputRow label={copy.form.product}><NameSelect ariaLabel={copy.form.product} placeholder={copy.form.chooseProduct} value={productId} onChange={changeProduct} options={productOptions} /></InputRow>}
              <InputRow label={copy.form.tier}><NameSelect ariaLabel={copy.form.tier} placeholder={copy.form.chooseTier} value={tierId} onChange={setTierId} options={tierOptions} /></InputRow>
              <InputRow label={copy.form.yieldPerTier}><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={yieldUnits} onChange={(event) => setYieldUnits(event.target.value)} /></InputRow>
              <div className="grid gap-2">
                <h2 className="font-heading text-xl">{copy.form.ingredients}</h2>
                {ingredientOptions.length === 0 ? <EmptyState message={copy.form.noIngredients} /> :
                  items.map((item, index) => (
                    <div key={index} className="grid gap-2 rounded-xl border border-mist bg-surface p-3">
                      <NameSelect ariaLabel={copy.form.chooseIngredient} placeholder={copy.form.chooseIngredient} value={String(item.ingredientId)} onChange={(value) => changeIngredient(index, value)} options={ingredientOptions} />
                      <label className="grid gap-1 text-sm">
                        {quantityLabel(item.baseUnit)}
                        <input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" aria-label={quantityLabel(item.baseUnit)} value={item.qtyBase} onChange={(event) => { const next = [...items]; next[index] = { ...item, qtyBase: event.target.value }; setItems(next); }} />
                      </label>
                      {item.baseUnit === "gram" ? <p className="text-sm text-ink-muted">{copy.form.gramConversion}</p> : null}
                      <button type="button" className="min-h-12 min-w-12 text-berry" aria-label={copy.form.removeIngredient} onClick={() => setItems(items.filter((_, itemIndex) => itemIndex !== index))}>×</button>
                    </div>
                  ))}
                <button type="button" className="min-h-12 rounded-xl border border-mist" onClick={addItem} disabled={ingredientOptions.length === 0}>{copy.form.addIngredient}</button>
              </div>
              <InputRow label={copy.form.overheadCost}><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={overhead} onChange={(event) => setOverhead(event.target.value)} /></InputRow>
              <div className="rounded-xl bg-leaf-soft p-4"><p>{copy.form.batchCost}: {formatMoney(preview.totalCost)}</p>{!preview.complete ? <p className="text-berry">{copy.form.missingPrices}</p> : null}</div>
              {error ? <p className="text-berry">{error}</p> : null}
            </>}
      </div>
      <StickyActionBar><button className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={() => void save()} disabled={recipe === null}>{copy.form.saveRecipe}</button></StickyActionBar>
    </section>
  );
}
