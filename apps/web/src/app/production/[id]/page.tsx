"use client";

import { remainingUnits, type DeliveryStatus } from "@inema/domain";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { Icon } from "../../../components/icons";
import { BottomSheet, DataState, EmptyState, ErrorState, InputRow, QtyStepper, Skeleton, StatusBadge, Toast, useDisclosure } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import type { ApiResource } from "../../../lib/api-resource";
import { useApiResource } from "../../../lib/use-api-resource";
import { useRole } from "../../../lib/use-role";
import { batchOutputSummary, formatBatchProfit, type ProductPriceRow } from "../../../lib/batch-form";
import { copy } from "../../../lib/copy";
import { canSendTransfer, getDeliveryLabel } from "../../../lib/delivery";
import { formatMoney, formatQuantity } from "../../../lib/format";
import { getRequestStatusLabel } from "../../../lib/requests";

type BaseUnit = "gram" | "piece" | "fraction" | "flat";
type Product = ProductPriceRow & { name: string };
type Output = { productId: number; label: string; units: number; priceRwfSnapshot?: string | null };
type Transfer = { id: number; productId: number | null; unitsSent: number; confirmedAt: string | null };
type LinkedRequest = { id: number; status: string; quantity: number; productName: string | null; fulfilledBatchId?: number | null };
type Batch = {
  id: number;
  batchDate: string;
  mode: string;
  totalProductionCostRwf?: string;
  costComplete: boolean;
  deliveryStatus: DeliveryStatus;
  profitRwf?: string | null;
  items: Array<{ ingredientId: number; name: string; baseUnit: BaseUnit; qtyBase: string; lineCostRwfSnapshot?: string | null }>;
  outputs: Output[];
  transfers: Transfer[];
};

function isConflict(reason: unknown): boolean {
  if (!(reason instanceof Error)) return false;
  const failure = reason as Error & { status?: unknown; code?: unknown };
  return failure.status === 409 || failure.code === "CONFLICT";
}

type BatchDetailData = {
  batch: Batch;
  requests: LinkedRequest[];
  products: Product[];
};

