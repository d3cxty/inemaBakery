"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader } from "../../components/app-shell";
import { Icon } from "../../components/icons";
import { EmptyState, ErrorState, Skeleton, StatusBadge } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { formatMoney } from "../../lib/format";

type Batch = { id: number; batchDate: string; productId: number; totalProductionCostRwf: string; costComplete: boolean };
export default function ProductionPage() {
  const [rows, setRows] = useState<Batch[] | null>(null); const [error, setError] = useState("");
  useEffect(() => { apiFetch<Batch[]>("/production").then(setRows).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Production batches could not load.")); }, []);
  return <section><PageHeader title="Bake" actions={<Link href="/production/new" className="flex min-h-12 items-center gap-2 rounded-xl bg-leaf px-4 text-surface"><Icon name="bake" />Log a batch</Link>} /><div className="grid gap-3 p-4 md:p-6">{error ? <ErrorState message={error} /> : rows === null ? <Skeleton className="h-24" /> : rows.length === 0 ? <EmptyState icon="product" message="No batches logged yet. Log your first batch." action={<Link href="/production/new" className="min-h-12 rounded-xl bg-leaf px-4 py-3 text-surface">Log a batch</Link>} /> : rows.map((row) => <Link key={row.id} href={`/production/${row.id}`} className="grid min-h-20 gap-2 rounded-xl border border-mist bg-surface p-4"><div className="flex items-center justify-between gap-3"><span className="font-medium">Batch {row.id}</span><StatusBadge status={row.costComplete ? "ok" : "incomplete"} label={row.costComplete ? "Complete" : "Incomplete cost"} /></div><p className="text-sm text-ink-muted">{row.batchDate}</p><p className="font-tabular">{formatMoney(row.totalProductionCostRwf)}</p></Link>)}</div></section>;
}
