"use client";

import { useEffect, useState } from "react";
import { PageHeader, StickyActionBar } from "../../components/app-shell";
import { EmptyState, ErrorState, Skeleton, StatusBadge } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";

type UserRow = { id: number; phone: string; role: "admin" | "worker" | "alimentation"; active: boolean };
export default function UsersPage() {
  const [rows, setRows] = useState<UserRow[] | null>(null); const [error, setError] = useState("");
  useEffect(() => { apiFetch<UserRow[]>("/users").then(setRows).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad)); }, []);
  const addUser = () => setError(copy.screens.accountManagementUnavailable);
  const toggleActivation = () => setError(copy.screens.activationUnavailable);
  return <section><PageHeader title={copy.screens.users} /><div className="grid gap-3 p-4 md:p-6">{error ? <ErrorState message={error} onRetry={() => setError("")} /> : rows === null ? <Skeleton className="h-24" /> : rows.length === 0 ? <EmptyState icon="settings" message={copy.screens.noUsers} /> : rows.map((row) => <article key={row.id} className="rounded-xl border border-mist bg-surface p-4"><div className="flex items-center justify-between gap-3"><span className="font-medium">{row.phone}</span><StatusBadge status={row.active ? "ok" : "low"} label={row.active ? copy.screens.active : copy.screens.inactive} /></div><div className="mt-3 flex items-center justify-between gap-3"><p className="text-sm text-ink-muted">{row.role}</p><button type="button" className="min-h-12 rounded-xl border border-mist px-4" onClick={toggleActivation}>{row.active ? copy.screens.inactive : copy.screens.active}</button></div></article>)}</div><StickyActionBar><button className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={addUser}>Add user</button></StickyActionBar></section>;
}
