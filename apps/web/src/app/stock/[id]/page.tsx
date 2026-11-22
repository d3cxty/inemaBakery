"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Decimal from "decimal.js";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { BottomSheet, ErrorState, InputRow, Skeleton, StatusBadge, useDisclosure } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { copy } from "../../../lib/copy";
import { formatMoney, formatQuantity } from "../../../lib/format";

type Ingredient = { id: number; name: string; currentStock: string; baseUnit: "gram" | "piece" | "fraction" | "flat"; unitCostRwf: string | null; lowStockThreshold: string | null };
export default function StockDetailPage() {
  const params = useParams<{ id: string }>();
  const [row, setRow] = useState<Ingredient | null>(null);
  const [role, setRole] = useState<"admin" | "worker" | "alimentation" | null>(null);
  const [error, setError] = useState("");
  const sheet = useDisclosure();
  const [action, setAction] = useState("restock");
  const [qty, setQty] = useState("");

  useEffect(() => {
    void apiFetch<{ user: { role: "admin" | "worker" | "alimentation" } }>("/auth/me")
      .then((auth) => setRole(auth.user.role))
      .catch(() => setRole("alimentation"));
    apiFetch<Ingredient>(`/ingredients/${params.id}`)
      .then(setRow)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Stock detail could not load."));
  }, [params.id]);

  const submit = async () => {
    try {
      const path = action === "restock" ? "/stock/restock" : action === "adjust" ? "/stock/adjust" : "/stock/wastage";
      await apiFetch(path, { method: "POST", body: JSON.stringify(action === "restock"
        ? { ingredientId: Number(params.id), qty, purchaseUnit: "kg", unitPriceRwf: "0", valuationMode: "latest" }
        : action === "adjust"
          ? { ingredientId: Number(params.id), newQtyBase: qty, reason: "Stock take" }
          : { ingredientId: Number(params.id), qtyBase: qty, reason: "Wastage" }) });
      sheet.onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Stock change could not save.");
    }
  };

  return (
    <section>
      <PageHeader title={row?.name ?? `Ingredient ${params.id}`} back="/stock" />
      <div className="grid gap-3 p-4 md:max-w-2xl md:p-6">
        {error ? <ErrorState message={error} /> : row === null ? <Skeleton className="h-28" /> : (
          <>
            <div className="rounded-xl border border-mist bg-surface p-4">
              <div className="flex items-center justify-between">
                <StatusBadge status={new Decimal(row.currentStock).isNegative() ? "low" : "ok"} label={new Decimal(row.currentStock).isNegative() ? "Negative" : "Stock"} />
                <span className="font-heading text-2xl">{formatQuantity(row.currentStock, row.baseUnit)}</span>
              </div>
              {role === "admin" ? <p className="mt-3 text-sm text-ink-muted">Unit cost {row.unitCostRwf === null ? copy.priceMissing : formatMoney(row.unitCostRwf, 4)}</p> : null}
            </div>
            {role === "admin" ? (
              <div className="flex flex-wrap gap-2">
                <button className="min-h-12 flex-1 rounded-xl border border-mist px-4" onClick={() => { setAction("restock"); sheet.onOpen(); }}>Restock</button>
                <button className="min-h-12 flex-1 rounded-xl border border-mist px-4" onClick={() => { setAction("adjust"); sheet.onOpen(); }}>Adjust</button>
                <button className="min-h-12 flex-1 rounded-xl border border-berry px-4 text-berry" onClick={() => { setAction("wastage"); sheet.onOpen(); }}>Wastage</button>
              </div>
            ) : null}
          </>
        )}
      </div>
      <BottomSheet open={sheet.open} title={action === "restock" ? "Restock" : action === "adjust" ? "Adjust stock" : "Log wastage"} onClose={sheet.onClose}>
        <InputRow label="Quantity" helper={`Base unit: ${row?.baseUnit ?? "gram"}`}>
          <input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={qty} onChange={(event) => setQty(event.target.value)} />
        </InputRow>
        <StickyActionBar><button className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={() => void submit()}>Save change</button></StickyActionBar>
      </BottomSheet>
    </section>
  );
}
