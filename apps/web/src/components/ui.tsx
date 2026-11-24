"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { formatMoney, formatQuantity } from "../lib/format";
import type { NameOption } from "../lib/options";
import type { ApiResource } from "../lib/api-resource";
import { dataStateStatus, hasRefreshError } from "../lib/data-state";
import { copy } from "../lib/copy";

export function BottomSheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-ink/30 md:items-center md:p-4" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <section className="max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-t-2xl bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] outline-none md:max-w-xl md:rounded-2xl md:pb-4" onClick={(event) => event.stopPropagation()}>
        <div className="sticky top-0 z-10 -mx-4 mb-4 flex items-center justify-between bg-surface px-4 py-2">
          <h2 className="font-heading text-xl">{title}</h2>
          <button type="button" className="min-h-12 min-w-12 rounded-xl" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>
        <div className="grid gap-4 pb-24 md:pb-4">{children}</div>
      </section>
    </div>
  );
}

export function Money({ value }: { value: string | number }) { return <span className="font-tabular">{formatMoney(value)}</span>; }
export function Qty({ value, unit }: { value: string | number; unit: "gram" | "piece" | "fraction" | "flat" }) { return <span className="font-tabular">{formatQuantity(value, unit)}</span>; }
export function QtyStepper({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return <div className="flex items-center gap-2"><button className="min-h-12 min-w-12 rounded-xl border border-mist" aria-label="Decrease quantity" onClick={() => onChange(Math.max(0, value - 1))}><Icon name="minus" /></button><span className="min-w-8 text-center font-tabular">{value}</span><button className="min-h-12 min-w-12 rounded-xl border border-mist" aria-label="Increase quantity" onClick={() => onChange(value + 1)}><Icon name="add" /></button></div>;
}
export function UnitPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) { return <select className="min-h-12 rounded-xl border border-mist bg-surface px-3" value={value} onChange={(event) => onChange(event.target.value)}><option value="gram">gram</option><option value="piece">piece</option><option value="fraction">fraction</option><option value="flat">flat</option></select>; }
export function NameSelect({ value, onChange, options, ariaLabel, placeholder }: { value: string; onChange: (value: string) => void; options: NameOption[]; ariaLabel: string; placeholder?: string }) {
  return <select className="min-h-12 rounded-xl border border-mist bg-surface px-3" aria-label={ariaLabel} value={value} onChange={(event) => onChange(event.target.value)}>
    {placeholder ? <option value="">{placeholder}</option> : null}
    {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
  </select>;
}
export function StatusBadge({ status, label }: { status: "ok" | "low" | "missing" | "incomplete" | "pending"; label: string }) {
  const warning = status === "low" || status === "missing" || status === "incomplete";
  const icon = status === "ok" ? "ok" : status === "pending" ? "date" : status === "missing" || status === "incomplete" ? "prices" : "low";
  return <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm ${status === "ok" ? "bg-leaf-soft text-leaf" : warning ? "bg-berry-soft text-berry" : "bg-mist text-ink"}`}><Icon name={icon} size={16} />{label}</span>;
}
export function StatTile({ label, value, accent = false }: { label: string; value: React.ReactNode; accent?: boolean }) { return <div className={`rounded-xl border border-mist p-4 ${accent ? "bg-leaf text-wheat" : "bg-surface"}`}><p className="text-sm text-ink-muted">{label}</p><p className="mt-1 font-heading text-2xl font-semibold font-tabular">{value}</p></div>; }
export function EmptyState({ icon = "ingredient", message, action }: { icon?: import("./icons").IconName; message: string; action?: React.ReactNode }) { return <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-mist p-8 text-center"><Icon name={icon} size={40} className="text-ink-muted" /><p>{message}</p>{action}</div>; }
export function ErrorState({ message, onRetry, actionLabel = copy.screens.retry }: { message: string; onRetry?: () => void; actionLabel?: string }) { return <div className="rounded-xl border border-berry bg-berry-soft p-4 text-berry"><p>{message}</p>{onRetry ? <button className="mt-3 min-h-12 rounded-xl border border-berry px-4" onClick={onRetry}>{actionLabel}</button> : null}</div>; }
export function Skeleton({ className = "" }: { className?: string }) { return <div className={`animate-pulse rounded-xl bg-mist ${className}`} aria-hidden="true" />; }

export function DataState<T>({ state, emptyText, emptyAction, skeleton, children }: { state: ApiResource<T> & { reload: () => void }; emptyText: string; emptyAction?: React.ReactNode; skeleton?: React.ReactNode; children: (data: T) => React.ReactNode }) {
  const status = dataStateStatus(state);
  if (status === "skeleton") return <>{skeleton ?? <Skeleton className="h-28" />}</>;
  if (status === "error") return <ErrorState message={state.error || copy.screens.retryLoad} onRetry={state.reload} />;
  if (status === "empty") return (
    <div className="grid gap-3">
      {hasRefreshError(state) ? <ErrorState message={state.error} onRetry={state.reload} /> : null}
      <EmptyState message={emptyText} action={emptyAction} />
    </div>
  );
  return (
    <div className="grid gap-3">
      {state.refreshing ? <p className="text-sm text-ink-muted" role="status">{copy.screens.updating}</p> : null}
      {state.error ? <ErrorState message={state.error} onRetry={state.reload} /> : null}
      {state.data !== null ? children(state.data) : null}
    </div>
  );
}
export function Toast({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  const [visible, setVisible] = useState(true);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  useEffect(() => {
    setVisible(true);
    const timer = setTimeout(() => {
      setVisible(false);
      dismissRef.current?.();
    }, 4000);
    return () => clearTimeout(timer);
  }, [message]);
  if (!visible) return null;
  return <div role="status" className="fixed bottom-20 left-4 right-4 z-40 rounded-xl bg-ink p-4 text-surface md:bottom-4 md:left-auto">{message}</div>;
}
export function SegmentedControl({ options, value, onChange }: { options: string[]; value: string; onChange: (value: string) => void }) { return <div className="flex gap-1 rounded-xl bg-leaf-soft p-1">{options.map((option) => <button key={option} className={`min-h-12 flex-1 rounded-lg px-3 ${option === value ? "bg-surface text-leaf" : "text-ink-muted"}`} onClick={() => onChange(option)}>{option}</button>)}</div>; }
export function DateNav({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const shift = (days: number) => { const date = new Date(`${value}T12:00:00`); date.setDate(date.getDate() + days); onChange(date.toISOString().slice(0, 10)); };
  const today = () => onChange(new Date().toISOString().slice(0, 10));
  return <div className="flex items-center justify-between"><button className="min-h-12 min-w-12" aria-label="Previous date" onClick={() => shift(-1)}><Icon name="prev" /></button><button className="min-h-12 rounded-xl px-3 text-sm" onClick={today}>{value}</button><button className="min-h-12 min-w-12" aria-label="Next date" onClick={() => shift(1)}><Icon name="next" /></button></div>;
}
export function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) { return <label className="flex min-h-12 items-center gap-2 rounded-xl border border-mist bg-surface px-3"><Icon name="search" /><input className="min-w-0 flex-1 bg-transparent outline-none" placeholder="Search" value={value} onChange={(event) => onChange(event.target.value)} /></label>; }
export function FilterChips({ options, value, onChange }: { options: string[]; value: string; onChange: (value: string) => void }) { return <div className="flex flex-wrap gap-2">{options.map((option) => <button key={option} aria-pressed={option === value} className={`min-h-12 whitespace-nowrap rounded-full border px-4 ${option === value ? "border-leaf bg-leaf-soft text-leaf" : "border-mist"}`} onClick={() => onChange(option)}>{option}</button>)}</div>; }

export function StockLevelCard({ name, quantity, unit, unitCost, status, levelPct, onClick }: { name: string; quantity: string; unit: "gram" | "piece" | "fraction" | "flat"; unitCost: string | null; status: "OK" | "Low" | "Negative" | "Price missing"; levelPct: number; onClick?: () => void }) {
  const warning = status !== "OK";
  const content = <><div className="flex items-start justify-between gap-3"><span className="flex items-center gap-2 font-medium"><Icon name="ingredient" className="text-leaf" />{name}</span><StatusBadge status={warning ? (status === "Low" || status === "Negative" ? "low" : "missing") : "ok"} label={status} /></div><div className="mt-3 flex items-end justify-between gap-3"><div><p className="text-sm text-ink-muted">{unitCost ?? "price missing"}</p><div className="mt-2 h-2 overflow-hidden rounded-full bg-mist"><div className={`h-full rounded-full ${warning ? "bg-berry" : "bg-leaf"}`} style={{ width: `${Math.max(0, Math.min(100, levelPct))}%` }} /></div></div><Qty value={quantity} unit={unit} /></div></>;
  return onClick ? <button type="button" className="grid min-h-28 w-full text-left rounded-xl border border-mist bg-surface p-4" onClick={onClick}>{content}</button> : <div className="grid min-h-28 rounded-xl border border-mist bg-surface p-4">{content}</div>;
}

export function InputRow({ label, helper, children }: { label: string; helper?: string; children: React.ReactNode }) {
  return <label className="grid gap-2"><span className="text-sm font-medium">{label}</span>{children}{helper ? <span className="text-sm text-ink-muted">{helper}</span> : null}</label>;
}

export function useDisclosure(initial = false) {
  const [open, setOpen] = useState(initial);
  return { open, onOpen: () => setOpen(true), onClose: () => setOpen(false) };
}
