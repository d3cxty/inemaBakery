"use client";

import Link from "next/link";
import type { DeliveryStatus } from "@inema/domain";
import { PageHeader } from "../../components/app-shell";
import { Icon } from "../../components/icons";
import { DataState, EmptyState, Skeleton, StatusBadge } from "../../components/ui";
import { useApiResource } from "../../lib/use-api-resource";
import { useRole } from "../../lib/use-role";
import { copy } from "../../lib/copy";
import { getDeliveryLabel } from "../../lib/delivery";
import { formatMoney } from "../../lib/format";

type Batch = {
  id: number;
  batchDate: string;
  productId: number;
  totalProductionCostRwf?: string;
  costComplete: boolean;
  deliveryStatus: DeliveryStatus;
};

export default function ProductionPage() {
  const { role, loading: roleLoading } = useRole();
  const canView = role !== undefined && role !== "alimentation";
  const batches = useApiResource<Batch[]>(canView ? "/production" : null);

  return (
    <section>
      <PageHeader
        title={copy.production.bake}
        actions={canView ? (
          <Link href="/production/new" className="flex min-h-12 items-center gap-2 rounded-xl bg-leaf px-4 text-surface"><Icon name="bake" />{copy.production.logBatch}</Link>
        ) : undefined}
      />
      <div className="grid gap-3 p-4 md:p-6">
        {roleLoading ? <div className="grid gap-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div> : null}
        {!roleLoading && role === undefined ? <p className="text-sm text-ink-muted">{copy.screens.retryLoad}</p> : null}
        {role === "alimentation" ? (
          <EmptyState
            icon="product"
            message={copy.screens.askOwner}
          />
        ) : null}
        {canView ? (
          <DataState
            state={batches}
            emptyText={copy.production.noBatches}
            skeleton={<div className="grid gap-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>}
          >
            {(rows) => rows.map((row) => (
              <Link key={row.id} href={`/production/${row.id}`} className="grid min-h-20 gap-2 rounded-xl border border-mist bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium">{copy.production.batchLabel} {row.id}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={row.deliveryStatus === "pending_delivery" ? "pending" : "ok"} label={getDeliveryLabel(row.deliveryStatus)} />
                    <StatusBadge status={row.costComplete ? "ok" : "incomplete"} label={row.costComplete ? copy.production.complete : copy.production.incompleteCost} />
                  </div>
                </div>
                <p className="text-sm text-ink-muted">{row.batchDate}</p>
                {role === "admin" && row.totalProductionCostRwf ? <p className="font-tabular">{formatMoney(row.totalProductionCostRwf)}</p> : null}
              </Link>
            ))}
          </DataState>
        ) : null}
      </div>
    </section>
  );
}
