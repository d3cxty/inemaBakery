"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { PageHeader, StickyActionBar, type PublicRole } from "../../components/app-shell";
import { DateNav, EmptyState, ErrorState, QtyStepper, SegmentedControl, Skeleton, Toast } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";
import { formatMoney } from "../../lib/format";
import { tierLabel } from "../../lib/options";
import { buildEndOfDayPayload, calculateSalesTotal, canRecordSales, getShopSections, isValidCount } from "../../lib/shop-workspace";

type Tier = { id: number; label: string; productName?: string | null; priceRwf: string | null };
type SavedSale = { tierId: number; unitsSold: number; paymentMethod: string };
type Reconciliation = { expected: string; counted: string; variance: string };
type EndCount = { unsoldUnits: number; leftoverUnits: number; wastageUnits: number };

const paymentMethods = [
  { value: "cash", label: copy.screens.cash },
  { value: "momo", label: copy.screens.momo },
  { value: "credit", label: copy.screens.credit }
] as const;

export default function ShopPage() {
  const [role, setRole] = useState<PublicRole | null>(null);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [tiers, setTiers] = useState<Tier[] | null>(null);
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [method, setMethod] = useState<(typeof paymentMethods)[number]["value"]>("cash");
  const [endCounts, setEndCounts] = useState<Record<number, EndCount>>({});
  const [countedCash, setCountedCash] = useState("");
  const [countedMomo, setCountedMomo] = useState("");
  const [reason, setReason] = useState("");
  const [reconciliation, setReconciliation] = useState<Reconciliation | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");

  const sells = role !== null && canRecordSales(role);

  const refreshReconciliation = useCallback(async () => {
    setReconciliation(await apiFetch<Reconciliation>(`/shop/reconcile/${date}`));
  }, [date]);

  const load = useCallback(async () => {
    const auth = await apiFetch<{ user: { role: PublicRole } }>("/auth/me");
    setRole(auth.user.role);
    if (canRecordSales(auth.user.role)) {
      const [loadedTiers, saved] = await Promise.all([
        apiFetch<Tier[]>("/products/tiers"),
        apiFetch<SavedSale[]>(`/shop/sales?date=${date}`)
      ]);
      setTiers(loadedTiers);
      const nextCounts: Record<number, number> = {};
      for (const row of saved) nextCounts[row.tierId] = row.unitsSold;
      setCounts(nextCounts);
      await refreshReconciliation();
    }
    setError("");
  }, [date, refreshReconciliation]);

  useEffect(() => {
    void load().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad));
  }, [load]);

  const changeDate = (next: string) => {
    setDate(next);
    setCounts({});
    setEndCounts({});
    setCountedCash("");
    setCountedMomo("");
    setReason("");
    setReconciliation(null);
    setError("");
    setToast("");
  };

  const setCount = (tierId: number, value: number) => setCounts({ ...counts, [tierId]: value });

  const setEndCount = (tierId: number, field: keyof EndCount, value: number) => {
    const current = endCounts[tierId] ?? { unsoldUnits: 0, leftoverUnits: 0, wastageUnits: 0 };
    setEndCounts({ ...endCounts, [tierId]: { ...current, [field]: value } });
  };

  const saveSales = async () => {
    setSaving(true);
    try {
      await apiFetch(`/shop/sales/day/${date}`, {
        method: "PUT",
        body: JSON.stringify({
          rows: (tiers ?? []).filter((tier) => (counts[tier.id] ?? 0) > 0).map((tier) => ({
            tierId: tier.id, unitsSold: counts[tier.id], paymentMethod: method
          }))
        })
      });
      await refreshReconciliation();
      setToast(copy.screens.salesSaved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.screens.unsavedSales);
    } finally {
      setSaving(false);
    }
  };

  const saveEndOfDay = async () => {
    setSaving(true);
    try {
      if (!isValidCount(countedCash) || !isValidCount(countedMomo)) throw new Error(copy.screens.countInvalid);
      const payload = buildEndOfDayPayload(date, countedCash, countedMomo, (tiers ?? []).map((tier) => ({
        tierId: tier.id,
        ...(endCounts[tier.id] ?? { unsoldUnits: 0, leftoverUnits: 0, wastageUnits: 0 })
      })), reason);
      await apiFetch("/shop/end-of-day", { method: "POST", body: JSON.stringify(payload) });
      await refreshReconciliation();
      setToast(copy.screens.endOfDaySaved);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.screens.retryLoad);
    } finally {
      setSaving(false);
    }
  };

  const revenue = calculateSalesTotal(tiers ?? [], counts);
  const sections = role === null ? [] : getShopSections(role);

  return (
    <section>
      <PageHeader title={copy.navigation.shop} />
      <div className="grid gap-4 p-4 md:p-6">
        {error ? <ErrorState message={error} onRetry={() => { void load().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad)); }} /> : null}
        {role === null ? <Skeleton className="h-20" /> : (
          <nav className="flex flex-wrap gap-2" aria-label={copy.navigation.shop}>
            {sections.map((section) => <Link key={section.href} href={section.href} className="flex min-h-12 items-center rounded-xl border border-mist bg-surface px-4 text-sm text-ink">{section.label}</Link>)}
          </nav>
        )}
        {!sells ? null : (
          <>
            <section className="grid gap-3 rounded-xl border border-mist bg-surface p-4">
              <h2 className="font-heading text-lg font-semibold">{copy.screens.recordSales}</h2>
              <DateNav value={date} onChange={changeDate} />
              <SegmentedControl
                options={paymentMethods.map((item) => item.label)}
                value={paymentMethods.find((item) => item.value === method)?.label ?? copy.screens.cash}
                onChange={(label) => {
                  const selected = paymentMethods.find((item) => item.label === label);
                  if (selected) setMethod(selected.value);
                }}
              />
              {tiers === null ? <Skeleton className="h-24" /> : tiers.length === 0 ? <EmptyState icon="product" message={copy.screens.noTiers} /> : (
                <div className="grid gap-2">
                  {tiers.map((tier) => (
                    <article key={tier.id} className="flex min-h-20 items-center gap-3 rounded-xl border border-mist p-3">
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{tierLabel(tier)}</span>
                        <span className="text-sm text-ink-muted">{tier.priceRwf === null ? copy.priceMissing : formatMoney(tier.priceRwf)}</span>
                      </span>
                      <QtyStepper value={counts[tier.id] ?? 0} onChange={(value) => setCount(tier.id, value)} />
                    </article>
                  ))}
                </div>
              )}
            </section>
            <StickyActionBar>
              <div className="flex items-center justify-between gap-3">
                <span className="font-tabular">{formatMoney(revenue)}</span>
                <button type="button" className="min-h-12 rounded-xl bg-leaf px-5 text-surface disabled:opacity-60" disabled={saving || tiers === null} onClick={() => void saveSales()}>{copy.actions.save} {copy.screens.recordSales}</button>
              </div>
            </StickyActionBar>

            <section className="grid gap-3 rounded-xl border border-mist bg-surface p-4 md:mt-6">
              <h2 className="font-heading text-lg font-semibold">{copy.screens.endOfDay}</h2>
              <p className="text-sm text-ink-muted">{copy.screens.endOfDayHint}</p>
              {reconciliation === null ? <Skeleton className="h-12" /> : (
                <div className="flex flex-wrap gap-4 text-sm">
                  <span>{copy.screens.expected}: <strong className="font-tabular">{formatMoney(reconciliation.expected)}</strong></span>
                  <span>{copy.screens.variance}: <strong className="font-tabular">{formatMoney(reconciliation.variance)}</strong></span>
                </div>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="grid gap-1 text-sm"><span>{copy.screens.countedCash}</span><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={countedCash} onChange={(event) => setCountedCash(event.target.value)} /></label>
                <label className="grid gap-1 text-sm"><span>{copy.screens.countedMomo}</span><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={countedMomo} onChange={(event) => setCountedMomo(event.target.value)} /></label>
              </div>
              <label className="grid gap-1 text-sm"><span>{copy.form.reasonLabel}</span><input className="min-h-12 rounded-xl border border-mist px-3" value={reason} onChange={(event) => setReason(event.target.value)} /></label>
              {tiers === null ? null : tiers.length === 0 ? null : (
                <div className="grid gap-2">
                  {tiers.map((tier) => {
                    const countsForTier = endCounts[tier.id] ?? { unsoldUnits: 0, leftoverUnits: 0, wastageUnits: 0 };
                    return (
                      <div key={tier.id} className="rounded-xl border border-mist p-3">
                        <p className="font-medium">{tierLabel(tier)}</p>
                        <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
                          {(["unsoldUnits", "leftoverUnits", "wastageUnits"] as const).map((field) => (
                            <label key={field} className="grid gap-1">
                              <span className="text-ink-muted">{field === "unsoldUnits" ? copy.screens.unsold : field === "leftoverUnits" ? copy.screens.leftover : copy.screens.wastage}</span>
                              <input className="min-h-12 rounded-xl border border-mist px-2" inputMode="numeric" min="0" value={countsForTier[field]} onChange={(event) => setEndCount(tier.id, field, Math.max(0, Number(event.target.value) || 0))} />
                            </label>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <button type="button" className="min-h-12 rounded-xl border border-leaf px-4 text-leaf disabled:opacity-60" disabled={saving} onClick={() => void saveEndOfDay()}>{copy.screens.saveEndOfDay}</button>
            </section>
          </>
        )}
      </div>
      {toast ? <Toast message={toast} onDismiss={() => setToast("")} /> : null}
    </section>
  );
}
