"use client";

import { remainingUnits, type DeliveryStatus } from "@inema/domain";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PageHeader, StickyActionBar, type PublicRole } from "../../../components/app-shell";
import { Icon } from "../../../components/icons";
import { BottomSheet, ErrorState, QtyStepper, Skeleton, StatusBadge, Toast, useDisclosure } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { copy } from "../../../lib/copy";
import { canSendTransfer, getDeliveryLabel } from "../../../lib/delivery";
import { formatMoney, formatQuantity } from "../../../lib/format";

type BaseUnit = "gram" | "piece" | "fraction" | "flat";
type Output = { tierId: number; label: string; units: number };
type Transfer = { id: number; tierId: number; unitsSent: number; confirmedAt: string | null };
type Batch = {
  id: number;
  batchDate: string;
  mode: string;
  totalProductionCostRwf: string;
  costComplete: boolean;
  deliveryStatus: DeliveryStatus;
  items: Array<{ ingredientId: number; name: string; baseUnit: BaseUnit; qtyBase: string; lineCostRwfSnapshot: string | null }>;
  outputs: Output[];
  transfers: Transfer[];
};

export default function ProductionDetailPage() {
  const params = useParams<{ id: string }>();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [role, setRole] = useState<PublicRole>("alimentation");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Output | null>(null);
  const [units, setUnits] = useState(0);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const sheet = useDisclosure();
  const batchId = Number(params.id);

  const load = () => {
    setBatch(null);
    return Promise.all([
      apiFetch<Batch>(`/production/${params.id}`),
      apiFetch<{ user: { role: PublicRole } }>("/auth/me")
    ])
      .then(([detail, auth]) => { setBatch(detail); setRole(auth.user.role); })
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
        body: JSON.stringify({ batchId, tierId: selected.tierId, unitsSent: units })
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

  return (
    <section>
      <PageHeader title={`${copy.production.batchLabel} ${params.id}`} back="/production" />
      <div className="grid gap-3 p-4 md:max-w-2xl md:p-6">
        {error ? <ErrorState message={error} onRetry={() => { setError(""); void load(); }} /> :
          batch === null ? <Skeleton className="h-28" /> :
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
                <p className="mt-1 font-heading text-2xl font-tabular">{formatMoney(batch.totalProductionCostRwf)}</p>
              </div>
              <div className="grid gap-2">
                <h2 className="font-heading text-xl">{copy.production.ingredientLines}</h2>
                {batch.items.map((item) => (
                  <div key={`${item.ingredientId}-${item.qtyBase}`} className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-mist bg-surface p-4">
                    <span className="font-medium text-ink">{item.name}</span>
                    <span className="text-right">
                      <span className="block font-tabular">{formatQuantity(item.qtyBase, item.baseUnit)}</span>
                      {item.lineCostRwfSnapshot ? <span className="text-sm text-ink-muted">{formatMoney(item.lineCostRwfSnapshot)}</span> : null}
                    </span>
                  </div>
                ))}
              </div>
              <div className="grid gap-2">
                <h2 className="font-heading text-xl">{copy.production.outputs}</h2>
                {batch.outputs.map((output) => (
                  <div key={output.tierId} className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl border border-mist bg-surface px-4 py-2">
                    <span>{output.label}</span>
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
                        <span className="font-medium">{batch.outputs.find((output) => output.tierId === transfer.tierId)?.label ?? `${copy.production.unknownTier} ${transfer.tierId}`}</span>
                        <StatusBadge status={transfer.confirmedAt ? "ok" : "pending"} label={transfer.confirmedAt ? copy.transfers.confirmed : copy.transfers.pending} />
                      </div>
                      <p className="font-tabular">{transfer.unitsSent} {copy.production.units}</p>
                    </div>
                  ))}
                </div>
              ) : null}
            </>
        }
      </div>
      <StickyActionBar><Link href="/production/new" className="flex min-h-12 items-center justify-center rounded-xl bg-leaf text-surface">{copy.production.anotherBatch}</Link></StickyActionBar>
      <BottomSheet open={sheet.open} title={selected ? `${copy.delivery.sendToShop}: ${selected.label}` : copy.delivery.sendToShop} onClose={sheet.onClose}>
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
      {toast ? <Toast message={toast} onDismiss={() => setToast("")} /> : null}
    </section>
  );
}
