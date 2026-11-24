"use client";

import { useState } from "react";
import { PageHeader } from "../../components/app-shell";
import { DataState, EmptyState, ErrorState, Skeleton, StatusBadge, Toast } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { useApiResource } from "../../lib/use-api-resource";
import { useRole } from "../../lib/use-role";
import { copy } from "../../lib/copy";

type Transfer = {
  id: number;
  batchId: number;
  productionRequestId: number | null;
  productId: number | null;
  productName: string | null;
  unitsSent: number;
  confirmedAt?: string | null;
};

export default function TransfersPage() {
  const { role, loading: roleLoading, error: roleError, reload: reloadRole } = useRole();
  const transfers = useApiResource<Transfer[]>("/shop-transfers");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const confirm = async (id: number) => {
    try {
      await apiFetch(`/shop-transfers/${id}/confirm`, { method: "POST", body: "{}" });
      setToast(copy.transfers.confirmedToast);
      transfers.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    }
  };

  const canConfirm = role === "alimentation" || role === "admin";

  return (
    <section>
      <PageHeader title={copy.screens.transfers} />
      <div className="grid gap-3 p-4 md:p-6">
        <p className="rounded-xl border border-mist bg-surface p-3 text-sm text-ink-muted">{copy.screens.transferNoRevenue}</p>
        {roleError ? <ErrorState message={roleError} onRetry={reloadRole} /> : null}
        {error ? <ErrorState message={error} onRetry={() => setError("")} actionLabel={copy.screens.dismiss} /> : null}
        {roleLoading ? <Skeleton className="h-24" /> : (
          <DataState state={transfers} emptyText={copy.screens.noTransfers} skeleton={<Skeleton className="h-24" />}>
            {(rows) => rows.length === 0 ? <EmptyState icon="product" message={copy.screens.noTransfers} /> : rows.map((row) => (
              <article key={row.id} className="grid gap-3 rounded-xl border border-mist bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0 break-words font-medium">{row.productName ?? copy.requests.unknownProduct}</span>
                  <StatusBadge status={row.confirmedAt ? "ok" : "pending"} label={row.confirmedAt ? copy.transfers.confirmed : copy.transfers.pending} />
                </div>
                <p className="font-tabular">{copy.transfers.batch} {row.batchId} · {row.unitsSent} units</p>
                {!row.confirmedAt && canConfirm ? (
                  <button className="min-h-12 rounded-xl bg-leaf px-4 text-surface" onClick={() => void confirm(row.id)}>{copy.transfers.confirmReceipt}</button>
                ) : null}
              </article>
            ))}
          </DataState>
        )}
      </div>
      {toast ? <Toast message={toast} onDismiss={() => setToast("")} /> : null}
    </section>
  );
}
