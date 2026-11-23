"use client";

import { Decimal } from "decimal.js";
import { useState, type FormEvent } from "react";
import { StickyActionBar } from "./app-shell";
import { Icon } from "./icons";
import { EmptyState, ErrorState, InputRow, NameSelect } from "./ui";
import { copy } from "../lib/copy";
import type { NameOption } from "../lib/options";

export type ProductLine = { ingredientId: number; qtyBase: string; note: string };
export type ProductFormValues = { name: string; priceRwf: string; active: boolean; overheadCostRwf: string; ingredients: ProductLine[] };
export type ProductPayload = Omit<ProductFormValues, "priceRwf" | "ingredients"> & {
  priceRwf: string | null;
  ingredients: Array<{ ingredientId: number; qtyBase: string; note?: string }>;
};

type ProductFormProps = {
  mode: "create" | "edit";
  initial?: ProductFormValues;
  ingredientOptions: NameOption[];
  onSubmit: (values: ProductPayload) => void | Promise<void>;
  submitLabel: string;
};

const fieldClass = "min-h-12 w-full rounded-xl border border-mist bg-surface px-3";

function isPositiveDecimal(value: string) {
  if (!/^\d+(\.\d+)?$/.test(value.trim())) return false;
  try {
    return new Decimal(value.trim()).gt(0);
  } catch {
    return false;
  }
}

export function ProductForm({ mode, initial, ingredientOptions, onSubmit, submitLabel }: ProductFormProps) {
  const [values, setValues] = useState<ProductFormValues>(initial ?? { name: "", priceRwf: "", active: true, overheadCostRwf: "0", ingredients: [] });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const setLine = (index: number, patch: Partial<ProductLine>) => {
    setValues((current) => ({
      ...current,
      ingredients: current.ingredients.map((line, position) => position === index ? { ...line, ...patch } : line)
    }));
  };

  const addLine = () => {
    const first = ingredientOptions[0];
    if (!first) return;
    setValues((current) => ({
      ...current,
      ingredients: [...current.ingredients, { ingredientId: Number(first.value), qtyBase: "1", note: "" }]
    }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const name = values.name.trim();
    const price = values.priceRwf.trim();
    const overheadCostRwf = values.overheadCostRwf.trim() || "0";
    if (!name || name.length > 100) {
      setError(copy.products.invalidName);
      return;
    }
    if (price !== "" && !/^\d+(\.\d{1,2})?$/.test(price)) {
      setError(copy.products.invalidPrice);
      return;
    }
    if (!/^-?\d+(\.\d+)?$/.test(overheadCostRwf)) {
      setError(copy.production.invalidNumber);
      return;
    }
    if (values.ingredients.some((line) => !isPositiveDecimal(line.qtyBase))) {
      setError(copy.production.invalidNumber);
      return;
    }
    if (new Set(values.ingredients.map((line) => line.ingredientId)).size !== values.ingredients.length) {
      setError(copy.form.duplicateIngredient);
      return;
    }

    const payload: ProductPayload = {
      name,
      priceRwf: values.priceRwf.trim() === "" ? null : values.priceRwf.trim(),
      active: values.active,
      overheadCostRwf: values.overheadCostRwf.trim() || "0",
      ingredients: values.ingredients.map((line) => ({
        ingredientId: line.ingredientId,
        qtyBase: line.qtyBase.trim(),
        ...(line.note.trim() ? { note: line.note.trim() } : {})
      }))
    };
    setSaving(true);
    try {
      await onSubmit(payload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.form.recipeCouldNotSave);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="grid gap-4" onSubmit={(event) => void submit(event)} noValidate>
      <InputRow label={copy.products.name}>
        <input className={fieldClass} autoComplete="off" maxLength={100} value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} />
      </InputRow>
      <InputRow label={copy.products.price} helper={values.priceRwf.trim() === "" ? copy.priceMissing : undefined}>
        <input className={fieldClass} inputMode="decimal" autoComplete="off" value={values.priceRwf} onChange={(event) => setValues((current) => ({ ...current, priceRwf: event.target.value }))} />
      </InputRow>
      {mode === "edit" ? (
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="h-5 w-5" checked={values.active} onChange={(event) => setValues((current) => ({ ...current, active: event.target.checked }))} />
          {copy.products.active}
        </label>
      ) : null}
      <div className="grid gap-2">
        <h2 className="font-heading text-xl">{copy.products.ingredients}</h2>
        <p className="text-sm text-ink-muted">{copy.products.recipeHint}</p>
        {ingredientOptions.length === 0 ? <EmptyState icon="ingredient" message={copy.form.noIngredients} /> : null}
        {values.ingredients.map((line, index) => (
          <div key={`${line.ingredientId}-${index}`} className="grid gap-2 rounded-xl border border-mist bg-surface p-3">
            <NameSelect ariaLabel={`${copy.form.chooseIngredient} ${index + 1}`} placeholder={copy.form.chooseIngredient} value={String(line.ingredientId)} onChange={(value) => setLine(index, { ingredientId: Number(value) })} options={ingredientOptions} />
            <InputRow label={copy.products.quantity}>
              <input className={fieldClass} inputMode="decimal" autoComplete="off" value={line.qtyBase} onChange={(event) => setLine(index, { qtyBase: event.target.value })} />
            </InputRow>
            <p className="text-sm text-ink-muted">{copy.form.gramConversion}</p>
            <InputRow label={copy.products.note}>
              <input className={fieldClass} maxLength={200} value={line.note} onChange={(event) => setLine(index, { note: event.target.value })} />
            </InputRow>
            <button type="button" className="min-h-12 min-w-12 text-berry" aria-label={`${copy.products.removeIngredient} ${index + 1}`} onClick={() => setValues((current) => ({ ...current, ingredients: current.ingredients.filter((_, position) => position !== index) }))}>
              <Icon name="remove" size={20} />
            </button>
          </div>
        ))}
        <button type="button" className="min-h-12 rounded-xl border border-mist" disabled={ingredientOptions.length === 0} onClick={addLine}>{copy.products.addIngredient}</button>
      </div>
      <InputRow label={copy.form.overheadCost}>
        <input className={fieldClass} inputMode="decimal" autoComplete="off" value={values.overheadCostRwf} onChange={(event) => setValues((current) => ({ ...current, overheadCostRwf: event.target.value }))} />
      </InputRow>
      {error ? <ErrorState message={error} /> : null}
      <StickyActionBar variant="sheet"><button type="submit" className="min-h-12 w-full rounded-xl bg-leaf text-surface disabled:opacity-60" disabled={saving}>{submitLabel}</button></StickyActionBar>
    </form>
  );
}
