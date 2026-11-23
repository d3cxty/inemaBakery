"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "../../components/app-shell";
import { EmptyState, ErrorState, Skeleton, StatusBadge, Toast } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";
import type { PublicRole } from "../../components/app-shell";

type Transfer = {
  id: number;
  batchId: number;
  productionRequestId: number | null;
  tierId: number;
  tierLabel: string | null;
  productName: string | null;
  unitsSent: number;
  confirmedAt?: string | null;
};

export default function TransfersPage() {
  const [rows, setRows] = useState<Transfer[] | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [role, setRole] = useState<PublicRole>("alimentation");

  const load = () => apiFetch<{ user: { role: PublicRole } }>("/auth/me")
    .then((auth) => { setRole(auth.user.role); return apiFetch<Transfer[]>("/shop-transfers"); })
    .then(setRows)
    .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad));

  useEffect(() => { void load(); }, []);

  const confirm = async (id: number) => {
    try {
      await apiFetch(`/shop-transfers/${id}/confirm`, { method: "POST", body: "{}" });
      setToast(copy.transfers.confirmedToast);
      setRows(null);
      void load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    }
  };

  return (
    <section>
      <PageHeader title={copy.screens.transfers} />
      <div className="grid gap-3 p-4 md:p-6">
        <p className="rounded-xl border border-mist bg-surface p-3 text-sm text-ink-muted">{copy.screens.transferNoRevenue}</p>
        {error ? <ErrorState message={error} onRetry={() => { setError(""); void load(); }} /> :
          rows === null ? <Skeleton className="h-24" /> :
            rows.length === 0 ? <EmptyState icon="product" message={copy.screens.noTransfers} /> :
              rows.map((row) => (
                <article key={row.id} className="grid gap-3 rounded-xl border border-mist bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{row.productName ?? copy.requests.unknownProduct} · {row.tierLabel ?? copy.requests.unknownTier}</span>
                    <StatusBadge status={row.confirmedAt ? "ok" : "pending"} label={row.confirmedAt ? copy.transfers.confirmed : copy.transfers.pending} />
                  </div>
                  <p className="font-tabular">{copy.transfers.batch} {row.batchId} · {row.unitsSent} units</p>
                  {!row.confirmedAt && (role === "alimentation" || role === "admin") ? (
                    <button className="min-h-12 rounded-xl bg-leaf px-4 text-surface" onClick={() => void confirm(row.id)}>{copy.transfers.confirmReceipt}</button>
                  ) : null}
                </article>
              ))}
      </div>
      {toast ? <Toast message={toast} onDismiss={() => setToast("")} /> : null}
    </section>
  );
}
