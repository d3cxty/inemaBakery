"use client";

import Decimal from "decimal.js";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader, StickyActionBar, type PublicRole } from "../../components/app-shell";
import { Icon } from "../../components/icons";
import { ProductForm } from "../../components/product-form";
import { BottomSheet, EmptyState, ErrorState, InputRow, NameSelect, Skeleton, StatusBadge, Toast, useDisclosure } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";
import { formatMoney } from "../../lib/format";
import { tierLabel, toNameOptions } from "../../lib/options";

type Product = { id: number; name: string; active?: boolean | null };
type Tier = { id: number; productId?: number; productName?: string | null; label: string; priceRwf: string; effectiveDate?: string | null; active?: boolean | null };
type TierDraft = { id?: number; productId: string; label: "Standard" | "Large"; priceRwf: string; effectiveDate: string };

const labels = [copy.legacyTiers.standard, copy.legacyTiers.large] as const;

function tierForProduct(tier: Tier, product: Product): boolean {
  return tier.productId === product.id || (product.id === 0 && tier.productId === undefined && tier.productName === product.name);
}

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [role, setRole] = useState<PublicRole>("alimentation");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [editing, setEditing] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);
  const [tierDraft, setTierDraft] = useState<TierDraft | null>(null);
  const [deletingTier, setDeletingTier] = useState<Tier | null>(null);
  const editSheet = useDisclosure();
  const deleteSheet = useDisclosure();
  const tierSheet = useDisclosure();
  const tierDeleteSheet = useDisclosure();
  const isAdmin = role === "admin";

  const load = () => {
    setError("");
    return apiFetch<{ user: { role: PublicRole } }>("/auth/me").then(async (auth) => {
      setRole(auth.user.role);
      const [productRows, tierRows] = await Promise.all([
        apiFetch<Product[]>("/products"),
        apiFetch<Tier[]>("/products/tiers")
      ]);
      setProducts(productRows);
      setTiers(tierRows);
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

  const openEdit = (product: Product) => {
    setEditing(product);
    setError("");
    editSheet.onOpen();
  };

  const openTier = (product?: Product, tier?: Tier) => {
    setTierDraft({
      id: tier?.id,
      productId: String(tier?.productId ?? product?.id ?? ""),
      label: tier?.label === copy.legacyTiers.large ? copy.legacyTiers.large : copy.legacyTiers.standard,
      priceRwf: tier?.priceRwf ?? "",
      effectiveDate: tier?.effectiveDate ?? ""
    });
    setError("");
    tierSheet.onOpen();
  };

  const saveProduct = async (values: { name: string; active: boolean }) => {
    if (!editing) return;
    try {
      await apiFetch(`/products/${editing.id}`, { method: "PATCH", body: JSON.stringify(values) });
      editSheet.onClose();
      setEditing(null);
      setToast(copy.products.saved);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.screens.retryLoad);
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

  const saveTier = async () => {
    if (!tierDraft) return;
    const price = tierDraft.priceRwf.trim();
    let validPrice = false;
    if (/^\d+(\.\d+)?$/.test(price)) {
      try { validPrice = new Decimal(price).gt(0); } catch { validPrice = false; }
    }
    if (!tierDraft.productId || !validPrice) {
      setError(copy.products.invalidTier);
      return;
    }
    try {
      const body = JSON.stringify({
        ...(tierDraft.id === undefined ? { productId: Number(tierDraft.productId) } : {}),
        label: tierDraft.label,
        priceRwf: price,
        ...(tierDraft.effectiveDate ? { effectiveDate: tierDraft.effectiveDate } : {})
      });
      await apiFetch(tierDraft.id === undefined ? "/products/tiers" : `/products/tiers/${tierDraft.id}`, {
        method: tierDraft.id === undefined ? "POST" : "PATCH",
        body
      });
      tierSheet.onClose();
      setTierDraft(null);
      setToast(copy.products.tierSaved);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.screens.retryLoad);
    }
  };

  const deleteTier = async () => {
    if (!deletingTier) return;
    try {
      await apiFetch(`/products/tiers/${deletingTier.id}`, { method: "DELETE" });
      tierDeleteSheet.onClose();
      setDeletingTier(null);
      setToast(copy.products.tierDeleted);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.screens.retryLoad);
    }
  };

  return (
    <section>
      <PageHeader
        title={copy.products.title}
        actions={isAdmin ? <Link href="/products/new" className="flex min-h-12 items-center gap-2 rounded-xl bg-leaf px-4 text-surface"><Icon name="add" size={16} />{copy.products.add}</Link> : undefined}
      />
      <div className="grid gap-3 p-4 md:p-6">
        {error ? <ErrorState message={error} onRetry={() => { setError(""); void refresh(); }} /> : null}
        {products === null ? <Skeleton className="h-28" /> :
          products.length === 0 ? (
            <EmptyState
              icon="product"
              message={copy.products.noProducts}
              action={isAdmin ? <Link href="/products/new" className="min-h-12 rounded-xl bg-leaf px-4 py-3 text-surface">{copy.products.add}</Link> : undefined}
            />
          ) : products.map((product) => {
            const rows = tiers.filter((tier) => tierForProduct(tier, product));
            const writable = isAdmin && product.id > 0;
            return (
              <article key={product.id} className="grid gap-3 rounded-xl border border-mist bg-surface p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon name="product" className="text-leaf" />
                    <span className="font-medium">{product.name}</span>
                    {product.active === false ? <StatusBadge status="pending" label={copy.screens.inactive} /> : null}
                  </div>
                  {writable ? (
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="min-h-12 rounded-xl border border-mist px-3" onClick={() => openEdit(product)}>{copy.form.rename}</button>
                      <button type="button" className="flex min-h-12 items-center gap-1 rounded-xl border border-berry px-3 text-berry" aria-label={`${copy.products.delete} ${product.name}`} onClick={() => { setDeleting(product); setError(""); deleteSheet.onOpen(); }}><Icon name="delete" size={16} /></button>
                    </div>
                  ) : null}
                </div>
                <div className="grid gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-heading text-base">{copy.products.tiers}</h2>
                    {writable ? <button type="button" className="flex min-h-12 items-center gap-1 rounded-xl bg-leaf px-3 text-surface" onClick={() => openTier(product)}><Icon name="add" size={16} />{copy.products.addTier}</button> : null}
                  </div>
                  <p className="text-sm text-ink-muted">{copy.products.tierHint}</p>
                  {rows.length === 0 ? <p className="text-sm text-ink-muted">{copy.products.noTiers}</p> : rows.map((tier) => (
                    <div key={tier.id} className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl border border-mist p-3">
                      <span className="font-medium">{tier.label}</span>
                      <span className="flex flex-wrap items-center gap-3">
                        <span className="font-tabular">{formatMoney(tier.priceRwf)}</span>
                        {isAdmin && tier.productId !== undefined && tier.id > 0 ? (
                          <>
                            <button type="button" className="min-h-12 rounded-xl border border-mist px-3" aria-label={`${copy.products.editTier} ${tierLabel(tier)}`} onClick={() => openTier(undefined, tier)}><Icon name="edit" size={16} /></button>
                            <button type="button" className="min-h-12 rounded-xl border border-berry px-3 text-berry" aria-label={`${copy.products.deleteTier} ${tierLabel(tier)}`} onClick={() => { setDeletingTier(tier); setError(""); tierDeleteSheet.onOpen(); }}><Icon name="delete" size={16} /></button>
                          </>
                        ) : null}
                      </span>
                    </div>
                  ))}
                </div>
              </article>
            );
          })}
      </div>
      <BottomSheet open={editSheet.open} title={copy.products.edit} onClose={editSheet.onClose}>
        {editing ? <ProductForm key={editing.id} mode="edit" initial={{ name: editing.name, active: editing.active !== false }} onSubmit={(values) => void saveProduct(values)} submitLabel={copy.actions.save} /> : null}
      </BottomSheet>
      <BottomSheet open={deleteSheet.open} title={copy.products.delete} onClose={deleteSheet.onClose}>
        <div className="grid gap-3">
          <p>{copy.products.deleteConfirm}</p>
          {error ? <ErrorState message={error} /> : null}
          <StickyActionBar>
            <div className="grid gap-2 md:grid-cols-2">
              <button type="button" className="min-h-12 rounded-xl border border-mist" onClick={deleteSheet.onClose}>{copy.products.keep}</button>
              <button type="button" className="min-h-12 rounded-xl bg-berry text-surface" onClick={() => void deleteProduct()}>{copy.products.delete}</button>
            </div>
          </StickyActionBar>
        </div>
      </BottomSheet>
      <BottomSheet open={tierSheet.open} title={tierDraft?.id === undefined ? copy.products.addTier : copy.products.editTier} onClose={tierSheet.onClose}>
        {tierDraft ? (
          <div className="grid gap-4">
            {tierDraft.id === undefined ? (
              <InputRow label={copy.form.product}>
                <NameSelect ariaLabel={copy.form.product} placeholder={copy.form.chooseProduct} value={tierDraft.productId} onChange={(value) => setTierDraft((current) => current ? { ...current, productId: value } : current)} options={toNameOptions((products ?? []).filter((product) => product.id > 0))} />
              </InputRow>
            ) : null}
            <InputRow label={copy.products.tierLabel}>
              <NameSelect ariaLabel={copy.products.tierLabel} value={tierDraft.label} onChange={(value) => setTierDraft((current) => current ? { ...current, label: value as "Standard" | "Large" } : current)} options={labels.map((label) => ({ value: label, label }))} />
            </InputRow>
            <InputRow label={copy.products.price}>
              <input className="min-h-12 w-full rounded-xl border border-mist bg-surface px-3 font-tabular" inputMode="decimal" autoComplete="off" value={tierDraft.priceRwf} onFocus={(event) => event.currentTarget.select()} onChange={(event) => setTierDraft((current) => current ? { ...current, priceRwf: event.target.value } : current)} />
            </InputRow>
            <InputRow label={copy.products.effectiveDate}>
              <input type="date" className="min-h-12 w-full rounded-xl border border-mist bg-surface px-3" value={tierDraft.effectiveDate} onChange={(event) => setTierDraft((current) => current ? { ...current, effectiveDate: event.target.value } : current)} />
            </InputRow>
            {error ? <ErrorState message={error} /> : null}
            <StickyActionBar><button type="button" className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={() => void saveTier()}>{copy.actions.save}</button></StickyActionBar>
          </div>
        ) : null}
      </BottomSheet>
      <BottomSheet open={tierDeleteSheet.open} title={copy.products.deleteTier} onClose={tierDeleteSheet.onClose}>
        <div className="grid gap-3">
          <p>{copy.products.deleteTierConfirm}</p>
          {error ? <ErrorState message={error} /> : null}
          <StickyActionBar>
            <div className="grid gap-2 md:grid-cols-2">
              <button type="button" className="min-h-12 rounded-xl border border-mist" onClick={tierDeleteSheet.onClose}>{copy.products.keepTier}</button>
              <button type="button" className="min-h-12 rounded-xl bg-berry text-surface" onClick={() => void deleteTier()}>{copy.products.deleteTier}</button>
            </div>
          </StickyActionBar>
        </div>
      </BottomSheet>
      {toast ? <Toast message={toast} onDismiss={() => setToast("")} /> : null}
    </section>
  );
}
