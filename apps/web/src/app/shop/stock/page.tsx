"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "../../../components/app-shell";
import { EmptyState, ErrorState, Skeleton } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { copy } from "../../../lib/copy";
import { tierLabel } from "../../../lib/options";

type Balance = { tierId: number; sent: number; sold: number; unsoldOrWasted: number; balance: number };
type BalanceRow = Balance & { id: number; label: string; productName?: string | null };

export default function ShopStockPage() {
  const [rows, setRows] = useState<BalanceRow[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<Array<{ id: number; label: string; productName?: string | null }>>("/products/tiers")
      .then((tiers) => Promise.all(tiers.map(async (tier) => ({
        ...(await apiFetch<Balance>(`/shop/balance/${tier.id}`)),
        id: tier.id,
        label: tier.label,
        productName: tier.productName
      }))))
      .then(setRows)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad));
  }, []);

  return (
    <section>
      <PageHeader title={copy.screens.shopStock} />
      <div className="grid gap-3 p-4 md:p-6">
        {error ? <ErrorState message={error} onRetry={() => { setError(""); window.location.reload(); }} /> :
          rows === null ? <Skeleton className="h-24" /> :
            rows.length === 0 ? <EmptyState icon="product" message={copy.screens.noShopStock} /> :
              rows.map((row) => (
                <article key={row.id} className="grid gap-2 rounded-xl border border-mist bg-surface p-4">
                  <span className="font-medium">{tierLabel(row) || copy.requests.unknownTier}</span>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <span>{copy.screens.sent} <b className="float-right font-tabular">{row.sent}</b></span>
                    <span>{copy.screens.sold} <b className="float-right font-tabular">{row.sold}</b></span>
                    <span>{copy.screens.unsoldOrWasted} <b className="float-right font-tabular">{row.unsoldOrWasted}</b></span>
                    <span>{copy.screens.balance} <b className="float-right font-tabular">{row.balance}</b></span>
                  </div>
                </article>
              ))}
      </div>
    </section>
  );
}
