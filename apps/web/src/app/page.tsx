"use client";

import Link from "next/link";
import { PageHeader } from "../components/app-shell";
import { Icon, type IconName } from "../components/icons";
import { DataState, ErrorState, Skeleton } from "../components/ui";
import { useApiResource } from "../lib/use-api-resource";
import { useRole } from "../lib/use-role";
import { copy } from "../lib/copy";
import { formatMoney } from "../lib/format";
import { getHomeActions, shouldFetchProfit } from "../lib/home-actions";

type Today = { revenue: string; productionCost: string; grossProfit: string };

const actionIcons: Record<string, IconName> = {
  "/shop": "sales",
  "/production/new": "bake",
  "/requests": "more",
  "/stock/new": "restock",
  "/shop/stock": "stock"
};

export default function HomePage() {
  const { role, loading: roleLoading, error: roleError, reload: reloadRole } = useRole();
  const showProfit = role !== undefined && shouldFetchProfit(role);
  const summary = useApiResource<Today>(showProfit ? "/reports/dashboard/today" : null);
  const actions = role === undefined ? [] : getHomeActions(role);
  const showAttention = role === "admin" || role === "worker";

  return (
    <section>
      <PageHeader title={copy.appName} />
      <div className="grid gap-4 p-4 md:p-6">
        {roleError ? <ErrorState message={roleError} onRetry={reloadRole} /> : null}
        {roleLoading ? <Skeleton className="h-36" /> : null}
        {!roleLoading && !roleError && role === undefined ? <p className="text-sm text-ink-muted">{copy.screens.retryLoad}</p> : null}
        {showProfit ? (
          <DataState state={summary} emptyText={copy.home.grossProfit} skeleton={<Skeleton className="h-36" />}>
            {(row) => (
              <div className="rounded-xl bg-leaf p-5">
                <p className="text-sm text-leaf-soft">{copy.home.grossProfit}</p>
                <p className="mt-1 font-heading text-4xl font-tabular text-wheat">{formatMoney(row.grossProfit)}</p>
                <p className="mt-3 text-sm text-surface">{copy.home.revenue} {formatMoney(row.revenue)} · {copy.home.cost} {formatMoney(row.productionCost)}</p>
              </div>
            )}
          </DataState>
        ) : null}

        {roleLoading ? <Skeleton className="h-24" /> : (
          <div className="grid grid-cols-2 gap-3">
            {actions.map((action) => (
              <Link key={`${action.href}-${action.label}`} href={action.href} className="flex min-h-24 items-center gap-3 rounded-xl border border-mist bg-surface p-4">
                <Icon name={actionIcons[action.href] ?? "home"} className="text-leaf" />
                <span className="font-medium">{action.label}</span>
              </Link>
            ))}
          </div>
        )}

        {showAttention ? (
          <div className="grid grid-cols-2 gap-3">
            <Link href="/stock" className="flex min-h-20 flex-col justify-center gap-1 rounded-xl border border-mist bg-surface p-4">
              <span className="flex items-center gap-2 font-medium"><Icon name="low" className="text-berry" size={18} />{copy.home.lowStock}</span>
              <span className="text-sm text-ink-muted">{copy.home.lowStockHint}</span>
            </Link>
            {role === "admin" ? (
              <Link href="/stock/prices" className="flex min-h-20 flex-col justify-center gap-1 rounded-xl border border-mist bg-surface p-4">
                <span className="flex items-center gap-2 font-medium"><Icon name="prices" className="text-leaf" size={18} />{copy.home.priceMissing}</span>
                <span className="text-sm text-ink-muted">{copy.home.priceMissingHint}</span>
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
