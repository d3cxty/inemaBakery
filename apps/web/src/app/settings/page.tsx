"use client";

import { useState } from "react";
import { PageHeader, StickyActionBar } from "../../components/app-shell";
import { DataState, ErrorState, InputRow, Skeleton } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { useApiResource } from "../../lib/use-api-resource";
import { copy } from "../../lib/copy";

export default function SettingsPage() {
  const settings = useApiResource<{ defaultLowStockThreshold: string | null }>("/reports/settings");
  const [thresholdDraft, setThresholdDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const threshold = thresholdDraft ?? settings.data?.defaultLowStockThreshold ?? "";

  const save = async () => {
    try {
      await apiFetch("/reports/settings", { method: "PATCH", body: JSON.stringify({ defaultLowStockThreshold: threshold || null }) });
      setThresholdDraft(null);
      settings.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : copy.screens.retryLoad);
    }
  };

  return (
    <section>
      <PageHeader title={copy.screens.settings} />
      <div className="grid gap-4 p-4 md:max-w-2xl md:p-6">
        {error ? <ErrorState message={error} onRetry={() => setError("")} actionLabel={copy.screens.dismiss} /> : null}
        <DataState state={settings} emptyText={copy.screens.settings} skeleton={<Skeleton className="h-24" />}>
          {() => (
            <>
              <InputRow label="Default low-stock threshold" helper="Base units">
                <input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={threshold} onChange={(event) => setThresholdDraft(event.target.value)} />
              </InputRow>
              <button className="min-h-12 rounded-xl border border-mist px-4" onClick={() => void save()}>Save setting</button>
              <div className="grid gap-2">
                <p className="font-medium">Data</p>
                <button className="min-h-12 rounded-xl border border-mist px-4 text-left" onClick={() => window.open("/api/v1/reports/export/all.csv", "_blank")}>Download all data CSV</button>
              </div>
            </>
          )}
        </DataState>
      </div>
      <StickyActionBar><button className="min-h-12 w-full rounded-xl border border-berry px-4 text-berry" onClick={async () => { await apiFetch("/auth/logout", { method: "POST", body: "{}" }); window.location.assign("/login"); }}>Log out</button></StickyActionBar>
    </section>
  );
}
