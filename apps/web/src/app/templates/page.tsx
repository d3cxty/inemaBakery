"use client";

import { Decimal } from "decimal.js";
import { useEffect, useState } from "react";
import { PageHeader, StickyActionBar, type PublicRole } from "../../components/app-shell";
import { Icon } from "../../components/icons";
import { BottomSheet, EmptyState, ErrorState, InputRow, Money, NameSelect, QtyStepper, Skeleton, Toast, useDisclosure } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";
import { toNameOptions, toProductOptions } from "../../lib/options";

type Product = { id: number; name: string; priceRwf?: string | null };
type Ingredient = { id: number; name: string };
type Template = {
  id: number;
  name: string;
  overheadCostRwf: string;
  lines: Array<{ ingredientId: number; qtyBase: string; note: string | null }>;
  outputs: Array<{ productId: number; units: number }>;
};
type TemplateLine = { ingredientId: number; qtyBase: string; note: string };
type TemplateOutput = { productId: number; units: string };
type TemplateFormValues = { name: string; overheadCostRwf: string; lines: TemplateLine[]; outputs: TemplateOutput[] };
type TemplatePayload = {
  name: string;
  overheadCostRwf: string;
  lines: Array<{ ingredientId: number; qtyBase: string; note?: string }>;
  outputs: Array<{ productId: number; units: number }>;
};

const fieldClass = "min-h-12 w-full rounded-xl border border-mist bg-surface px-3";

function isDecimal(value: string) {
  if (!/^-?\d+(\.\d+)?$/.test(value.trim())) return false;
  try {
    return new Decimal(value.trim()).isFinite();
  } catch {
    return false;
  }
}

function isPositiveDecimal(value: string) {
  if (!/^\d+(\.\d+)?$/.test(value.trim())) return false;
  try {
    return new Decimal(value.trim()).gt(0);
  } catch {
    return false;
  }
}

function isPositiveInteger(value: string) {
  return /^[1-9]\d*$/.test(value.trim());
}

