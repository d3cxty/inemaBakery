"use client";

import type { BaseUnit, PurchaseUnitType } from "@inema/domain";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Decimal from "decimal.js";
import { PageHeader, StickyActionBar, type PublicRole } from "../../../components/app-shell";
import { Icon, type IconName } from "../../../components/icons";
import { BottomSheet, EmptyState, ErrorState, InputRow, Skeleton, StatusBadge, Toast, useDisclosure } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { copy } from "../../../lib/copy";
import { formatKigaliDate, formatMoney, formatQuantity, formatUnitCost } from "../../../lib/format";
import { getMovementLabel, getRestockPrice, getStockActions, needsPurchaseUnitSize, previewPurchaseUnit, type PacketBase, type StockAction } from "../../../lib/stock-actions";

type Ingredient = {
  id: number; name: string; currentStock: string; baseUnit: BaseUnit;
  purchaseUnitType: PurchaseUnitType; baseQtyPerPurchaseUnit: string;
  purchasePriceRwf?: string | null; unitCostRwf?: string | null; lowStockThreshold?: string | null;
};
type Movement = {
  id: number; movementType: string; qtyDelta: string;
  unitCostAtMoveRwf?: string | null; totalCostRwf?: string | null;
  note?: string | null; createdAt: string;
};

const actionTitles: Record<StockAction, string> = {
  rename: copy.form.rename,
  restock: copy.actions.restock,
  adjust: copy.actions.adjust,
  wastage: copy.actions.wastage,
  price: copy.form.price,
  unit: copy.form.purchaseUnit
};
const actionIcons: Record<StockAction, IconName> = {
  rename: "edit",
  restock: "restock",
  adjust: "adjust",
  wastage: "delete",
  price: "prices",
  unit: "kg"
};
const purchaseUnitTypes: PurchaseUnitType[] = ["kg", "g", "sack", "packet", "litre", "ml", "piece", "tray"];

