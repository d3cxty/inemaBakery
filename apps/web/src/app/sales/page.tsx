"use client";

import { useState } from "react";
import { PageHeader, StickyActionBar } from "../../components/app-shell";
import { DateNav, ErrorState, QtyStepper, SegmentedControl, Skeleton } from "../../components/ui";
import { apiFetch } from "../../lib/api";

const tiers = [{ tierId: 1, label: "Sandwich Standard", price: "1500" }, { tierId: 2, label: "Chapati Standard", price: "200" }, { tierId: 3, label: "Umundazi Big", price: "500" }];
export default function SalesPage() {
  const [date, setDate] = useState("2026-11-21");
  const [method, setMethod] = useState("cash");
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const totalUnits = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const revenue = tiers.reduce((sum, tier) => sum + (counts[tier.tierId] ?? 0) * Number(tier.price), 0);
  const save = async () => { setSaving(true); try { await apiFetch(`/sales/day/${date}`, { method: "PUT", body: JSON.stringify({ rows: tiers.filter((tier) => counts[tier.tierId]).map((tier) => ({ tierId: tier.tierId, unitsSold: counts[tier.tierId], paymentMethod: method })) }) }); } catch (reason) { setError(reason instanceof Error ? reason.message : "Sales could not save."); } finally { setSaving(false); } };
  return <section><PageHeader title="Sales" /><div className="grid gap-4 p-4 md:p-6"><DateNav value={date} onChange={setDate} /><SegmentedControl options={["cash", "momo", "credit"]} value={method} onChange={setMethod} />{error ? <ErrorState message={error} /> : null}<div className="grid gap-2">{tiers.map((tier) => <div key={tier.tierId} className="flex min-h-16 items-center gap-3 rounded-xl border border-mist bg-surface p-3"><span className="flex-1">{tier.label}<span className="block text-sm text-ink-muted">RWF {Number(tier.price).toLocaleString()}</span></span><QtyStepper value={counts[tier.tierId] ?? 0} onChange={(value) => setCounts({ ...counts, [tier.tierId]: value })} /></div>)}</div></div><StickyActionBar><div className="flex items-center justify-between"><span>{totalUnits} items | RWF {revenue.toLocaleString()}</span><button className="min-h-12 rounded-xl bg-leaf px-5 text-surface" disabled={saving} onClick={save}>Save sales</button></div></StickyActionBar></section>;
}
