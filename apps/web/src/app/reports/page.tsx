"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "../../components/app-shell";
import { ErrorState, SegmentedControl, Skeleton, StatTile } from "../../components/ui";
import { apiFetch } from "../../lib/api";

type Summary = { revenue: string; cost: string; grossProfit: string; marginPct: string | null };
export default function ReportsPage() {
  const [period, setPeriod] = useState("Day");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { apiFetch<Summary>("/reports/summary?from=2026-11-21&to=2026-11-21").then(setSummary).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Reports could not load.")); }, []);
  return <section><PageHeader title="Reports" /><div className="grid gap-4 p-4 md:p-6"><SegmentedControl options={["Day", "Week", "Month"]} value={period} onChange={setPeriod} />{error ? <ErrorState message={error} /> : summary === null ? <Skeleton className="h-28" /> : <div className="grid grid-cols-2 gap-3"><StatTile label="Revenue" value={`RWF ${Number(summary.revenue).toLocaleString()}`} /><StatTile label="Cost" value={`RWF ${Number(summary.cost).toLocaleString()}`} /><StatTile label="Profit" value={`RWF ${Number(summary.grossProfit).toLocaleString()}`} accent /><StatTile label="Margin" value={summary.marginPct ? `${summary.marginPct}%` : "—"} /></div>}</div></section>;
}
