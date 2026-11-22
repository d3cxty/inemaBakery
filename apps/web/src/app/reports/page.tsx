"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "../../components/app-shell";
import { DateNav, ErrorState, SegmentedControl, Skeleton, StatTile } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";
import { formatMoney } from "../../lib/format";
import { getReportRange, reportMetric } from "../../lib/task13";

type Summary = { revenue: string; cost: string; productionCost: string; wastageImpact: string; grossProfit: string; marginPct: string | null; costToRevenuePct: string | null };
export default function ReportsPage() {
  const [period, setPeriod] = useState("Day"); const [date, setDate] = useState(new Date().toISOString().slice(0, 10)); const [summary, setSummary] = useState<Summary | null>(null); const [error, setError] = useState("");
  useEffect(() => { const range = getReportRange(period as "Day" | "Week" | "Month" | "Custom", date); setError(""); apiFetch<Summary>(`/reports/summary?from=${range.from}&to=${range.to}`).then(setSummary).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad)); }, [period, date]);
  return <section><PageHeader title={copy.navigation.reports} /><div className="grid gap-4 p-4 md:p-6"><SegmentedControl options={["Day", "Week", "Month", "Custom"]} value={period} onChange={setPeriod} /><DateNav value={date} onChange={setDate} />{error ? <ErrorState message={error} /> : summary === null ? <Skeleton className="h-28" /> : <><div className="rounded-xl bg-leaf p-5 text-surface"><p className="text-sm">Gross profit</p><p className="mt-1 font-heading text-4xl font-tabular text-wheat">{formatMoney(summary.grossProfit)}</p><p className="mt-2 text-sm">Revenue {formatMoney(summary.revenue)} · Cost {formatMoney(summary.cost)}</p></div><div className="grid grid-cols-2 gap-3"><StatTile label="Revenue" value={formatMoney(summary.revenue)} /><StatTile label="Production cost" value={formatMoney(summary.productionCost)} /><StatTile label="Wastage impact" value={formatMoney(summary.wastageImpact)} /><StatTile label="Gross profit" value={formatMoney(summary.grossProfit)} accent /><StatTile label="Gross margin" value={summary.marginPct === null ? copy.screens.zeroRevenue : reportMetric("marginPct", summary.marginPct, summary.revenue)} /><StatTile label="Cost to revenue" value={summary.costToRevenuePct === null ? copy.screens.zeroRevenue : reportMetric("costToRevenuePct", summary.costToRevenuePct, summary.revenue)} /></div></>}</div></section>;
}
