"use client";

import { useEffect, useState } from "react";
import { PageHeader, StickyActionBar } from "../../components/app-shell";
import { EmptyState, ErrorState, InputRow, Skeleton } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";

export default function SettingsPage() {
  const [threshold, setThreshold] = useState(""); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  useEffect(() => { apiFetch<{ defaultLowStockThreshold: string | null }>("/reports/settings").then((row) => setThreshold(row.defaultLowStockThreshold ?? "")).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad)).finally(() => setLoading(false)); }, []);
  const save = async () => { try { await apiFetch("/reports/settings", { method: "PATCH", body: JSON.stringify({ defaultLowStockThreshold: threshold || null }) }); } catch (reason) { setError(reason instanceof Error ? reason.message : copy.screens.retryLoad); } };
  return <section><PageHeader title={copy.screens.settings} /><div className="grid gap-4 p-4 md:max-w-2xl md:p-6">{error ? <ErrorState message={error} /> : loading ? <Skeleton className="h-24" /> : <><InputRow label="Default low-stock threshold" helper="Base units"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={threshold} onChange={(event) => setThreshold(event.target.value)} /></InputRow><button className="min-h-12 rounded-xl border border-mist px-4" onClick={() => void save}>Save setting</button><div className="grid gap-2"><p className="font-medium">Data</p><button className="min-h-12 rounded-xl border border-mist px-4 text-left" onClick={() => window.open("/api/v1/reports/export/all.csv", "_blank")}>Download all data CSV</button></div></>}</div><StickyActionBar><button className="min-h-12 w-full rounded-xl border border-berry px-4 text-berry" onClick={async () => { await apiFetch("/auth/logout", { method: "POST", body: "{}" }); window.location.assign("/login"); }}>Log out</button></StickyActionBar></section>;
}
