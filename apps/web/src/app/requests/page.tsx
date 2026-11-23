"use client";

import type { DeliveryStatus } from "@inema/domain";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader, StickyActionBar, type PublicRole } from "../../components/app-shell";
import { BottomSheet, EmptyState, ErrorState, InputRow, NameSelect, Skeleton, StatusBadge, Toast, useDisclosure } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";
import { getDeliveryLabel } from "../../lib/delivery";
import { toNameOptions, toTierOptions } from "../../lib/options";
import { getRequestStatusLabel } from "../../lib/requests";

type RequestRow = {
  id: number;
  productId: number;
  tierId: number;
  quantity: number;
  status: string;
  notes?: string | null;
  productName: string | null;
  tierLabel: string | null;
  fulfilledBatchId: number | null;
  deliveryStatus: DeliveryStatus | null;
};
type ProductRow = { id: number; name: string };
type TierRow = { id: number; productId: number; productName?: string | null; label: string };
type BatchRow = { id: number; batchDate: string; deliveryStatus: DeliveryStatus };

function statusTone(status: string): "ok" | "low" | "missing" | "incomplete" | "pending" {
  if (status === "pending") return "pending";
  if (status === "cancelled") return "missing";
  return "ok";
}

function statusToast(status: string): string {
  if (status === "in_progress") return copy.requests.started;
  if (status === "cancelled") return copy.requests.cancelledToast;
  if (status === "fulfilled") return copy.requests.fulfilled;
  return copy.requests.created;
}

