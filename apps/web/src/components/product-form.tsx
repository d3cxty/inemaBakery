"use client";

import { useState, type FormEvent } from "react";
import { StickyActionBar } from "./app-shell";
import { ErrorState, InputRow } from "./ui";
import { copy } from "../lib/copy";

export type ProductFormValues = { name: string; active: boolean };

type ProductFormProps = {
  mode: "create" | "edit";
  initial?: ProductFormValues;
  onSubmit: (values: ProductFormValues) => void | Promise<void>;
  submitLabel: string;
};

const fieldClass = "min-h-12 w-full rounded-xl border border-mist bg-surface px-3";

export function ProductForm({ mode, initial, onSubmit, submitLabel }: ProductFormProps) {
  const [values, setValues] = useState<ProductFormValues>(initial ?? { name: "", active: true });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    const name = values.name.trim();
    if (!name || name.length > 100) {
      setError(copy.products.invalidName);
      return;
    }
    setSaving(true);
    try {
      await onSubmit({ name, active: values.active });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.products.invalidName);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="grid gap-4" onSubmit={(event) => void submit(event)} noValidate>
      <InputRow label={copy.products.name}>
        <input className={fieldClass} autoComplete="off" maxLength={100} value={values.name} onChange={(event) => setValues((current) => ({ ...current, name: event.target.value }))} />
      </InputRow>
      {mode === "edit" ? (
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" className="h-5 w-5" checked={values.active} onChange={(event) => setValues((current) => ({ ...current, active: event.target.checked }))} />
          {copy.products.active}
        </label>
      ) : null}
      {error ? <ErrorState message={error} /> : null}
      <StickyActionBar><button type="submit" className="min-h-12 w-full rounded-xl bg-leaf text-surface disabled:opacity-60" disabled={saving}>{submitLabel}</button></StickyActionBar>
    </form>
  );
}
