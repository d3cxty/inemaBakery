"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { ErrorState, Skeleton, StatusBadge } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { formatMoney, formatQuantity } from "../../../lib/format";

type BaseUnit = "gram" | "piece" | "fraction" | "flat";
type Batch = {
  id: number;
  batchDate: string;
  mode: string;
  totalProductionCostRwf: string;
  costComplete: boolean;
  items: Array<{ ingredientId: number; name: string; baseUnit: BaseUnit; qtyBase: string; lineCostRwfSnapshot: string | null }>;
  outputs: Array<{ tierId: number; label: string; units: number }>;
};

export default function ProductionDetailPage() {
  const params = useParams<{ id: string }>();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<Batch>(`/production/${params.id}`)
      .then(setBatch)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Batch detail could not load."));
  }, [params.id]);

  return (
    <section>
      <PageHeader title={`Batch ${params.id}`} back="/production" />
      <div className="grid gap-3 p-4 md:max-w-2xl md:p-6">
        {error ? <ErrorState message={error} /> :
          batch === null ? <Skeleton className="h-28" /> :
            <>
              <div className="rounded-xl border border-mist bg-surface p-4">
                <div className="flex items-center justify-between">
                  <StatusBadge status={batch.costComplete ? "ok" : "incomplete"} label={batch.costComplete ? "Complete" : "Incomplete cost"} />
                  <span className="text-sm text-ink-muted">{batch.batchDate}</span>
                </div>
                <p className="mt-3 text-sm text-ink-muted">Mode: {batch.mode}</p>
                <p className="mt-1 font-heading text-2xl font-tabular">{formatMoney(batch.totalProductionCostRwf)}</p>
              </div>
              <div className="grid gap-2">
                <h2 className="font-heading text-xl">Ingredient lines</h2>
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
                <h2 className="font-heading text-xl">Outputs</h2>
                {batch.outputs.map((output) => (
                  <div key={output.tierId} className="flex min-h-12 items-center justify-between rounded-xl border border-mist bg-surface px-4">
                    <span>{output.label}</span>
                    <span className="font-tabular">{output.units} units</span>
                  </div>
                ))}
              </div>
            </>}
      </div>
      <StickyActionBar><Link href="/production/new" className="flex min-h-12 items-center justify-center rounded-xl bg-leaf text-surface">Log another batch</Link></StickyActionBar>
    </section>
  );
}