export default function StockDetailPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [row, setRow] = useState<Ingredient | null>(null);
  const [role, setRole] = useState<PublicRole | null>(null);
  const [movements, setMovements] = useState<Movement[] | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState("");
  const sheet = useDisclosure();
  const [action, setAction] = useState<StockAction | null>(null);
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [reason, setReason] = useState("");
  const [unitType, setUnitType] = useState<PurchaseUnitType>("kg");
  const [unitSize, setUnitSize] = useState("");
  const [packetBase, setPacketBase] = useState<PacketBase>("g");

  const load = useCallback(async () => {
    const [auth, ingredient, history] = await Promise.all([
      apiFetch<{ user: { role: PublicRole } }>("/auth/me"),
      apiFetch<Ingredient>(`/ingredients/${id}`),
      apiFetch<Movement[]>(`/stock/movements?ingredientId=${id}`)
    ]);
    setRole(auth.user.role);
    setRow(ingredient);
    setMovements(history);
    setError("");
  }, [id]);

  useEffect(() => { void load().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad)); }, [load]);

  const openSheet = (next: StockAction) => {
    setAction(next);
    setName(row?.name ?? "");
    setQty("");
    setUnitPrice(row?.purchasePriceRwf ?? "");
    setReason(copy.form.stockTakeReason);
    setUnitType(row?.purchaseUnitType ?? "kg");
    setUnitSize("");
    setPacketBase("g");
    setToast("");
    sheet.onOpen();
  };

  const submit = async () => {
    if (action === null || row === null) return;
    setSaving(true);
    try {
      if (action === "rename") {
        const trimmed = name.trim();
        if (trimmed.length === 0 || trimmed.length > 100) throw new Error(copy.form.nameTooLong);
        const updated = await apiFetch<Ingredient>(`/ingredients/${id}`, { method: "PATCH", body: JSON.stringify({ name: trimmed }) });
        setRow(updated);
        setToast(copy.form.ingredientSaved);
      } else if (action === "price") {
        if (!/^\d+(\.\d+)?$/.test(unitPrice)) throw new Error(copy.form.priceInvalid);
        const updated = await apiFetch<Ingredient>(`/ingredients/${id}/price`, { method: "PATCH", body: JSON.stringify({ purchasePriceRwf: unitPrice }) });
        setRow(updated);
        setToast(copy.form.priceSaved);
      } else if (action === "unit") {
        if (!previewPurchaseUnit(unitType, unitSize, packetBase)) throw new Error(copy.form.unitInvalid);
        const updated = await apiFetch<Ingredient>(`/ingredients/${id}`, {
          method: "PATCH",
          body: JSON.stringify({
            purchaseUnitType: unitType,
            ...(needsPurchaseUnitSize(unitType) ? { size: unitSize } : {}),
            ...(unitType === "packet" ? { packetBase } : {})
          })
        });
        setRow(updated);
        setToast(copy.form.unitSaved);
      } else {
        if (!new Decimal(qty).gt(0)) throw new Error(copy.form.quantityInvalid);
        const path = action === "restock" ? "/stock/restock" : action === "adjust" ? "/stock/adjust" : "/stock/wastage";
        const price = getRestockPrice(unitPrice, row.purchasePriceRwf);
        if (action === "restock" && (!price || !/^\d+(\.\d+)?$/.test(price))) throw new Error(copy.form.priceRequired);
        await apiFetch(path, {
          method: "POST",
          body: JSON.stringify(action === "restock"
            ? { ingredientId: id, qty, purchaseUnit: row.purchaseUnitType, unitPriceRwf: price, valuationMode: "weighted_average" }
            : action === "adjust"
              ? { ingredientId: id, newQtyBase: qty, reason: reason || copy.form.stockTakeReason }
              : { ingredientId: id, qtyBase: qty, reason: reason || copy.form.stockTakeReason })
        });
        await load();
        setToast(copy.form.stockSaved);
      }
      sheet.onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : copy.form.stockChangeFailed);
    } finally {
      setSaving(false);
    }
  };

  const isAdmin = role === "admin";
  const unitPreview = action === "unit" ? previewPurchaseUnit(unitType, unitSize, packetBase) : null;
  return (
    <section>
      <PageHeader title={row?.name ?? copy.form.ingredientFallback} back="/stock" />
      <div className="grid gap-4 p-4 md:max-w-2xl md:p-6">
        {error ? <ErrorState message={error} onRetry={() => { setError(""); void load().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : copy.screens.retryLoad)); }} /> : null}
        {row === null ? <Skeleton className="h-32" /> : (
          <div className="rounded-xl border border-mist bg-surface p-4">
            <div className="flex items-center justify-between gap-3">
              <StatusBadge status={new Decimal(row.currentStock).isNegative() ? "low" : "ok"} label={new Decimal(row.currentStock).isNegative() ? copy.form.negativeStock : copy.form.stockLabel} />
              <span className="font-heading text-2xl">{formatQuantity(row.currentStock, row.baseUnit)}</span>
            </div>
            {isAdmin ? <p className="mt-3 text-sm text-ink-muted">{copy.form.unitCostLabel} {formatUnitCost(row.unitCostRwf ?? null)}</p> : null}
            <p className="mt-1 text-sm text-ink-muted">1 {row.purchaseUnitType} = {formatQuantity(row.baseQtyPerPurchaseUnit, row.baseUnit)}</p>
          </div>
        )}
        {isAdmin && row !== null ? (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
            {getStockActions(role ?? "alimentation").map((item) => (
              <button key={item} type="button" className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-xl border border-mist px-2 text-xs text-ink" onClick={() => openSheet(item)}>
                <Icon name={actionIcons[item]} size={20} />
                <span>{actionTitles[item]}</span>
              </button>
            ))}
          </div>
        ) : null}
        <section className="grid gap-2">
          <h2 className="font-heading text-lg font-semibold">{copy.form.movementHistory}</h2>
          {movements === null ? <Skeleton className="h-20" /> : movements.length === 0 ? <EmptyState icon="stock" message={copy.form.noMovements} /> : (
            <div className="grid gap-2">
              {movements.map((movement) => (
                <div key={movement.id} className="rounded-xl border border-mist bg-surface p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{getMovementLabel(movement.movementType)}</span>
                    <span className="text-ink-muted">{formatKigaliDate(movement.createdAt)}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 font-tabular">
                    <span>{formatQuantity(movement.qtyDelta, row?.baseUnit ?? "gram")}</span>
                    {isAdmin ? <span className="text-ink-muted">{formatUnitCost(movement.unitCostAtMoveRwf ?? null)} · {movement.totalCostRwf === null || movement.totalCostRwf === undefined ? copy.priceMissing : formatMoney(movement.totalCostRwf)}</span> : null}
                  </div>
                  {movement.note ? <p className="mt-1 text-ink-muted">{movement.note}</p> : null}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      <BottomSheet open={sheet.open} title={action === null ? "" : actionTitles[action]} onClose={sheet.onClose}>
        <div className="grid gap-3">
          {action === "rename" ? <InputRow label={copy.form.nameLabel}><input className="min-h-12 rounded-xl border border-mist px-3" maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></InputRow> : null}
          {action === "price" ? <InputRow label={copy.form.purchasePriceLabel} helper={row?.purchasePriceRwf === null || row?.purchasePriceRwf === undefined ? copy.priceMissing : undefined}><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} /></InputRow> : null}
          {action === "unit" ? <>
            <InputRow label={copy.form.purchaseUnit}>
              <select className="min-h-12 rounded-xl border border-mist bg-surface px-3" aria-label={copy.form.purchaseUnit} value={unitType} onChange={(event) => setUnitType(event.target.value as PurchaseUnitType)}>
                {purchaseUnitTypes.map((type) => <option key={type} value={type}>{copy.form.purchaseUnits[type]}</option>)}
              </select>
            </InputRow>
            {needsPurchaseUnitSize(unitType) ? (
              <InputRow label={copy.form.quantityLabel} helper={unitPreview ? `1 ${copy.form.purchaseUnits[unitType]} = ${formatQuantity(unitPreview.baseQtyPerPurchaseUnit, unitPreview.baseUnit)}` : copy.form.enterValidConversion}>
                <input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={unitSize} onChange={(event) => setUnitSize(event.target.value)} />
              </InputRow>
            ) : null}
            {unitType === "packet" ? (
              <InputRow label={copy.form.packetContents}>
                <select className="min-h-12 rounded-xl border border-mist bg-surface px-3" aria-label={copy.form.packetContents} value={packetBase} onChange={(event) => setPacketBase(event.target.value as PacketBase)}>
                  <option value="g">{copy.form.packetBases.g}</option>
                  <option value="ml">{copy.form.packetBases.ml}</option>
                  <option value="pc">{copy.form.packetBases.pc}</option>
                </select>
              </InputRow>
            ) : null}
            <p className="rounded-xl bg-flour p-3 text-sm">
              {unitPreview ? `1 ${copy.form.purchaseUnits[unitType]} = ${formatQuantity(unitPreview.baseQtyPerPurchaseUnit, unitPreview.baseUnit)}` : copy.form.enterValidConversion}
            </p>
            <p className="text-sm text-ink-muted">{copy.form.pastCostsUnchanged}</p>
          </> : null}
          {action === "restock" ? <>
            <InputRow label={copy.form.quantityLabel} helper={`1 ${row?.purchaseUnitType ?? ""} = ${formatQuantity(row?.baseQtyPerPurchaseUnit ?? "0", row?.baseUnit ?? "gram")}`}>
              <input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={qty} onChange={(event) => setQty(event.target.value)} />
            </InputRow>
            <InputRow label={copy.form.purchasePriceLabel} helper={row?.purchasePriceRwf === null || row?.purchasePriceRwf === undefined ? copy.priceMissing : undefined}>
              <input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={unitPrice} onChange={(event) => setUnitPrice(event.target.value)} />
            </InputRow>
          </> : null}
          {action === "adjust" || action === "wastage" ? <>
            <InputRow label={copy.form.quantityLabel} helper={`${copy.form.unitCostLabel}: ${formatUnitCost(row?.unitCostRwf ?? null)}`}>
              <input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={qty} onChange={(event) => setQty(event.target.value)} />
            </InputRow>
            <InputRow label={copy.form.reasonLabel}><input className="min-h-12 rounded-xl border border-mist px-3" value={reason} onChange={(event) => setReason(event.target.value)} /></InputRow>
          </> : null}
        </div>
        <StickyActionBar>
          <button type="button" className="min-h-12 w-full rounded-xl bg-leaf text-surface disabled:opacity-60" disabled={saving} onClick={() => void submit()}>{copy.actions.save}</button>
        </StickyActionBar>
      </BottomSheet>
      {toast ? <Toast message={toast} onDismiss={() => setToast("")} /> : null}
    </section>
  );
}