export default function TemplatesPage() {
  const [role, setRole] = useState<PublicRole | undefined>();
  const [products, setProducts] = useState<Product[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [templates, setTemplates] = useState<Template[] | null>(null);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [toast, setToast] = useState("");
  const [editing, setEditing] = useState<Template | null>(null);
  const [deleting, setDeleting] = useState<Template | null>(null);
  const [form, setForm] = useState<TemplateFormValues>({ name: "", overheadCostRwf: "0", lines: [], outputs: [] });
  const editSheet = useDisclosure();
  const deleteSheet = useDisclosure();
  const productOptions = toProductOptions(products);
  const ingredientOptions = toNameOptions(ingredients);
  const productNames = new Map(products.map((product) => [product.id, product.name]));

  const load = () => {
    setError("");
    return apiFetch<{ user: { role: PublicRole } }>("/auth/me").then(async (auth) => {
      setRole(auth.user.role);
      if (auth.user.role !== "admin") return;
      const [templateRows, productRows, ingredientRows] = await Promise.all([
        apiFetch<Template[]>("/batch-templates"),
        apiFetch<Product[]>("/products"),
        apiFetch<Ingredient[]>("/ingredients")
      ]);
      setTemplates(templateRows);
      setProducts(productRows);
      setIngredients(ingredientRows);
    }).catch((reason: unknown) => {
      setRole(undefined);
      setError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    });
  };

  useEffect(() => { void load(); }, []);

  const blankForm = (): TemplateFormValues => {
    const firstIngredient = ingredients[0];
    const firstProduct = products[0];
    return {
      name: "",
      overheadCostRwf: "0",
      lines: firstIngredient ? [{ ingredientId: firstIngredient.id, qtyBase: "1", note: "" }] : [],
      outputs: firstProduct ? [{ productId: firstProduct.id, units: "1" }] : []
    };
  };

  const openAdd = () => {
    setEditing(null);
    setFormError("");
    setForm(blankForm());
    editSheet.onOpen();
  };

  const openEdit = (template: Template) => {
    setEditing(template);
    setFormError("");
    setForm({
      name: template.name,
      overheadCostRwf: template.overheadCostRwf,
      lines: template.lines.map((line) => ({ ingredientId: line.ingredientId, qtyBase: line.qtyBase, note: line.note ?? "" })),
      outputs: template.outputs.map((output) => ({ productId: output.productId, units: String(output.units) }))
    });
    editSheet.onOpen();
  };

  const setLine = (index: number, patch: Partial<TemplateLine>) => {
    setForm((current) => ({
      ...current,
      lines: current.lines.map((line, position) => position === index ? { ...line, ...patch } : line)
    }));
  };

  const setOutput = (index: number, patch: Partial<TemplateOutput>) => {
    setForm((current) => ({
      ...current,
      outputs: current.outputs.map((output, position) => position === index ? { ...output, ...patch } : output)
    }));
  };

  const save = async () => {
    setFormError("");
    const name = form.name.trim();
    const overheadCostRwf = form.overheadCostRwf.trim() || "0";
    if (!name || name.length > 100) {
      setFormError(copy.products.invalidName);
      return;
    }
    if (!isDecimal(overheadCostRwf)) {
      setFormError(copy.production.invalidNumber);
      return;
    }
    if (form.lines.some((line) => !isPositiveDecimal(line.qtyBase))) {
      setFormError(copy.templates.invalid);
      return;
    }
    if (form.outputs.length === 0 || form.outputs.some((output) => !output.productId || !isPositiveInteger(output.units))) {
      setFormError(copy.templates.invalid);
      return;
    }
    if (new Set(form.outputs.map((output) => output.productId)).size !== form.outputs.length) {
      setFormError(copy.templates.invalid);
      return;
    }

    const payload: TemplatePayload = {
      name,
      overheadCostRwf,
      lines: form.lines.map((line) => ({
        ingredientId: line.ingredientId,
        qtyBase: line.qtyBase.trim(),
        ...(line.note.trim() ? { note: line.note.trim() } : {})
      })),
      outputs: form.outputs.map((output) => ({
        productId: output.productId,
        units: Number(output.units)
      }))
    };

    try {
      if (editing) {
        await apiFetch(`/batch-templates/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await apiFetch("/batch-templates", { method: "POST", body: JSON.stringify(payload) });
      }
      editSheet.onClose();
      setEditing(null);
      setToast(copy.templates.saved);
      await load();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : copy.screens.retryLoad);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setError("");
    try {
      await apiFetch(`/batch-templates/${deleting.id}`, { method: "DELETE" });
      deleteSheet.onClose();
      setDeleting(null);
      setToast(copy.templates.deleted);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.screens.retryLoad);
    }
  };

  const refresh = () => {
    setError("");
    void load();
  };

  return (
    <section>
      <PageHeader
        title={copy.templates.title}
        back="/products"
        actions={role === "admin" ? <button type="button" className="flex min-h-12 items-center gap-2 rounded-xl bg-leaf px-4 text-surface" onClick={openAdd}><Icon name="add" size={16} />{copy.templates.add}</button> : undefined}
      />
      <div className="grid gap-3 p-4 md:p-6">
        {role !== undefined && role !== "admin" ? <p className="text-sm text-ink-muted">{copy.screens.askOwner}</p> : null}
        {role === "admin" && error ? <ErrorState message={error} onRetry={refresh} /> : null}
        {role === "admin" && templates === null && !error ? <Skeleton className="h-28" /> : null}
        {role === "admin" && templates?.length === 0 && !error ? (
          <EmptyState icon="recipes" message={copy.templates.noTemplates} action={<button type="button" className="min-h-12 rounded-xl bg-leaf px-4 py-3 text-surface" onClick={openAdd}>{copy.templates.add}</button>} />
        ) : null}
        {role === "admin" && templates?.map((template) => (
          <article key={template.id} className="grid gap-3 rounded-xl border border-mist bg-surface p-4">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-2"><Icon name="recipes" className="text-leaf" /><span className="min-w-0 break-words font-medium">{template.name}</span></span>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="min-h-12 rounded-xl border border-mist px-3" onClick={() => openEdit(template)}>{copy.form.rename}</button>
                <button type="button" className="flex min-h-12 items-center gap-1 rounded-xl border border-berry px-3 text-berry" aria-label={`${copy.templates.delete} ${template.name}`} onClick={() => { setDeleting(template); setError(""); deleteSheet.onOpen(); }}><Icon name="delete" size={16} /></button>
              </div>
            </div>
            <p className="text-sm text-ink-muted">{copy.templates.overhead}: <Money value={template.overheadCostRwf} /></p>
            <div className="flex flex-wrap gap-2">
              {template.outputs.map((output, index) => (
                <span key={`${output.productId}-${index}`} className="rounded-full bg-leaf-soft px-3 py-1 text-sm text-leaf">
                  {productNames.get(output.productId) ?? copy.requests.unknownProduct} × {output.units}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
      <BottomSheet open={editSheet.open} title={editing ? copy.templates.edit : copy.templates.new} onClose={editSheet.onClose}>
        <div className="grid gap-4">
          <p className="text-sm text-ink-muted">{copy.templates.hint}</p>
          <InputRow label={copy.templates.name}>
            <input className={fieldClass} autoComplete="off" maxLength={100} placeholder={copy.templates.exampleName} value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} />
          </InputRow>
          <InputRow label={copy.templates.overhead}>
            <input className={fieldClass} inputMode="decimal" autoComplete="off" value={form.overheadCostRwf} onChange={(event) => setForm((current) => ({ ...current, overheadCostRwf: event.target.value }))} />
          </InputRow>
          <h2 className="font-heading text-lg">{copy.templates.lines}</h2>
          {ingredientOptions.length === 0 ? <EmptyState icon="ingredient" message={copy.form.noIngredients} /> : null}
          {form.lines.map((line, index) => (
            <div key={`${line.ingredientId}-${index}`} className="grid gap-2 rounded-xl border border-mist p-3">
              <NameSelect ariaLabel={`${copy.form.chooseIngredient} ${index + 1}`} value={String(line.ingredientId)} onChange={(value) => setLine(index, { ingredientId: Number(value) })} options={ingredientOptions} />
              <InputRow label={copy.products.quantity}>
                <input className={fieldClass} inputMode="decimal" autoComplete="off" value={line.qtyBase} onChange={(event) => setLine(index, { qtyBase: event.target.value })} />
              </InputRow>
              <InputRow label={copy.products.note}>
                <input className={fieldClass} maxLength={200} value={line.note} onChange={(event) => setLine(index, { note: event.target.value })} />
              </InputRow>
              <button type="button" className="min-h-12 min-w-12 text-berry" aria-label={`${copy.templates.removeLine} ${index + 1}`} onClick={() => setForm((current) => ({ ...current, lines: current.lines.filter((_, position) => position !== index) }))}><Icon name="remove" size={20} /></button>
            </div>
          ))}
          <button type="button" className="min-h-12 rounded-xl border border-mist" disabled={ingredientOptions.length === 0} onClick={() => {
            const first = ingredientOptions[0];
            if (first) setForm((current) => ({ ...current, lines: [...current.lines, { ingredientId: Number(first.value), qtyBase: "1", note: "" }] }));
          }}>{copy.templates.addLine}</button>
          <h2 className="font-heading text-lg">{copy.templates.outputs}</h2>
          {productOptions.length === 0 ? <EmptyState icon="product" message={copy.form.noProducts} /> : null}
          {form.outputs.map((output, index) => (
            <div key={`${output.productId}-${index}`} className="grid gap-2 rounded-xl border border-mist p-3">
              <NameSelect ariaLabel={`${copy.form.chooseProduct} ${index + 1}`} value={String(output.productId)} onChange={(value) => setOutput(index, { productId: Number(value) })} options={productOptions} />
              <InputRow label={copy.templates.units}>
                <QtyStepper value={Number(output.units) || 0} onChange={(units) => setOutput(index, { units: String(units) })} />
              </InputRow>
              <button type="button" className="min-h-12 min-w-12 text-berry" aria-label={`${copy.templates.removeOutput} ${index + 1}`} onClick={() => setForm((current) => ({ ...current, outputs: current.outputs.filter((_, position) => position !== index) }))}><Icon name="remove" size={20} /></button>
            </div>
          ))}
          <button type="button" className="min-h-12 rounded-xl border border-mist" disabled={productOptions.length === 0} onClick={() => {
            const first = productOptions[0];
            if (first) setForm((current) => ({ ...current, outputs: [...current.outputs, { productId: Number(first.value), units: "1" }] }));
          }}>{copy.templates.addOutput}</button>
          {formError ? <ErrorState message={formError} /> : null}
          <StickyActionBar variant="sheet"><button type="button" className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={() => void save()}>{copy.actions.save}</button></StickyActionBar>
        </div>
      </BottomSheet>
      <BottomSheet open={deleteSheet.open} title={copy.templates.delete} onClose={deleteSheet.onClose}>
        <div className="grid gap-3">
          <p>{copy.templates.deleteConfirm}</p>
          {error ? <ErrorState message={error} /> : null}
          <StickyActionBar variant="sheet">
            <div className="grid gap-2 md:grid-cols-2">
              <button type="button" className="min-h-12 rounded-xl border border-mist" onClick={deleteSheet.onClose}>{copy.templates.keep}</button>
              <button type="button" className="min-h-12 rounded-xl bg-berry text-surface" onClick={() => void remove()}>{copy.templates.delete}</button>
            </div>
          </StickyActionBar>
        </div>
      </BottomSheet>
      {toast ? <Toast message={toast} onDismiss={() => setToast("")} /> : null}
    </section>
  );
}
