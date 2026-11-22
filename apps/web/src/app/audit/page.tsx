"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "../../components/app-shell";
import { EmptyState, ErrorState, SearchField, Skeleton } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";

type AuditRow = { id: number; actorName?: string; action: string; entity: string; createdAt: string };
export default function AuditPage() {
  const [rows, setRows] = useState<AuditRow[] | null>(null); const [error, setError] = useState(""); const [search, setSearch] = useState("");
  useEffect(() => { apiFetch<AuditRow[]>("/audit").then(setRows).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad)); }, []);
  const filtered = (rows ?? []).filter((row) => `${row.actorName ?? ""} ${row.action} ${row.entity}`.toLowerCase().includes(search.toLowerCase()));
  return <section><PageHeader title={copy.screens.audit} /><div className="grid gap-3 p-4 md:p-6"><SearchField value={search} onChange={setSearch} />{error ? <ErrorState message={error} /> : rows === null ? <Skeleton className="h-24" /> : filtered.length === 0 ? <EmptyState icon="reports" message={copy.screens.noAudit} /> : filtered.map((row) => <article key={row.id} className="rounded-xl border border-mist bg-surface p-4"><p className="font-medium">{row.action} · {row.entity}</p><p className="mt-1 text-sm text-ink-muted">{row.actorName ?? "Unknown actor"} · {row.createdAt}</p></article>)}</div></section>;
}
