"use client";

import { useEffect, useState } from "react";
import { PageHeader, StickyActionBar } from "../../components/app-shell";
import { BottomSheet, EmptyState, ErrorState, InputRow, SegmentedControl, Skeleton, StatusBadge, useDisclosure } from "../../components/ui";
import { apiFetch } from "../../lib/api";
import { copy } from "../../lib/copy";

type RequestRow = { id: number; productId: number; tierId: number; quantity: number; status: string; notes?: string | null };

export default function RequestsPage() {
  const [rows, setRows] = useState<RequestRow[] | null>(null);
  const [error, setError] = useState("");
  const [role, setRole] = useState<"admin" | "worker" | "alimentation">("worker");
  const createSheet = useDisclosure();
  const [productId, setProductId] = useState("1");
  const [tierId, setTierId] = useState("1");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const load = () => apiFetch<{ user: { role: "admin" | "worker" | "alimentation" } }>("/auth/me").then((auth) => { setRole(auth.user.role); return apiFetch<RequestRow[]>("/production-requests"); }).then(setRows).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad));
  useEffect(() => { void load(); }, []);
  const createRequest = async () => { try { await apiFetch("/production-requests", { method: "POST", body: JSON.stringify({ productId: Number(productId), tierId: Number(tierId), quantity: Number(quantity), notes: notes || null }) }); createSheet.onClose(); setRows(null); void load(); } catch (reason) { setError(reason instanceof Error ? reason.message : copy.screens.retryLoad); } };
  const updateStatus = async (id: number, status: string) => { try { await apiFetch(`/production-requests/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }); setRows(null); void load(); } catch (reason) { setError(reason instanceof Error ? reason.message : copy.screens.retryLoad); } };
  return <section><PageHeader title={copy.screens.requests} actions={role !== "worker" ? <button className="min-h-12 rounded-xl bg-leaf px-4 text-surface" onClick={createSheet.onOpen}>Create request</button> : undefined} /><div className="grid gap-3 p-4 md:p-6">{error ? <ErrorState message={error} onRetry={() => { setError(""); void load(); }} /> : rows === null ? <Skeleton className="h-24" /> : rows.length === 0 ? <EmptyState icon="product" message={copy.screens.noRequests} action={role !== "worker" ? <button className="min-h-12 rounded-xl bg-leaf px-4 text-surface" onClick={createSheet.onOpen}>Create request</button> : undefined} /> : rows.map((row) => <article key={row.id} className="grid min-h-20 gap-3 rounded-xl border border-mist bg-surface p-4"><div className="flex items-center justify-between gap-3"><span className="font-medium">Request {row.id}</span><StatusBadge status={row.status === "pending" ? "pending" : "ok"} label={row.status} /></div><p className="text-sm text-ink-muted">Tier {row.tierId} · {row.quantity} units</p>{row.notes ? <p className="text-sm">{row.notes}</p> : null}{role === "worker" || role === "admin" ? <div className="flex flex-wrap gap-2"><button className="min-h-12 rounded-xl border border-mist px-4" onClick={() => void updateStatus(row.id, "in_progress")}>Start</button><button className="min-h-12 rounded-xl bg-leaf px-4 text-surface" onClick={() => void updateStatus(row.id, "fulfilled")}>Mark fulfilled</button></div> : null}</article>)}</div><BottomSheet open={createSheet.open} title="Create request" onClose={createSheet.onClose}><div className="grid gap-4"><InputRow label="Product"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={productId} onChange={(event) => setProductId(event.target.value)} /></InputRow><InputRow label="Tier"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={tierId} onChange={(event) => setTierId(event.target.value)} /></InputRow><InputRow label="Quantity"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></InputRow><InputRow label="Notes"><textarea className="min-h-24 rounded-xl border border-mist p-3" value={notes} onChange={(event) => setNotes(event.target.value)} /></InputRow><StickyActionBar><button className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={() => void createRequest()}>Create request</button></StickyActionBar></div></BottomSheet></section>;
}
