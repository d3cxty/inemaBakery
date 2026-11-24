"use client";

import { PageHeader } from "../../../components/app-shell";
import { DataState, EmptyState, Skeleton } from "../../../components/ui";
import { useApiResource } from "../../../lib/use-api-resource";
import { copy } from "../../../lib/copy";

type Product = { id: number; name: string };
type Balance = { sent: number; sold: number; unsoldOrWasted: number; balance: number };

function BalanceCard({ product }: { product: Product }) {
  const balance = useApiResource<Balance>(`/shop/balance/${product.id}`);
  return (
    <DataState state={balance} emptyText={copy.screens.noShopStock} skeleton={<Skeleton className="h-24" />}>
      {(row) => (
        <article className="grid min-w-0 gap-2 rounded-xl border border-mist bg-surface p-4">
          <span className="min-w-0 break-words font-medium">{product.name}</span>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <span>{copy.screens.sent} <b className="float-right font-tabular">{row.sent}</b></span>
            <span>{copy.screens.sold} <b className="float-right font-tabular">{row.sold}</b></span>
            <span>{copy.screens.unsoldOrWasted} <b className="float-right font-tabular">{row.unsoldOrWasted}</b></span>
            <span>{copy.screens.balance} <b className="float-right font-tabular">{row.balance}</b></span>
          </div>
        </article>
      )}
    </DataState>
  );
}

export default function ShopStockPage() {
  const products = useApiResource<Product[]>("/products");

  return (
    <section>
      <PageHeader title={copy.screens.shopStock} />
      <div className="grid gap-3 p-4 md:p-6">
        <DataState state={products} emptyText={copy.screens.noShopStock} skeleton={<Skeleton className="h-24" />}>
          {(rows) => rows.length === 0 ? <EmptyState icon="product" message={copy.screens.noShopStock} /> : rows.map((product) => <BalanceCard key={product.id} product={product} />)}
        </DataState>
      </div>
    </section>
  );
}
