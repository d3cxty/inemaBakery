"use client";

import { ingredientWriteSchema, type PurchaseUnitType } from "@inema/domain";
import { useState, type FormEvent } from "react";
import { StickyActionBar } from "./app-shell";
import { ErrorState, InputRow } from "./ui";
import { copy } from "../lib/copy";
import { ingredientFormPreview, type IngredientFormValues } from "../lib/ingredient-form";
import { needsPurchaseUnitSize } from "../lib/stock-actions";

type PacketBaseValue = NonNullable<IngredientFormValues["packetBase"]>;

type IngredientFormProps = {
  mode: "create" | "edit";
  initial?: IngredientFormValues;
  onSubmit: (values: IngredientFormValues) => void | Promise<void>;
  submitLabel: string;
};

const fieldClass = "min-h-12 w-full rounded-xl border border-mist bg-surface px-3";
const purchaseUnitTypes: PurchaseUnitType[] = ["kg", "g", "sack", "packet", "carton", "litre", "ml", "piece", "tray"];

function optional(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function toWriteValues(values: IngredientFormValues, mode: "create" | "edit"): IngredientFormValues {
  const size = optional(values.size);
  const packetBase = values.purchaseUnitType === "packet" ? values.packetBase : undefined;
  const packetShare = values.purchaseUnitType === "packet" ? optional(values.packetShare) : undefined;
  const price = optional(values.purchasePriceRwf);
  const threshold = optional(values.lowStockThreshold);
  const startingStock = mode === "create" ? optional(values.startingStock) : undefined;
  return {
    name: values.name.trim(),
    purchaseUnitType: values.purchaseUnitType,
    ...(size && !packetShare ? { size } : {}),
    ...(packetBase ? { packetBase } : {}),
    ...(packetShare ? { packetShare } : {}),
    ...(price ? { purchasePriceRwf: price } : {}),
    ...(threshold ? { lowStockThreshold: threshold } : {}),
    ...(startingStock ? { startingStock } : {})
  };
}

export function IngredientForm({ mode, initial, onSubmit, submitLabel }: IngredientFormProps) {
  const [values, setValues] = useState<IngredientFormValues>(initial ?? { name: "", purchaseUnitType: "kg" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const preview = ingredientFormPreview(values);

  const update = (patch: Partial<IngredientFormValues>) => setValues((current) => ({ ...current, ...patch }));

  const chooseUnit = (purchaseUnitType: PurchaseUnitType) => setValues((current) => ({
    ...current,
    purchaseUnitType,
    ...(needsPurchaseUnitSize(purchaseUnitType) ? {} : { size: undefined }),
    ...(purchaseUnitType === "packet" ? {} : { packetBase: undefined, packetShare: undefined })
  }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const payload = toWriteValues(values, mode);
    const parsed = ingredientWriteSchema.safeParse(payload);
    if (!parsed.success) {
      setError(copy.form.ingredientInvalid);
      return;
    }
    setSaving(true);
    try {
      await onSubmit(parsed.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.form.ingredientInvalid);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="grid gap-4" onSubmit={(event) => void submit(event)} noValidate>
      <div className="grid gap-4 md:grid-cols-2">
        <InputRow label={copy.form.nameLabel}>
          <input className={fieldClass} autoComplete="off" maxLength={100} value={values.name} onChange={(event) => update({ name: event.target.value })} />
        </InputRow>
        <InputRow label={copy.form.purchaseUnit}>
          <select className={fieldClass} aria-label={copy.form.purchaseUnit} value={values.purchaseUnitType} onChange={(event) => chooseUnit(event.target.value as PurchaseUnitType)}>
            {purchaseUnitTypes.map((type) => <option key={type} value={type}>{copy.form.purchaseUnits[type]}</option>)}
          </select>
        </InputRow>
        {needsPurchaseUnitSize(values.purchaseUnitType) ? (
          <InputRow label={copy.form.quantityLabel}>
            <input className={`${fieldClass} font-tabular`} inputMode="decimal" autoComplete="off" value={values.size ?? ""} onFocus={(event) => event.currentTarget.select()} onChange={(event) => update({ size: event.target.value, packetShare: undefined })} />
          </InputRow>
        ) : null}
        {values.purchaseUnitType === "packet" ? (
          <>
            <InputRow label={copy.form.packetContents}>
              <select className={fieldClass} aria-label={copy.form.packetContents} value={values.packetBase ?? "g"} onChange={(event) => update({ packetBase: event.target.value as PacketBaseValue })}>
                {(Object.keys(copy.form.packetBases) as PacketBaseValue[]).map((base) => <option key={base} value={base}>{copy.form.packetBases[base]}</option>)}
              </select>
            </InputRow>
            <InputRow label={copy.form.packetShare} helper={copy.form.packetShareHint}>
              <input className={`${fieldClass} font-tabular`} inputMode="decimal" autoComplete="off" value={values.packetShare ?? ""} onFocus={(event) => event.currentTarget.select()} onChange={(event) => update({ packetShare: event.target.value, size: undefined })} />
            </InputRow>
          </>
        ) : null}
        <InputRow label={copy.form.purchasePriceLabel} helper={mode === "edit" ? copy.form.priceKeepHint : undefined}>
          <input className={`${fieldClass} font-tabular`} inputMode="decimal" autoComplete="off" value={values.purchasePriceRwf ?? ""} onFocus={(event) => event.currentTarget.select()} onChange={(event) => update({ purchasePriceRwf: event.target.value })} />
        </InputRow>
        <InputRow label={copy.form.lowStockThreshold}>
          <input className={`${fieldClass} font-tabular`} inputMode="decimal" autoComplete="off" value={values.lowStockThreshold ?? ""} onFocus={(event) => event.currentTarget.select()} onChange={(event) => update({ lowStockThreshold: event.target.value })} />
        </InputRow>
        {mode === "create" ? (
          <InputRow label={copy.form.startingStock}>
            <input className={`${fieldClass} font-tabular`} inputMode="decimal" autoComplete="off" value={values.startingStock ?? ""} onFocus={(event) => event.currentTarget.select()} onChange={(event) => update({ startingStock: event.target.value })} />
          </InputRow>
        ) : null}
      </div>
      <p className="rounded-xl bg-leaf-soft p-4 text-sm text-ink font-tabular">
        {preview.conversion}<span className="text-ink-muted"> · {preview.cost}</span>
      </p>
      {error ? <ErrorState message={error} /> : null}
      <StickyActionBar variant="sheet">
        <button type="submit" className="min-h-12 w-full rounded-xl bg-leaf text-surface disabled:opacity-60" disabled={saving}>{submitLabel}</button>
      </StickyActionBar>
    </form>
  );
}
