"use client";

import { useState } from "react";
import { PageHeader } from "../../components/app-shell";
import { DataState, SearchField, Skeleton } from "../../components/ui";
import { useApiResource } from "../../lib/use-api-resource";
import { copy } from "../../lib/copy";

type AuditRow = { id: number; actorName?: string; action: string; entity: string; createdAt: string };

export default function AuditPage() {
  const [search, setSearch] = useState("");
  const rows = useApiResource<AuditRow[]>("/audit");

  return (
    <section>
      <PageHeader title={copy.screens.audit} />
      <div className="grid gap-3 p-4 md:p-6">
        <SearchField value={search} onChange={setSearch} />
        <DataState state={rows} emptyText={copy.screens.noAudit} skeleton={<Skeleton className="h-24" />}>
          {(entries) => {
            const filtered = entries.filter((row) => `${row.actorName ?? ""} ${row.action} ${row.entity}`.toLowerCase().includes(search.toLowerCase()));
            return filtered.length === 0 ? (
              <p className="text-sm text-ink-muted">{copy.screens.noAudit}</p>
            ) : filtered.map((row) => (
              <article key={row.id} className="rounded-xl border border-mist bg-surface p-4">
                <p className="font-medium">{row.action} · {row.entity}</p>
                <p className="mt-1 text-sm text-ink-muted">{row.actorName ?? "Unknown actor"} · {row.createdAt}</p>
              </article>
            ));
          }}
        </DataState>
      </div>
    </section>
  );
}
