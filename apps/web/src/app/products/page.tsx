"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader, StickyActionBar, type PublicRole } from "../../components/app-shell";
import { Icon } from "../../components/icons";
import { ProductForm, type ProductPayload } from "../../components/product-form";
import { BottomSheet, EmptyState, ErrorState, Skeleton, StatusBadge, Toast, useDisclosure } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";
import { formatProductPrice, toNameOptions } from "../../lib/options";

type Product = { id: number; name: string; active?: boolean | null; priceRwf?: string | null; ingredientCount?: number };
type ProductDetail = {
  id: number;
  name: string;
  active: boolean | null;
  priceRwf: string | null;
  overheadCostRwf: string;
  ingredients: Array<{ ingredientId: number; qtyBase: string; note: string | null }>;
};
type Ingredient = { id: number; name: string };

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [role, setRole] = useState<PublicRole>("alimentation");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [editing, setEditing] = useState<ProductDetail | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const editSheet = useDisclosure();
  const deleteSheet = useDisclosure();
  const isAdmin = role === "admin";

  const load = () => {
    setError("");
    return apiFetch<{ user: { role: PublicRole } }>("/auth/me").then(async (auth) => {
      setRole(auth.user.role);
      const [productRows, ingredientRows] = await Promise.all([
        apiFetch<Product[]>("/products"),
        apiFetch<Ingredient[]>("/ingredients")
      ]);
      const details = await Promise.all(productRows
        .filter((product) => product.id > 0)
        .map((product) => apiFetch<ProductDetail>(`/products/${product.id}`)));
      const counts = new Map(details.map((detail) => [detail.id, detail.ingredients.length]));
      setProducts(productRows.map((product) => ({ ...product, ingredientCount: counts.get(product.id) ?? 0 })));
      setIngredients(ingredientRows);
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad));
  };

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("created") === "1") setToast(copy.products.saved);
    void load();
  }, []);

  const refresh = async () => {
    setProducts(null);
    await load();
  };

  const openEdit = async (product: Product) => {
    setError("");
    try {
      const detail = await apiFetch<ProductDetail>(`/products/${product.id}`);
      setEditing(detail);
      editSheet.onOpen();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.screens.retryLoad);
    }
  };

  const saveProduct = async (values: ProductPayload) => {
    if (!editing) return;
    try {
      await apiFetch(`/products/${editing.id}`, { method: "PATCH", body: JSON.stringify(values) });
      editSheet.onClose();
      setEditing(null);
      setToast(copy.products.saved);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.screens.retryLoad);
      throw cause;
    }
  };

  const deleteProduct = async () => {
    if (!deleting) return;
    try {
      await apiFetch(`/products/${deleting.id}`, { method: "DELETE" });
      deleteSheet.onClose();
      setDeleting(null);
      setToast(copy.products.deleted);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.screens.retryLoad);
    }
  };

  return (
    <section>
      <PageHeader
        title={copy.products.title}
        actions={isAdmin ? (
          <div className="flex flex-wrap gap-2">
            <Link href="/templates" className="flex min-h-12 items-center gap-2 rounded-xl border border-mist px-3"><Icon name="recipes" size={16} />{copy.navigation.templates}</Link>
            <Link href="/products/new" className="flex min-h-12 items-center gap-2 rounded-xl bg-leaf px-4 text-surface"><Icon name="add" size={16} />{copy.products.add}</Link>
          </div>
        ) : undefined}
      />
      <div className="grid gap-3 p-4 md:p-6">
        {!isAdmin ? <p className="text-sm text-ink-muted">{copy.screens.askOwner}</p> : null}
        {error ? <ErrorState message={error} onRetry={() => { setError(""); void refresh(); }} /> : null}
        {products === null ? <Skeleton className="h-28" /> :
          products.length === 0 ? (
            <EmptyState
              icon="product"
              message={copy.products.noProducts}
              action={isAdmin ? <Link href="/products/new" className="min-h-12 rounded-xl bg-leaf px-4 py-3 text-surface">{copy.products.add}</Link> : undefined}
            />
          ) : products.map((product) => {
            const writable = isAdmin && product.id > 0;
            return (
              <article key={product.id} className="grid gap-3 rounded-xl border border-mist bg-surface p-4">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Icon name="product" className="text-leaf" />
                    <span className="min-w-0 break-words font-medium">{product.name}</span>
                    {product.active === false ? <StatusBadge status="pending" label={copy.screens.inactive} /> : null}
                  </div>
                  {writable ? (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="min-h-12 rounded-xl border border-mist px-3" onClick={() => void openEdit(product)}>{copy.form.rename}</button>
                      <button type="button" className="flex min-h-12 items-center gap-1 rounded-xl border border-berry px-3 text-berry" aria-label={`${copy.products.delete} ${product.name}`} onClick={() => { setDeleting(product); setError(""); deleteSheet.onOpen(); }}><Icon name="delete" size={16} /></button>
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm text-ink-muted">
                  <span className="font-tabular text-ink">{formatProductPrice(product.priceRwf)}</span>
                  <span>{product.ingredientCount ?? 0} {copy.products.ingredientCount}</span>
                </div>
              </article>
            );
          })}
      </div>
      <BottomSheet open={editSheet.open} title={copy.products.edit} onClose={editSheet.onClose}>
        {editing ? (
          <ProductForm
            key={editing.id}
            mode="edit"
            initial={{
              name: editing.name,
              priceRwf: editing.priceRwf ?? "",
              active: editing.active !== false,
              overheadCostRwf: editing.overheadCostRwf,
              ingredients: editing.ingredients.map((line) => ({ ingredientId: line.ingredientId, qtyBase: line.qtyBase, note: line.note ?? "" }))
            }}
            ingredientOptions={toNameOptions(ingredients)}
            onSubmit={(values) => void saveProduct(values)}
            submitLabel={copy.actions.save}
          />
        ) : null}
      </BottomSheet>
      <BottomSheet open={deleteSheet.open} title={copy.products.delete} onClose={deleteSheet.onClose}>
        <div className="grid gap-3">
          <p>{copy.products.deleteConfirm}</p>
          {error ? <ErrorState message={error} /> : null}
          <StickyActionBar variant="sheet">
            <div className="grid gap-2 md:grid-cols-2">
              <button type="button" className="min-h-12 rounded-xl border border-mist" onClick={deleteSheet.onClose}>{copy.products.keep}</button>
              <button type="button" className="min-h-12 rounded-xl bg-berry text-surface" onClick={() => void deleteProduct()}>{copy.products.delete}</button>
            </div>
          </StickyActionBar>
        </div>
      </BottomSheet>
      {toast ? <Toast message={toast} onDismiss={() => setToast("")} /> : null}
    </section>
  );
}
