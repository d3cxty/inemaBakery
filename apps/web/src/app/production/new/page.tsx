"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PageHeader, StickyActionBar, type PublicRole } from "../../../components/app-shell";
import { Icon } from "../../../components/icons";
import { EmptyState, ErrorState, InputRow, NameSelect, SegmentedControl, Skeleton, StatusBadge, Toast } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { batchProfitSummary, buildBatchPayload, type BatchFormValues, type BatchPayload } from "../../../lib/batch-form";
import { copy } from "../../../lib/copy";
import { formatMoney } from "../../../lib/format";
import { toNameOptions, toTierOptions } from "../../../lib/options";

type BaseUnit = "gram" | "piece" | "fraction" | "flat";
type Ingredient = { id: number; name: string; baseUnit: BaseUnit };
type Product = { id: number; name: string };
type Tier = { id: number; productId: number; productName?: string | null; label: string; priceRwf: string };
type SourceBatch = { id: number; batchDate: string; deliveryStatus: string };
type SourceDetail = {
  saleTierId?: number | null;
  salePriceRwf?: string | null;
  saleUnits?: number | null;
  items: Array<{ ingredientId: number; qtyBase: string; note?: string | null }>;
  outputs: Array<{ tierId: number; units: number }>;
};
type Preview = {
  complete: boolean;
  totalCost?: string;
  warnings: Array<{ ingredientId: number; name: string; need: string; have: string }>;
  sale?: { profitRwf?: string | null; salePriceRwf?: string | null; saleUnits?: number | null };
};

const today = () => new Date().toISOString().slice(0, 10);

const emptyForm = (): BatchFormValues => ({
  path: "previous",
  batchDate: today(),
  lines: [],
  outputs: []
});

