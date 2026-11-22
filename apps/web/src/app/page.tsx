"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "../components/app-shell";
import { Icon } from "../components/icons";
import { ErrorState, Skeleton, StatTile } from "../components/ui";
import { apiFetch } from "../lib/api";
import { copy } from "../lib/copy";
import { formatMoney } from "../lib/format";

type Today = { revenue: string; productionCost: string; grossProfit: string };
export default function HomePage() {
  const [role, setRole] = useState<"admin" | "worker" | "alimentation">("worker");
  const [summary, setSummary] = useState<Today | null>(null); const [error, setError] = useState("");
  useEffect(() => { apiFetch<{ user: { role: "admin" | "worker" | "alimentation" } }>("/auth/me").then((auth) => setRole(auth.user.role)).catch(() => setRole("alimentation")); apiFetch<Today>("/reports/dashboard/today").then(setSummary).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad)); }, []);
  const actions = role === "alimentation" ? [{ href: "/sales", label: "Log sales", icon: "sales" as const }, { href: "/requests", label: "Send request", icon: "more" as const }] : role === "worker" ? [{ href: "/production/new", label: "Log a batch", icon: "bake" as const }, { href: "/stock", label: "Restock", icon: "restock" as const }, { href: "/requests", label: "Send request", icon: "more" as const }] : [{ href: "/sales", label: "Log sales", icon: "sales" as const }, { href: "/production/new", label: "Log a batch", icon: "bake" as const }, { href: "/requests", label: "Send request", icon: "more" as const }, { href: "/stock/new", label: "Restock", icon: "restock" as const }];
  return <section><PageHeader title={copy.appName} /><div className="grid gap-4 p-4 md:p-6">{role === "admin" ? error ? <ErrorState message={error} /> : summary === null ? <Skeleton className="h-36" /> : <div className="rounded-xl bg-leaf p-5"><p className="text-sm text-leaf-soft">Today&apos;s gross profit</p><p className="mt-1 font-heading text-4xl font-tabular text-wheat">{formatMoney(summary.grossProfit)}</p><p className="mt-3 text-sm text-surface">Revenue {formatMoney(summary.revenue)} · Cost {formatMoney(summary.productionCost)}</p></div> : null}<div className="grid grid-cols-2 gap-3">{actions.map((action) => <Link key={action.href} href={action.href} className="flex min-h-24 items-center gap-3 rounded-xl border border-mist bg-surface p-4"><Icon name={action.icon} className="text-leaf" /><span className="font-medium">{action.label}</span></Link>)}</div><div className="grid grid-cols-2 gap-3"><Link href="/stock" className="rounded-xl border border-mist bg-surface p-4"><p className="text-sm text-ink-muted">Low stock</p><p className="mt-1 font-heading text-2xl font-tabular">View</p></Link><Link href="/prices" className="rounded-xl border border-mist bg-surface p-4"><p className="text-sm text-ink-muted">Price missing</p><p className="mt-1 font-heading text-2xl font-tabular">View</p></Link></div></div></section>;
}
