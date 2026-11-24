"use client";

import { useState } from "react";
import { PageHeader } from "../../components/app-shell";
import { DataState, DateNav, ErrorState, SegmentedControl, Skeleton, StatTile } from "../../components/ui";
import { useApiResource } from "../../lib/use-api-resource";
import { useRole } from "../../lib/use-role";
import { copy } from "../../lib/copy";
import { formatMoney } from "../../lib/format";
import { getReportRange, reportMetric } from "../../lib/task13";

type Summary = { revenue: string; cost: string; productionCost: string; wastageImpact: string; grossProfit: string; marginPct: string | null; costToRevenuePct: string | null };

export default function ReportsPage() {
  const { role, loading: roleLoading, error: roleError, reload: reloadRole } = useRole();
  const [period, setPeriod] = useState("Day");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const range = getReportRange(period as "Day" | "Week" | "Month" | "Custom", date);
  const isAdmin = role === "admin";
  const summary = useApiResource<Summary>(isAdmin ? `/reports/summary?from=${range.from}&to=${range.to}` : null);

  return (
    <section>
      <PageHeader title={copy.navigation.reports} />
      <div className="grid gap-4 p-4 md:p-6">
        <SegmentedControl options={["Day", "Week", "Month", "Custom"]} value={period} onChange={setPeriod} />
        <DateNav value={date} onChange={setDate} />
        {roleError ? <ErrorState message={roleError} onRetry={reloadRole} /> : null}
        {roleLoading ? <Skeleton className="h-28" /> : null}
        {!roleLoading && role !== undefined && !isAdmin ? <p className="text-sm text-ink-muted">{copy.screens.askOwner}</p> : null}
        {isAdmin ? (
          <DataState state={summary} emptyText={copy.screens.retryLoad} skeleton={<Skeleton className="h-28" />}>
            {(row) => (
              <>
                <div className="rounded-xl bg-leaf p-5 text-surface">
                  <p className="text-sm">Gross profit</p>
                  <p className="mt-1 font-heading text-4xl font-tabular text-wheat">{formatMoney(row.grossProfit)}</p>
                  <p className="mt-2 text-sm">Revenue {formatMoney(row.revenue)} · Cost {formatMoney(row.cost)}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <StatTile label="Revenue" value={formatMoney(row.revenue)} />
                  <StatTile label="Production cost" value={formatMoney(row.productionCost)} />
                  <StatTile label="Wastage impact" value={formatMoney(row.wastageImpact)} />
                  <StatTile label="Gross profit" value={formatMoney(row.grossProfit)} accent />
                  <StatTile label="Gross margin" value={row.marginPct === null ? copy.screens.zeroRevenue : reportMetric("marginPct", row.marginPct, row.revenue)} />
                  <StatTile label="Cost to revenue" value={row.costToRevenuePct === null ? copy.screens.zeroRevenue : reportMetric("costToRevenuePct", row.costToRevenuePct, row.revenue)} />
                </div>
              </>
            )}
          </DataState>
        ) : null}
      </div>
    </section>
  );
}
