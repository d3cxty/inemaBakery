"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "../components/app-shell";
import { Icon, type IconName } from "../components/icons";
import { ErrorState, Skeleton } from "../components/ui";
import { apiFetch } from "../lib/api";
import { copy } from "../lib/copy";
import { formatMoney } from "../lib/format";
import { getHomeActions, shouldFetchProfit } from "../lib/home-actions";

type Today = { revenue: string; productionCost: string; grossProfit: string };
type PublicRole = "admin" | "worker" | "alimentation";

const actionIcons: Record<string, IconName> = {
  "/shop": "sales",
  "/production/new": "bake",
  "/requests": "more",
  "/stock/new": "restock",
  "/shop/stock": "stock"
};

export default function HomePage() {
  const [role, setRole] = useState<PublicRole | null>(null);
  const [summary, setSummary] = useState<Today | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void apiFetch<{ user: { role: PublicRole } }>("/auth/me")
      .then((auth) => setRole(auth.user.role))
      .catch(() => setRole("alimentation"));
  }, []);

  useEffect(() => {
    if (role === null || !shouldFetchProfit(role)) return;
    void apiFetch<Today>("/reports/dashboard/today")
      .then(setSummary)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad));
  }, [role]);

  const actions = role === null ? [] : getHomeActions(role);
  const showAttention = role === "admin" || role === "worker";

  return (
    <section>
      <PageHeader title={copy.appName} />
      <div className="grid gap-4 p-4 md:p-6">
        {role === null ? <Skeleton className="h-36" /> : shouldFetchProfit(role) ? (
          error ? <ErrorState message={error} /> : summary === null ? <Skeleton className="h-36" /> : (
            <div className="rounded-xl bg-leaf p-5">
              <p className="text-sm text-leaf-soft">{copy.home.grossProfit}</p>
              <p className="mt-1 font-heading text-4xl font-tabular text-wheat">{formatMoney(summary.grossProfit)}</p>
              <p className="mt-3 text-sm text-surface">{copy.home.revenue} {formatMoney(summary.revenue)} · {copy.home.cost} {formatMoney(summary.productionCost)}</p>
            </div>
          )
        ) : null}

        {role === null ? <Skeleton className="h-24" /> : (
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
