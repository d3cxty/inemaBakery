"use client";

import { useEffect, useState } from "react";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { Icon } from "../../../components/icons";
import { BottomSheet, EmptyState, ErrorState, FilterChips, SearchField, Skeleton, useDisclosure } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { copy } from "../../../lib/copy";

type PriceRow = { id: number; name: string; purchaseUnitType: string; purchasePriceRwf: string | null };

export default function PricesPage() {
  const [rows, setRows] = useState<PriceRow[] | null>(null);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [csv, setCsv] = useState("");
  const [importPreview, setImportPreview] = useState<{ matched: unknown[]; unmatched: unknown[]; changed: unknown[] } | null>(null);
  const importSheet = useDisclosure();
  const changed = Object.keys(drafts).length;

  const load = () => apiFetch<PriceRow[]>(`/ingredients?${new URLSearchParams({ ...(search ? { search } : {}), ...(filter === "Missing" ? { filter: "missing-price" } : {}) })}`)
    .then(setRows)
    .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Prices could not load."));

  useEffect(() => { void load(); }, [search, filter]);

  const save = async () => {
    try {
      await apiFetch("/ingredients/prices/bulk", { method: "POST", body: JSON.stringify({ rows: Object.entries(drafts).map(([ingredientId, purchasePriceRwf]) => ({ ingredientId: Number(ingredientId), purchasePriceRwf })) }) });
      setDrafts({});
      setRows(null);
      void load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Prices could not save. Try again.");
    }
  };

  const previewImport = async () => {
    try {
      setImportPreview(await apiFetch<{ matched: unknown[]; unmatched: unknown[]; changed: unknown[] }>("/ingredients/prices/import?preview=true", { method: "POST", body: JSON.stringify({ csv }) }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.screens.importFailed);
    }
  };

  const applyImport = async () => {
    try {
      await apiFetch("/ingredients/prices/import?preview=false", { method: "POST", body: JSON.stringify({ csv }) });
      setImportPreview(null);
      setCsv("");
      importSheet.onClose();
      setRows(null);
      void load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.screens.importFailed);
    }
  };

  const exportCsv = async () => {
    const response = await fetch("/api/v1/ingredients/prices/export.csv", { credentials: "include" });
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "prices.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section>
      <PageHeader title="Prices" actions={<div className="flex gap-2">
        <button type="button" className="flex min-h-12 items-center gap-2 rounded-xl border border-mist px-3" onClick={importSheet.onOpen}><Icon name="import" />{copy.screens.importCsv}</button>
        <button type="button" className="flex min-h-12 items-center gap-2 rounded-xl border border-mist px-3" onClick={() => void exportCsv()}><Icon name="export" />Export CSV</button>
      </div>} />
      <div className="grid gap-4 p-4 md:p-6">
        <SearchField value={search} onChange={setSearch} />
        <FilterChips options={["All", "Missing"]} value={filter} onChange={setFilter} />
        {error ? <ErrorState message={error} onRetry={() => { setError(""); void load(); }} /> :
          rows === null ? <Skeleton className="h-24" /> :
            rows.length === 0 ? <EmptyState icon="product" message="No prices need cleaning." /> :
              <div className="grid gap-2">
                {rows.map((row) => (
                  <label key={row.id} className="grid gap-2 rounded-xl border border-mist bg-surface p-4">
                    <span className="font-medium">{row.name}</span>
                    <span className="text-sm text-ink-muted">{row.purchaseUnitType}</span>
                    <input className="min-h-12 rounded-xl border border-mist px-3 font-tabular" inputMode="decimal" placeholder="Price you pay" value={drafts[row.id] ?? row.purchasePriceRwf ?? ""} onChange={(event) => setDrafts({ ...drafts, [row.id]: event.target.value })} />
                  </label>
                ))}
              </div>}
      </div>
      <BottomSheet open={importSheet.open} title={copy.screens.importCsv} onClose={importSheet.onClose}>
        <label className="grid gap-2">
          <span>{copy.screens.importCsvPrompt}</span>
          <textarea className="min-h-40 rounded-xl border border-mist p-3" value={csv} onChange={(event) => setCsv(event.target.value)} />
        </label>
        {importPreview ? (
          <div className="rounded-xl border border-mist p-3 text-sm">
            <p>Matched: {importPreview.matched.length}</p>
            <p>Changed: {importPreview.changed.length}</p>
            <p>Unmatched: {importPreview.unmatched.length}</p>
          </div>
        ) : null}
        <StickyActionBar variant="sheet">
          <div className="grid gap-2 md:grid-cols-2">
            <button type="button" className="min-h-12 rounded-xl border border-mist px-3" onClick={() => void previewImport()}>{copy.screens.importPreview}</button>
            <button type="button" className="min-h-12 rounded-xl bg-leaf px-3 text-surface" onClick={() => void applyImport()} disabled={importPreview === null}>{copy.screens.applyImport}</button>
          </div>
        </StickyActionBar>
      </BottomSheet>
      <StickyActionBar><button type="button" onClick={() => void save()} className="flex min-h-12 w-full items-center justify-center rounded-xl bg-leaf text-surface">Save all{changed ? ` (${changed})` : ""}</button></StickyActionBar>
    </section>
  );
}