export default function ProductionDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const { role } = useRole();
  const batchResource = useApiResource<Batch>(`/production/${params.id}`);
  const requestResource = useApiResource<LinkedRequest[]>("/production-requests");
  const productResource = useApiResource<Product[]>("/products");
  const resources = [batchResource, requestResource, productResource];
  const detailState: ApiResource<BatchDetailData> & { reload: () => void } = {
    data: batchResource.data && requestResource.data && productResource.data
      ? {
        batch: batchResource.data,
        requests: requestResource.data,
        products: productResource.data
      }
      : null,
    error: resources.map((resource) => resource.error).find((message) => message !== "") ?? "",
    loading: resources.some((resource) => resource.loading),
    refreshing: resources.some((resource) => resource.refreshing),
    reload: () => { for (const resource of resources) resource.reload(); }
  };
  const current = detailState.data?.batch ?? null;
  const products = detailState.data?.products ?? [];
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Output | null>(null);
  const [units, setUnits] = useState(0);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const [dateDraft, setDateDraft] = useState("");
  const sheet = useDisclosure();
  const dateSheet = useDisclosure();
  const deleteSheet = useDisclosure();
  const batchId = Number(params.id);
  const isAdmin = role === "admin";
  const reload = detailState.reload;
  const linkedRequests = detailState.data?.requests.filter((request) => request.fulfilledBatchId === batchId) ?? [];

  const available = selected
    ? remainingUnits(selected.units, current?.transfers.filter((transfer) => transfer.productId === selected.productId) ?? [])
    : 0;

  const openSheet = (output: Output) => {
    setSelected(output);
    setUnits(1);
    setError("");
    sheet.onOpen();
  };

  const send = async () => {
    if (!selected || units <= 0 || units > available) return;
    setSaving(true);
    setError("");
    try {
      await apiFetch("/shop-transfers", {
        method: "POST",
        body: JSON.stringify({
          batchId,
          productId: selected.productId,
          unitsSent: units
        })
      });
      sheet.onClose();
      setSelected(null);
      setToast(copy.transfers.saved);
      reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    } finally {
      setSaving(false);
    }
  };

  const saveDate = async () => {
    if (!dateDraft) return;
    setSaving(true);
    setError("");
    try {
      await apiFetch(`/production/${params.id}`, { method: "PATCH", body: JSON.stringify({ batchDate: dateDraft }) });
      dateSheet.onClose();
      setToast(copy.production.dateSaved);
      reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    } finally {
      setSaving(false);
    }
  };

  const removeBatch = async () => {
    setSaving(true);
    setError("");
    try {
      await apiFetch(`/production/${params.id}`, { method: "DELETE" });
      deleteSheet.onClose();
      setToast(copy.production.batchDeleted);
      router.push("/production");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : copy.screens.retryLoad;
      setError(isConflict(reason) ? `${message} ${copy.production.deleteBlocked}` : message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <PageHeader
        title={`${copy.production.batchLabel} ${params.id}`}
        back="/production"
        actions={isAdmin && current ? (
          <div className="flex gap-2">
            <button type="button" className="min-h-12 rounded-xl border border-mist px-3" aria-label={copy.production.editDate} onClick={() => { setDateDraft(current.batchDate); setError(""); dateSheet.onOpen(); }}><Icon name="edit" size={16} /></button>
            <button type="button" className="flex min-h-12 items-center gap-1 rounded-xl border border-berry px-3 text-berry" aria-label={copy.production.deleteBatch} onClick={() => { setError(""); deleteSheet.onOpen(); }}><Icon name="delete" size={16} /></button>
          </div>
        ) : undefined}
      />
      <div className="grid gap-3 p-4 md:max-w-2xl md:p-6">
        {error ? <ErrorState message={error} onRetry={() => { setError(""); reload(); }} /> : null}
        <DataState state={detailState} emptyText={copy.production.noBatches} skeleton={<div className="grid gap-3"><Skeleton className="h-28" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div>}>
          {(row) => {
            const batch = row.batch;
            const expectedSale = batchOutputSummary(batch.outputs, products);
            return (
              <>
            <div className="rounded-xl border border-mist bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={batch.deliveryStatus === "pending_delivery" ? "pending" : "ok"} label={getDeliveryLabel(batch.deliveryStatus)} />
                <span className="text-sm text-ink-muted">{batch.batchDate}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusBadge status={batch.costComplete ? "ok" : "incomplete"} label={batch.costComplete ? copy.production.complete : copy.production.incompleteCost} />
                <p className="text-sm text-ink-muted">{copy.production.mode} {batch.mode}</p>
              </div>
              {isAdmin && batch.totalProductionCostRwf ? <p className="mt-1 font-heading text-2xl font-tabular">{formatMoney(batch.totalProductionCostRwf)}</p> : null}
            </div>

            {expectedSale ? (
              <div className="rounded-xl border border-mist bg-surface p-4">
                <p className="text-sm text-ink-muted">{copy.production.expectedSale}</p>
                <p className="mt-1 font-heading text-2xl font-tabular">{expectedSale.expectedSale}</p>
                <p className="mt-1 text-sm text-ink-muted">{copy.production.expectedSaleHint}</p>
              </div>
            ) : null}

            {isAdmin && batch.profitRwf ? (
              <div className="rounded-xl border border-mist bg-surface p-4">
                <p className="text-sm text-ink-muted">{copy.production.profitLabel}</p>
                <p className="mt-1 font-heading text-2xl font-tabular">{formatBatchProfit(batch.profitRwf)}</p>
                <p className="mt-2 text-sm text-ink-muted">{copy.production.frozenProfitHint}</p>
              </div>
            ) : null}

            {linkedRequests.length ? (
              <div className="grid gap-2">
                <h2 className="font-heading text-xl">{copy.production.linkedRequest}</h2>
                {linkedRequests.map((request) => (
                  <div key={request.id} className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl border border-mist bg-surface p-3">
                    <span>{request.productName ?? copy.requests.unknownProduct} · {request.quantity} {copy.production.units}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={request.status === "cancelled" ? "missing" : request.status === "fulfilled" ? "ok" : "pending"} label={getRequestStatusLabel(request.status)} />
                      <Link href="/requests" className="min-h-12 content-center text-leaf underline">{copy.production.viewRequest}</Link>
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            <div className="grid gap-2">
              <h2 className="font-heading text-xl">{copy.production.ingredientLines}</h2>
              {batch.items.length === 0 ? <EmptyState icon="ingredient" message={copy.production.noLines} /> : batch.items.map((item) => (
                <div key={`${item.ingredientId}-${item.qtyBase}`} className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-mist bg-surface p-4">
                  <span className="font-medium text-ink">{item.name}</span>
                  <span className="text-right">
                    <span className="block font-tabular">{formatQuantity(item.qtyBase, item.baseUnit)}</span>
                    {isAdmin && item.lineCostRwfSnapshot ? <span className="text-sm text-ink-muted">{formatMoney(item.lineCostRwfSnapshot)}</span> : null}
                  </span>
                </div>
              ))}
            </div>
            <div className="grid gap-2">
              <h2 className="font-heading text-xl">{copy.production.outputs}</h2>
              {batch.outputs.length === 0 ? <EmptyState icon="product" message={copy.production.noOutputs} /> : batch.outputs.map((output) => (
                <div key={output.productId} className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl border border-mist bg-surface px-4 py-2">
                  <span>{output.label || copy.requests.unknownProduct}</span>
                  <span className="flex items-center gap-3">
                    <span className="font-tabular">{output.units} {copy.production.units}</span>
                    {canSendTransfer(role ?? "alimentation") ? (
                      <button type="button" className="flex min-h-12 items-center gap-1 rounded-xl bg-leaf px-3 text-surface" onClick={() => openSheet(output)}>
                        <Icon name="restock" size={16} />{copy.delivery.sendToShop}
                      </button>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
            {batch.transfers.length ? (
              <div className="grid gap-2">
                <h2 className="font-heading text-xl">{copy.navigation.deliveries}</h2>
                <p className="rounded-xl border border-mist bg-surface p-3 text-sm text-ink-muted">{copy.screens.transferNoRevenue}</p>
                {batch.transfers.map((transfer) => (
                  <div key={transfer.id} className="grid min-h-16 gap-1 rounded-xl border border-mist bg-surface p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{(() => {
                        const output = batch.outputs.find((entry) => entry.productId === transfer.productId);
                        return output ? output.label || copy.requests.unknownProduct : copy.requests.unknownProduct;
                      })()}</span>
                      <StatusBadge status={transfer.confirmedAt ? "ok" : "pending"} label={transfer.confirmedAt ? copy.transfers.confirmed : copy.transfers.pending} />
                    </div>
                    <p className="font-tabular">{transfer.unitsSent} {copy.production.units}</p>
                  </div>
                ))}
              </div>
            ) : null}
              </>
            );
          }}
        </DataState>
      </div>
      <StickyActionBar><Link href="/production/new" className="flex min-h-12 items-center justify-center rounded-xl bg-leaf text-surface">{copy.production.anotherBatch}</Link></StickyActionBar>
      <BottomSheet open={sheet.open} title={selected ? `${copy.delivery.sendToShop}: ${selected.label || copy.requests.unknownProduct}` : copy.delivery.sendToShop} onClose={sheet.onClose}>
        <p className="mb-3 text-sm text-ink-muted">{copy.screens.transferNoRevenue}</p>
        <div className="grid gap-2">
          <span className="text-sm font-medium">{copy.delivery.unitsToSend}</span>
          <QtyStepper value={units} onChange={setUnits} />
          <p className="text-sm text-ink-muted">{selected ? `${available} ${copy.delivery.unitsAvailable}` : ""}</p>
        </div>
        <StickyActionBar variant="sheet">
          <button
            type="button"
            className="flex min-h-12 w-full items-center justify-center rounded-xl bg-leaf px-4 text-surface disabled:opacity-50"
            disabled={saving || units <= 0 || units > available}
            onClick={() => void send()}
          >
            {copy.delivery.sendToShop}
          </button>
        </StickyActionBar>
      </BottomSheet>
      <BottomSheet open={dateSheet.open} title={copy.production.editDate} onClose={dateSheet.onClose}>
        <div className="grid gap-4">
          <InputRow label={copy.production.batchDate}>
            <input type="date" className="min-h-12 w-full rounded-xl border border-mist bg-surface px-3" value={dateDraft} onChange={(event) => setDateDraft(event.target.value)} />
          </InputRow>
          <StickyActionBar variant="sheet"><button type="button" className="min-h-12 w-full rounded-xl bg-leaf text-surface disabled:opacity-60" disabled={saving || !dateDraft} onClick={() => void saveDate()}>{copy.actions.save}</button></StickyActionBar>
        </div>
      </BottomSheet>
      <BottomSheet open={deleteSheet.open} title={copy.production.deleteBatch} onClose={deleteSheet.onClose}>
        <p>{copy.production.deleteBatchConfirm}</p>
        <StickyActionBar variant="sheet">
          <div className="grid gap-2 md:grid-cols-2">
            <button type="button" className="min-h-12 rounded-xl border border-mist" onClick={deleteSheet.onClose}>{copy.production.keepBatch}</button>
            <button type="button" className="min-h-12 rounded-xl bg-berry text-surface disabled:opacity-60" disabled={saving} onClick={() => void removeBatch()}>{copy.production.deleteBatch}</button>
          </div>
        </StickyActionBar>
      </BottomSheet>
      {toast ? <Toast message={toast} onDismiss={() => setToast("")} /> : null}
    </section>
  );
}