export default function NewProductionPage() {
  const [role, setRole] = useState<PublicRole | undefined>();
  const [ingredients, setIngredients] = useState<Ingredient[] | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [batches, setBatches] = useState<SourceBatch[]>([]);
  const [values, setValues] = useState<BatchFormValues>(emptyForm);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loadError, setLoadError] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [toast, setToast] = useState("");
  const [savedBatchId, setSavedBatchId] = useState<number | null>(null);
  const previewRequestRef = useRef(0);

  const load = () => {
    setLoadError("");
    return apiFetch<{ user: { role: PublicRole } }>("/auth/me").then(async (auth) => {
      setRole(auth.user.role);
      if (auth.user.role === "alimentation") return;
      const [ingredientRows, productRows, tierRows, batchRows] = await Promise.all([
        apiFetch<Ingredient[]>("/ingredients"),
        apiFetch<Product[]>("/products"),
        apiFetch<Tier[]>("/products/tiers"),
        apiFetch<SourceBatch[]>("/production")
      ]);
      setIngredients(ingredientRows);
      setProducts(productRows);
      setTiers(tierRows);
      setBatches(batchRows);
    }).catch((reason: unknown) => setLoadError(reason instanceof Error ? reason.message : copy.screens.retryLoad));
  };

  useEffect(() => { void load(); }, []);

  const update = (patch: Partial<BatchFormValues>) => {
    setValues((current) => ({ ...current, ...patch }));
    setPreview(null);
    setSaveError("");
    setSavedBatchId(null);
  };

  const choosePath = (choice: string) => {
    setValues((current) => ({
      ...current,
      path: choice === copy.production.previousBatch ? "previous" : "scratch",
      sourceBatchId: choice === copy.production.previousBatch ? current.sourceBatchId : undefined,
      lines: [],
      outputs: []
    }));
    setPreview(null);
    setSaveError("");
  };

  const chooseSource = async (id: string) => {
    update({ sourceBatchId: id, saleTierId: undefined, salePriceRwf: undefined, saleUnits: undefined });
    if (!id) return;
    try {
      const detail = await apiFetch<SourceDetail>(`/production/${id}`);
      update({
        lines: detail.items.map((item) => ({
          ingredientId: String(item.ingredientId),
          qtyBase: item.qtyBase,
          note: item.note ?? undefined
        })),
        outputs: detail.outputs.map((output) => ({ tierId: String(output.tierId), units: String(output.units) })),
        saleTierId: detail.saleTierId === null || detail.saleTierId === undefined ? undefined : String(detail.saleTierId),
        salePriceRwf: detail.salePriceRwf ?? undefined,
        saleUnits: detail.saleUnits === null || detail.saleUnits === undefined ? undefined : String(detail.saleUnits)
      });
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    }
  };

  const chooseProduct = (id: string) => update({ productId: id, outputs: [], saleTierId: undefined, salePriceRwf: undefined });

  const chooseSaleTier = (id: string) => {
    const tier = tiers.find((row) => row.id === Number(id));
    update({ saleTierId: id || undefined, salePriceRwf: tier?.priceRwf ?? "" });
  };

  const availableTiers = values.path === "scratch"
    ? tiers.filter((tier) => tier.productId === Number(values.productId))
    : tiers;

  let payload: BatchPayload | null = null;
  let payloadProblem = "";
  if (ingredients && ((values.path === "previous" && values.sourceBatchId) || (values.path === "scratch" && values.productId)) && values.lines.length > 0 && values.outputs.length > 0) {
    try {
      payload = buildBatchPayload(values);
    } catch (cause) {
      payloadProblem = cause instanceof Error ? cause.message : copy.production.invalidNumber;
    }
  }
  const payloadKey = payload ? JSON.stringify(payload) : "";

  useEffect(() => {
    const requestId = ++previewRequestRef.current;
    if (!payloadKey) return;
    const request = payload as BatchPayload;
    setPreview(null);
    setPreviewError("");
    void apiFetch<Preview>("/production/preview", { method: "POST", body: JSON.stringify(request) })
      .then((result) => {
        if (requestId === previewRequestRef.current) setPreview(result);
      })
      .catch((reason: unknown) => {
        if (requestId === previewRequestRef.current) setPreviewError(reason instanceof Error ? reason.message : copy.form.previewFailed);
      });
  }, [payloadKey, previewAttempt]);

  const save = async () => {
    if (savedBatchId !== null) return;
    if (!payload) {
      setSaveError(payloadProblem || copy.production.incompleteForm);
      return;
    }
    setSaveError("");
    setSaving(true);
    try {
      const result = await apiFetch<{ batchId: number; warnings: Preview["warnings"] }>("/production", { method: "POST", body: JSON.stringify(payload) });
      setToast(copy.screens.batchSaved);
      setSavedBatchId(result.batchId);
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : copy.form.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const error = saveError;
  const saveAsTemplate = values.saveAsTemplate === true;
  const profit = preview?.sale ? batchProfitSummary(preview.sale) : null;

  return (
    <section>
      <PageHeader title={copy.form.logABatch} back="/production" />
      <div className="grid gap-4 p-4 md:max-w-3xl md:p-6">
        {loadError ? <ErrorState message={loadError} onRetry={() => { setSaveError(""); setLoadError(""); void load(); }} /> : null}
        {!loadError && role === undefined ? <Skeleton className="h-32" /> : null}
        {!loadError && role === "alimentation" ? <ErrorState message={copy.screens.askOwner} /> : null}
        {!loadError && role !== undefined && role !== "alimentation" ? (
          <>
            <SegmentedControl options={[copy.production.previousBatch, copy.production.fromScratch]} value={values.path === "previous" ? copy.production.previousBatch : copy.production.fromScratch} onChange={choosePath} />
            <p className="text-sm text-ink-muted">{values.path === "previous" ? copy.production.previousBatchHint : copy.production.scratchHint}</p>

            {values.path === "previous" ? (
              batches.length === 0 ? <EmptyState icon="bake" message={copy.production.noPreviousBatches} /> :
                <InputRow label={copy.production.choosePreviousBatch}>
                  <NameSelect ariaLabel={copy.production.choosePreviousBatch} placeholder={copy.production.choosePreviousBatch} value={values.sourceBatchId ?? ""} onChange={(id) => void chooseSource(id)} options={toNameOptions(batches.map((batch) => ({ id: batch.id, label: `${copy.production.batchLabel} ${batch.id} · ${batch.batchDate}` })))} />
                </InputRow>
            ) : (
              products.length === 0 ? <EmptyState icon="product" message={copy.form.noProducts} action={role === "admin" ? <Link href="/products/new" className="min-h-12 rounded-xl bg-leaf px-4 py-3 text-surface">{copy.products.add}</Link> : undefined} /> :
                <InputRow label={copy.form.product}>
                  <NameSelect ariaLabel={copy.form.product} placeholder={copy.form.chooseProduct} value={values.productId ?? ""} onChange={chooseProduct} options={toNameOptions(products)} />
                </InputRow>
            )}

            <InputRow label={copy.production.batchDate}>
              <input type="date" className="min-h-12 w-full rounded-xl border border-mist bg-surface px-3" value={values.batchDate ?? ""} onChange={(event) => update({ batchDate: event.target.value })} />
            </InputRow>

            {ingredients === null ? <Skeleton className="h-24" /> :
              ingredients.length === 0 ? <EmptyState icon="ingredient" message={copy.form.noIngredients} action={role === "admin" ? <Link href="/stock/new" className="min-h-12 rounded-xl bg-leaf px-4 py-3 text-surface">{copy.form.addIngredient}</Link> : undefined} /> : (
                <div className="grid gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-heading text-xl">{copy.production.ingredientLines}</h2>
                    <button type="button" className="flex min-h-12 items-center gap-1 rounded-xl border border-mist px-3" onClick={() => update({ lines: [...values.lines, { ingredientId: "", qtyBase: "" }] })}><Icon name="add" size={16} />{copy.production.addLine}</button>
                  </div>
                  <p className="text-sm text-ink-muted">{copy.form.gramConversion}</p>
                  {values.lines.length === 0 ? <EmptyState icon="ingredient" message={copy.production.noLines} action={<button type="button" className="min-h-12 rounded-xl border border-mist px-4" onClick={() => update({ lines: [{ ingredientId: "", qtyBase: "" }] })}>{copy.production.addLine}</button>} /> : values.lines.map((line, index) => (
                    <div key={index} className="grid gap-2 rounded-xl border border-mist bg-surface p-3 md:grid-cols-3">
                      <NameSelect ariaLabel={`${copy.production.lineIngredient} ${index + 1}`} placeholder={copy.form.chooseIngredient} value={line.ingredientId} onChange={(id) => update({ lines: values.lines.map((row, position) => position === index ? { ...row, ingredientId: id } : row) })} options={toNameOptions(ingredients)} />
                      <input aria-label={`${copy.production.lineQuantity} ${index + 1}`} className="min-h-12 w-full rounded-xl border border-mist bg-surface px-3 font-tabular" inputMode="decimal" autoComplete="off" value={line.qtyBase} onFocus={(event) => event.currentTarget.select()} onChange={(event) => update({ lines: values.lines.map((row, position) => position === index ? { ...row, qtyBase: event.target.value } : row) })} />
                      <div className="flex items-center gap-2">
                        <input aria-label={`${copy.production.lineNote} ${index + 1}`} className="min-h-12 min-w-0 flex-1 rounded-xl border border-mist bg-surface px-3" autoComplete="off" maxLength={200} value={line.note ?? ""} onChange={(event) => update({ lines: values.lines.map((row, position) => position === index ? { ...row, note: event.target.value } : row) })} />
                        <button type="button" className="flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-berry text-berry" aria-label={`${copy.production.removeLine} ${index + 1}`} onClick={() => update({ lines: values.lines.filter((_, position) => position !== index) })}><Icon name="remove" size={16} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

            <div className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-xl">{copy.production.outputs}</h2>
                <button type="button" className="flex min-h-12 items-center gap-1 rounded-xl border border-mist px-3" onClick={() => update({ outputs: [...values.outputs, { tierId: "", units: "" }] })}><Icon name="add" size={16} />{copy.actions.add}</button>
              </div>
              {values.outputs.length === 0 ? <EmptyState icon="product" message={copy.production.noOutputs} action={<button type="button" className="min-h-12 rounded-xl border border-mist px-4" onClick={() => update({ outputs: [{ tierId: "", units: "" }] })}>{copy.actions.add}</button>} /> : values.outputs.map((output, index) => (
                <div key={index} className="grid gap-2 rounded-xl border border-mist bg-surface p-3 md:grid-cols-3">
                  <NameSelect ariaLabel={`${copy.form.tier} ${index + 1}`} placeholder={copy.form.chooseTier} value={output.tierId} onChange={(id) => update({ outputs: values.outputs.map((row, position) => position === index ? { ...row, tierId: id } : row) })} options={toTierOptions(availableTiers)} />
                  <input aria-label={`${copy.production.units} ${index + 1}`} className="min-h-12 w-full rounded-xl border border-mist bg-surface px-3 font-tabular" inputMode="numeric" autoComplete="off" value={output.units} onFocus={(event) => event.currentTarget.select()} onChange={(event) => update({ outputs: values.outputs.map((row, position) => position === index ? { ...row, units: event.target.value } : row) })} />
                  <button type="button" className="flex min-h-12 items-center justify-center rounded-xl border border-berry text-berry md:justify-self-end md:px-4" aria-label={`${copy.actions.remove} ${copy.production.outputs} ${index + 1}`} onClick={() => update({ outputs: values.outputs.filter((_, position) => position !== index) })}><Icon name="remove" size={16} />{copy.actions.remove}</button>
                </div>
              ))}
            </div>

            <div className="grid gap-4 rounded-xl border border-mist bg-surface p-4 md:grid-cols-2">
              <InputRow label={copy.production.saleTier}>
                <NameSelect ariaLabel={copy.production.saleTier} placeholder={copy.form.chooseTier} value={values.saleTierId ?? ""} onChange={chooseSaleTier} options={toTierOptions(availableTiers)} />
              </InputRow>
              <InputRow label={copy.production.salePrice} helper={values.salePriceRwf ? undefined : copy.priceMissing}>
                <input className="min-h-12 w-full rounded-xl border border-mist bg-surface px-3 font-tabular" inputMode="decimal" autoComplete="off" value={values.salePriceRwf ?? ""} onFocus={(event) => event.currentTarget.select()} onChange={(event) => update({ salePriceRwf: event.target.value })} />
              </InputRow>
              <InputRow label={copy.production.saleUnits}>
                <input className="min-h-12 w-full rounded-xl border border-mist bg-surface px-3 font-tabular" inputMode="numeric" autoComplete="off" value={values.saleUnits ?? ""} onFocus={(event) => event.currentTarget.select()} onChange={(event) => update({ saleUnits: event.target.value })} />
              </InputRow>
              {role === "admin" ? (
                <InputRow label={copy.production.overhead}>
                  <input className="min-h-12 w-full rounded-xl border border-mist bg-surface px-3 font-tabular" inputMode="decimal" autoComplete="off" value={values.overheadCostRwf ?? ""} onFocus={(event) => event.currentTarget.select()} onChange={(event) => update({ overheadCostRwf: event.target.value })} />
                </InputRow>
              ) : null}
              <label className="flex min-h-12 items-center gap-3 md:col-span-2"><input type="checkbox" className="h-5 w-5" checked={saveAsTemplate} onChange={(event) => update({ saveAsTemplate: event.target.checked })} />{copy.screens.saveTemplate}</label>
              <p className="text-sm text-ink-muted md:col-span-2">{copy.screens.templateRunOnly}</p>
            </div>

            {error ? <ErrorState message={error} onRetry={() => { setSaveError(""); setLoadError(""); void load(); }} /> : null}
            {payloadProblem ? <ErrorState message={payloadProblem} /> : null}

            <div className="grid gap-2">
              <h2 className="font-heading text-xl">{copy.production.previewTitle}</h2>
              {!payloadKey && !payloadProblem ? <EmptyState icon="warning" message={copy.production.previewHint} /> : null}
              {previewError ? <ErrorState message={previewError} onRetry={() => setPreviewAttempt((attempt) => attempt + 1)} /> :
                payloadKey && preview === null ? <Skeleton className="h-24" /> :
                  payloadKey && preview !== null ? (
                  <>
                    {preview.warnings.length ? (
                      <div className="rounded-xl border border-berry bg-berry-soft p-4 text-berry">
                        <p className="font-medium">{copy.screens.lowStockWarning}</p>
                        {preview.warnings.map((warning) => (
                          <p key={warning.ingredientId} className="text-sm">{warning.name}: {copy.production.need} {warning.need}, {copy.production.have} {warning.have}</p>
                        ))}
                      </div>
                    ) : <StatusBadge status="ok" label={copy.form.stockEnough} />}
                    {role === "admin" && !preview.complete ? <StatusBadge status="missing" label={copy.form.missingPrices} /> : null}
                    {role === "admin" ? (
                      <div className="rounded-xl border border-mist bg-surface p-4">
                        <p className="text-sm text-ink-muted">{copy.form.estimatedBatchCost}</p>
                        <p className="mt-1 font-heading text-2xl font-tabular">{preview.totalCost ? formatMoney(preview.totalCost) : copy.priceMissing}</p>
                      </div>
                    ) : null}
                    {role === "admin" && profit ? (
                      <div className="rounded-xl border border-mist bg-surface p-4">
                        <p className="text-sm text-ink-muted">{copy.production.estimatedProfit}</p>
                        <p className="mt-1 font-heading text-2xl font-tabular">{profit.profit}</p>
                        <p className="mt-1 text-sm text-ink-muted">{copy.production.estimatedProfitHint}</p>
                      </div>
                    ) : null}
                  </>
                  ) : null}
            </div>
          </>
        ) : null}
      </div>
      {!loadError && role !== undefined && role !== "alimentation" ? (
        <StickyActionBar>
          <button type="button" className="min-h-12 w-full rounded-xl bg-leaf text-surface disabled:opacity-60" disabled={saving || savedBatchId !== null} onClick={() => void save()}>{copy.form.logBatch}</button>
          {savedBatchId !== null ? <Link href={`/production/${savedBatchId}`} className="mt-2 flex min-h-12 items-center justify-center text-leaf underline">{copy.requests.viewBatch}</Link> : null}
        </StickyActionBar>
      ) : null}
      {toast ? <Toast message={toast} onDismiss={() => setToast("")} /> : null}
    </section>
  );
}
