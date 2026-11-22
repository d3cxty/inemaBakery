"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "../../../components/app-shell";
import { EmptyState, ErrorState, Skeleton, QtyStepper } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { copy } from "../../../lib/copy";

type Balance = { tierId: number; label?: string; unitsSent: number; unitsSold: number; unsoldUnits: number; balance: number };
export default function ShopStockPage() {
  const [rows, setRows] = useState<Balance[] | null>(null); const [error, setError] = useState("");
  useEffect(() => { apiFetch<Array<{ id: number; label: string }>>("/products/tiers").then(async (tiers) => Promise.all(tiers.map(async (tier) => ({ ...(await apiFetch<Balance>(`/shop/balance/${tier.id}`)), tierId: tier.id, label: tier.label })))).then(setRows).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad)); }, []);
  return <section><PageHeader title={copy.screens.shopStock} /><div className="grid gap-3 p-4 md:p-6">{error ? <ErrorState message={error} /> : rows === null ? <Skeleton className="h-24" /> : rows.length === 0 ? <EmptyState icon="product" message={copy.screens.noShopStock} /> : rows.map((row) => <article key={row.tierId} className="grid gap-2 rounded-xl border border-mist bg-surface p-4"><span className="font-medium">{row.label ?? `Tier ${row.tierId}`}</span><div className="grid grid-cols-2 gap-2 text-sm"><span>Sent <b className="float-right font-tabular">{row.unitsSent}</b></span><span>Sold <b className="float-right font-tabular">{row.unitsSold}</b></span><span>Unsold <b className="float-right font-tabular">{row.unsoldUnits}</b></span><span>Balance <b className="float-right font-tabular">{row.balance}</b></span></div></article>)}</div></section>;
}
