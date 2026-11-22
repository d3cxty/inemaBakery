"use client";

import { useEffect, useState } from "react";
import Decimal from "decimal.js";
import { PageHeader, StickyActionBar } from "../../components/app-shell";
import { DateNav, ErrorState, QtyStepper, SegmentedControl, Skeleton, Toast } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";
import { formatMoney } from "../../lib/format";

type Tier = { id: number; label: string; priceRwf: string | null };
export default function SalesPage() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10)); const [tiers, setTiers] = useState<Tier[] | null>(null); const [method, setMethod] = useState("cash"); const [counts, setCounts] = useState<Record<number, number>>({}); const [saving, setSaving] = useState(false); const [error, setError] = useState(""); const [toast, setToast] = useState("");
  useEffect(() => { apiFetch<Tier[]>("/products/tiers").then(setTiers).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Sales could not load.")); }, []);
  const totalUnits = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const revenue = (tiers ?? []).reduce((sum, tier) => tier.priceRwf === null ? sum : sum.plus(new Decimal(counts[tier.id] ?? 0).times(tier.priceRwf)), new Decimal(0));
  const save = async () => { setSaving(true); try { await apiFetch(`/sales/day/${date}`, { method: "PUT", body: JSON.stringify({ rows: (tiers ?? []).filter((tier) => (counts[tier.id] ?? 0) > 0).map((tier) => ({ tierId: tier.id, unitsSold: counts[tier.id], paymentMethod: method })) }) }); setToast(copy.screens.salesSaved); setTimeout(() => setToast(""), 4000); } catch (reason) { setError(reason instanceof Error ? reason.message : copy.screens.unsavedSales); } finally { setSaving(false); } };
  return <section><PageHeader title="Sales" /><div className="grid gap-4 p-4 md:p-6"><DateNav value={date} onChange={setDate} /><SegmentedControl options={["cash", "momo", "credit"]} value={method} onChange={setMethod} />{error ? <ErrorState message={error} /> : tiers === null ? <Skeleton className="h-24" /> : <div className="grid gap-2">{tiers.map((tier) => <div key={tier.id} className="flex min-h-20 items-center gap-3 rounded-xl border border-mist bg-surface p-4"><span className="min-w-0 flex-1">{tier.label}<span className="block text-sm text-ink-muted">{tier.priceRwf === null ? copy.priceMissing : formatMoney(tier.priceRwf)}</span></span><QtyStepper value={counts[tier.id] ?? 0} onChange={(value) => setCounts({ ...counts, [tier.id]: value })} /></div>)}</div>}</div><StickyActionBar><div className="flex items-center justify-between gap-3"><span className="font-tabular">{totalUnits} items · {formatMoney(revenue)}</span><button className="min-h-12 rounded-xl bg-leaf px-5 text-surface" disabled={saving} onClick={() => void save()}>{saving ? "Saving" : "Save sales"}</button></div></StickyActionBar>{toast ? <Toast message={toast} /> : null}</section>;
}