export default function RequestsPage() {
  const [rows, setRows] = useState<RequestRow[] | null>(null);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [tiers, setTiers] = useState<TierRow[]>([]);
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [role, setRole] = useState<PublicRole>("alimentation");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const createSheet = useDisclosure();
  const fulfillSheet = useDisclosure();
  const [productId, setProductId] = useState("");
  const [tierId, setTierId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const [fulfillingId, setFulfillingId] = useState<number | null>(null);
  const [batchId, setBatchId] = useState("");

  const load = () => apiFetch<{ user: { role: PublicRole } }>("/auth/me").then(async (auth) => {
    setRole(auth.user.role);
    const bakery = auth.user.role === "worker" || auth.user.role === "admin";
    const [requestRows, productRows, tierRows, batchRows] = await Promise.all([
      apiFetch<RequestRow[]>("/production-requests"),
      apiFetch<ProductRow[]>("/products"),
      apiFetch<TierRow[]>("/products/tiers"),
      bakery ? apiFetch<BatchRow[]>("/production") : Promise.resolve([] as BatchRow[])
    ]);
    setRows(requestRows);
    setProducts(productRows);
    setTiers(tierRows);
    setBatches(batchRows);
  }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad));

  useEffect(() => { void load(); }, []);

  const patchStatus = async (id: number, payload: Record<string, unknown>) => {
    setError("");
    try {
      await apiFetch(`/production-requests/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
      createSheet.onClose();
      fulfillSheet.onClose();
      setFulfillingId(null);
      setToast(statusToast(String(payload.status ?? "")));
      setRows(null);
      void load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    }
  };

  const createRequest = async () => {
    if (!productId || !tierId || !Number.isInteger(Number(quantity)) || Number(quantity) <= 0) {
      setError(copy.requests.createInvalid);
      return;
    }
    setError("");
    try {
      await apiFetch("/production-requests", {
        method: "POST",
        body: JSON.stringify({ productId: Number(productId), tierId: Number(tierId), quantity: Number(quantity), notes: notes || null })
      });
      createSheet.onClose();
      setProductId("");
      setTierId("");
      setQuantity("1");
      setNotes("");
      setToast(copy.requests.created);
      setRows(null);
      void load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    }
  };

  const openFulfill = (row: RequestRow) => {
    setFulfillingId(row.id);
    setBatchId("");
    setError("");
    fulfillSheet.onOpen();
  };

  const fulfill = async () => {
    if (fulfillingId === null || !batchId) {
      setError(copy.requests.batchRequired);
      return;
    }
    await patchStatus(fulfillingId, { status: "fulfilled", batchId: Number(batchId) });
  };

  const tierOptions = toTierOptions(tiers.filter((tier) => tier.productId === Number(productId)));
  const batchOptions = toNameOptions(batches.map((batch) => ({
    id: batch.id,
    label: `Batch ${batch.id} · ${batch.batchDate} · ${getDeliveryLabel(batch.deliveryStatus)}`
  })));

  return (
    <section>
      <PageHeader
        title={copy.screens.requests}
        actions={role === "alimentation" || role === "admin" ? (
          <button className="min-h-12 rounded-xl bg-leaf px-4 text-surface" onClick={createSheet.onOpen}>{copy.requests.create}</button>
        ) : undefined}
      />
      <div className="grid gap-3 p-4 md:p-6">
        {error ? <ErrorState message={error} onRetry={() => { setError(""); void load(); }} /> :
          rows === null ? <Skeleton className="h-24" /> :
            rows.length === 0 ? (
              <EmptyState
                icon="product"
                message={copy.screens.noRequests}
                action={role === "alimentation" || role === "admin" ? (
                  <button className="min-h-12 rounded-xl bg-leaf px-4 text-surface" onClick={createSheet.onOpen}>{copy.requests.create}</button>
                ) : undefined}
              />
            ) : rows.map((row) => (
              <article key={row.id} className="grid gap-3 rounded-xl border border-mist bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{row.productName ?? copy.requests.unknownProduct} · {row.tierLabel ?? copy.requests.unknownTier}</span>
                  <StatusBadge status={statusTone(row.status)} label={getRequestStatusLabel(row.status)} />
                </div>
                <p className="text-sm text-ink-muted">{copy.requests.requestLabel} {row.id} · {row.quantity} {copy.production.units}</p>
                {row.notes ? <p className="text-sm">{row.notes}</p> : null}
                {row.fulfilledBatchId !== null ? (
                  <div className="rounded-xl bg-flour p-3 text-sm">
                    <p>{copy.requests.delivery}: {getDeliveryLabel(row.deliveryStatus)}</p>
                    {role === "worker" || role === "admin" ? (
                      <Link href={`/production/${row.fulfilledBatchId}`} className="mt-1 inline-flex min-h-12 items-center text-leaf underline">{copy.requests.viewBatch}</Link>
                    ) : <p className="mt-1">{copy.production.batchLabel} {row.fulfilledBatchId}</p>}
                  </div>
                ) : null}
                {role === "worker" || role === "admin" ? (
                  <div className="flex flex-wrap gap-2">
                    {row.status === "pending" ? (
                      <button className="min-h-12 rounded-xl border border-mist px-4" onClick={() => void patchStatus(row.id, { status: "in_progress" })}>{copy.requests.start}</button>
                    ) : null}
                    {row.status === "pending" || row.status === "in_progress" ? (
                      <button className="min-h-12 rounded-xl border border-mist px-4" onClick={() => void patchStatus(row.id, { status: "cancelled" })}>{copy.requests.cancel}</button>
                    ) : null}
                    {row.status === "in_progress" ? (
                      <button className="min-h-12 rounded-xl bg-leaf px-4 text-surface" onClick={() => openFulfill(row)}>{copy.requests.markFulfilled}</button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            ))}
      </div>
      <BottomSheet open={createSheet.open} title={copy.requests.create} onClose={createSheet.onClose}>
        <div className="grid gap-4">
          <InputRow label={copy.form.product}>
            <NameSelect ariaLabel={copy.form.product} placeholder={copy.form.chooseProduct} value={productId} onChange={(value) => { setProductId(value); setTierId(""); }} options={toNameOptions(products)} />
          </InputRow>
          <InputRow label={copy.form.tier}>
            <NameSelect ariaLabel={copy.form.tier} placeholder={copy.form.chooseTier} value={tierId} onChange={setTierId} options={tierOptions} />
          </InputRow>
          <InputRow label={copy.requests.quantity}>
            <input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          </InputRow>
          <InputRow label={copy.requests.notes}>
            <textarea className="min-h-24 rounded-xl border border-mist p-3" value={notes} onChange={(event) => setNotes(event.target.value)} />
          </InputRow>
          <StickyActionBar><button className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={() => void createRequest()}>{copy.requests.create}</button></StickyActionBar>
        </div>
      </BottomSheet>
      <BottomSheet open={fulfillSheet.open} title={copy.requests.markFulfilled} onClose={fulfillSheet.onClose}>
        <div className="grid gap-4">
          <InputRow label={copy.requests.chooseBatch} helper={copy.screens.transferNoRevenue}>
            <NameSelect ariaLabel={copy.requests.chooseBatch} placeholder={copy.requests.chooseBatch} value={batchId} onChange={setBatchId} options={batchOptions} />
          </InputRow>
          <StickyActionBar>
            <button className="min-h-12 w-full rounded-xl bg-leaf text-surface disabled:opacity-50" disabled={!batchId} onClick={() => void fulfill()}>{copy.requests.markFulfilled}</button>
          </StickyActionBar>
        </div>
      </BottomSheet>
      {toast ? <Toast message={toast} onDismiss={() => setToast("")} /> : null}
    </section>
  );
}
