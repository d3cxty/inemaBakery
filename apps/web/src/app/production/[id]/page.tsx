"use client";

import { remainingUnits, type DeliveryStatus } from "@inema/domain";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageHeader, StickyActionBar, type PublicRole } from "../../../components/app-shell";
import { Icon } from "../../../components/icons";
import { BottomSheet, EmptyState, ErrorState, InputRow, QtyStepper, Skeleton, StatusBadge, Toast, useDisclosure } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { batchProfitSummary } from "../../../lib/batch-form";
import { copy } from "../../../lib/copy";
import { canSendTransfer, getDeliveryLabel } from "../../../lib/delivery";
import { formatMoney, formatQuantity } from "../../../lib/format";
import { tierLabel } from "../../../lib/options";
import { getRequestStatusLabel } from "../../../lib/requests";

type BaseUnit = "gram" | "piece" | "fraction" | "flat";
type Output = { tierId: number; label: string; units: number };
type TierCatalogRow = { id: number; label: string; productName?: string | null };
type Transfer = { id: number; tierId: number; unitsSent: number; confirmedAt: string | null };
type LinkedRequest = { id: number; status: string; quantity: number; productName: string | null; tierLabel: string | null; fulfilledBatchId?: number | null };
type Batch = {
  id: number;
  batchDate: string;
  mode: string;
  totalProductionCostRwf?: string;
  costComplete: boolean;
  deliveryStatus: DeliveryStatus;
  saleTierId?: number | null;
  salePriceRwf?: string | null;
  saleUnits?: number | null;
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

export default function ProductionDetailPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [role, setRole] = useState<PublicRole>("alimentation");
  const [linkedRequests, setLinkedRequests] = useState<LinkedRequest[]>([]);
  const [tierProductNames, setTierProductNames] = useState<Record<number, string>>({});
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

  const outputLabel = (output: Output) => tierLabel({ id: output.tierId, label: output.label, productName: tierProductNames[output.tierId] });

  const load = () => {
    setBatch(null);
    return Promise.all([
      apiFetch<Batch>(`/production/${params.id}`),
      apiFetch<{ user: { role: PublicRole } }>("/auth/me"),
      apiFetch<LinkedRequest[]>("/production-requests"),
      apiFetch<TierCatalogRow[]>("/products/tiers")
    ])
      .then(([detail, auth, requests, tiers]) => {
        setBatch(detail);
        setRole(auth.user.role);
        setLinkedRequests(requests.filter((request) => request.fulfilledBatchId === batchId));
        setTierProductNames(Object.fromEntries(tiers.map((tier) => [tier.id, tier.productName ?? ""])));
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad));
  };

  useEffect(() => { void load(); }, [params.id]);

  const available = selected
    ? remainingUnits(selected.units, batch?.transfers.filter((transfer) => transfer.tierId === selected.tierId) ?? [])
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
          tierId: selected.tierId,
          unitsSent: units
        })
      });
      sheet.onClose();
      setSelected(null);
      setToast(copy.delivery.transferSaved);
      await load();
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
      await load();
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

  const profit = batch ? batchProfitSummary({ profitRwf: batch.profitRwf, salePriceRwf: batch.salePriceRwf, saleUnits: batch.saleUnits }) : null;
  const saleTierLabel = batch ? (() => {
    const output = batch.outputs.find((entry) => entry.tierId === batch.saleTierId);
    return output ? outputLabel(output) : copy.production.unknownTier;
  })() : copy.production.unknownTier;

  return (
    <section>
      <PageHeader
        title={`${copy.production.batchLabel} ${params.id}`}
        back="/production"
        actions={isAdmin && batch ? (
          <div className="flex gap-2">
            <button type="button" className="min-h-12 rounded-xl border border-mist px-3" aria-label={copy.production.editDate} onClick={() => { setDateDraft(batch.batchDate); setError(""); dateSheet.onOpen(); }}><Icon name="edit" size={16} /></button>
            <button type="button" className="flex min-h-12 items-center gap-1 rounded-xl border border-berry px-3 text-berry" aria-label={copy.production.deleteBatch} onClick={() => { setError(""); deleteSheet.onOpen(); }}><Icon name="delete" size={16} /></button>
          </div>
        ) : undefined}
      />
      <div className="grid gap-3 p-4 md:max-w-2xl md:p-6">
        {error ? <ErrorState message={error} onRetry={() => { setError(""); void load(); }} /> : null}
        {batch === null && !error ? <div className="grid gap-3"><Skeleton className="h-28" /><Skeleton className="h-20" /><Skeleton className="h-20" /></div> : null}
        {batch !== null ? (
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

            {isAdmin && profit ? (
              <div className="rounded-xl border border-mist bg-surface p-4">
                <p className="text-sm text-ink-muted">{copy.production.profitLabel}</p>
                <p className="mt-1 font-heading text-2xl font-tabular">{profit.profit}</p>
                <p className="mt-2 text-sm text-ink-muted">{copy.production.saleTier}: {saleTierLabel} · {copy.production.salePrice}: {profit.salePrice} · {copy.production.saleUnits}: {profit.saleUnits}</p>
                <p className="mt-1 text-sm text-ink-muted">{copy.production.frozenProfitHint}</p>
              </div>
            ) : null}

            {linkedRequests.length ? (
              <div className="grid gap-2">
                <h2 className="font-heading text-xl">{copy.production.linkedRequest}</h2>
                {linkedRequests.map((request) => (
                  <div key={request.id} className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl border border-mist bg-surface p-3">
                    <span>{request.productName ?? copy.requests.unknownProduct} · {request.tierLabel ?? copy.requests.unknownTier} · {request.quantity} {copy.production.units}</span>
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
                <div key={output.tierId} className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl border border-mist bg-surface px-4 py-2">
                  <span>{outputLabel(output)}</span>
                  <span className="flex items-center gap-3">
                    <span className="font-tabular">{output.units} {copy.production.units}</span>
                    {canSendTransfer(role) ? (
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
                        const output = batch.outputs.find((entry) => entry.tierId === transfer.tierId);
                        return output ? outputLabel(output) : `${copy.production.unknownTier} ${transfer.tierId}`;
                      })()}</span>
                      <StatusBadge status={transfer.confirmedAt ? "ok" : "pending"} label={transfer.confirmedAt ? copy.transfers.confirmed : copy.transfers.pending} />
                    </div>
                    <p className="font-tabular">{transfer.unitsSent} {copy.production.units}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </div>
      <StickyActionBar><Link href="/production/new" className="flex min-h-12 items-center justify-center rounded-xl bg-leaf text-surface">{copy.production.anotherBatch}</Link></StickyActionBar>
      <BottomSheet open={sheet.open} title={selected ? `${copy.delivery.sendToShop}: ${outputLabel(selected)}` : copy.delivery.sendToShop} onClose={sheet.onClose}>
        <p className="mb-3 text-sm text-ink-muted">{copy.screens.transferNoRevenue}</p>
        <div className="grid gap-2">
          <span className="text-sm font-medium">{copy.delivery.unitsToSend}</span>
          <QtyStepper value={units} onChange={setUnits} />
          <p className="text-sm text-ink-muted">{selected ? `${available} ${copy.delivery.unitsAvailable}` : ""}</p>
        </div>
        <button
          type="button"
          className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-leaf px-4 text-surface disabled:opacity-50"
          disabled={saving || units <= 0 || units > available}
          onClick={() => void send()}
        >
          {copy.delivery.sendToShop}
        </button>
      </BottomSheet>
      <BottomSheet open={dateSheet.open} title={copy.production.editDate} onClose={dateSheet.onClose}>
        <div className="grid gap-4">
          <InputRow label={copy.production.batchDate}>
            <input type="date" className="min-h-12 w-full rounded-xl border border-mist bg-surface px-3" value={dateDraft} onChange={(event) => setDateDraft(event.target.value)} />
          </InputRow>
          <StickyActionBar><button type="button" className="min-h-12 w-full rounded-xl bg-leaf text-surface disabled:opacity-60" disabled={saving || !dateDraft} onClick={() => void saveDate()}>{copy.actions.save}</button></StickyActionBar>
        </div>
      </BottomSheet>
      <BottomSheet open={deleteSheet.open} title={copy.production.deleteBatch} onClose={deleteSheet.onClose}>
        <p>{copy.production.deleteBatchConfirm}</p>
        <StickyActionBar>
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
