"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { DeliveryStatus } from "@inema/domain";
import { PageHeader } from "../../components/app-shell";
import { Icon } from "../../components/icons";
import { EmptyState, ErrorState, Skeleton, StatusBadge } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";
import { getDeliveryLabel } from "../../lib/delivery";
import { formatMoney } from "../../lib/format";

type Batch = {
  id: number;
  batchDate: string;
  productId: number;
  totalProductionCostRwf: string;
  costComplete: boolean;
  deliveryStatus: DeliveryStatus;
};

export default function ProductionPage() {
  const [rows, setRows] = useState<Batch[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<Batch[]>("/production")
      .then(setRows)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad));
  }, []);

  return (
    <section>
      <PageHeader
        title={copy.production.bake}
        actions={<Link href="/production/new" className="flex min-h-12 items-center gap-2 rounded-xl bg-leaf px-4 text-surface"><Icon name="bake" />{copy.production.logBatch}</Link>}
      />
      <div className="grid gap-3 p-4 md:p-6">
        {error ? <ErrorState message={error} onRetry={() => { setError(""); window.location.reload(); }} /> :
          rows === null ? <Skeleton className="h-24" /> :
            rows.length === 0 ? (
              <EmptyState
                icon="product"
                message={copy.production.noBatches}
                action={<Link href="/production/new" className="min-h-12 rounded-xl bg-leaf px-4 py-3 text-surface">{copy.production.logBatch}</Link>}
              />
            ) : rows.map((row) => (
              <Link key={row.id} href={`/production/${row.id}`} className="grid min-h-20 gap-2 rounded-xl border border-mist bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{copy.production.batchLabel} {row.id}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={row.deliveryStatus === "pending_delivery" ? "pending" : "ok"} label={getDeliveryLabel(row.deliveryStatus)} />
                    <StatusBadge status={row.costComplete ? "ok" : "incomplete"} label={row.costComplete ? copy.production.complete : copy.production.incompleteCost} />
                  </div>
                </div>
                <p className="text-sm text-ink-muted">{row.batchDate}</p>
                <p className="font-tabular">{formatMoney(row.totalProductionCostRwf)}</p>
              </Link>
            ))}
      </div>
    </section>
  );
}
