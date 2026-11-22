"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Decimal from "decimal.js";
import { PageHeader, StickyActionBar } from "../../../components/app-shell";
import { ErrorState, InputRow, UnitPicker } from "../../../components/ui";
import { apiFetch } from "../../../lib/api";
import { formatMoney } from "../../../lib/format";

export default function NewIngredientPage() {
  const router = useRouter();
  const [name, setName] = useState(""); const [purchaseUnitType, setPurchaseUnitType] = useState("kg"); const [size, setSize] = useState(""); const [baseUnit, setBaseUnit] = useState<"gram" | "piece" | "fraction" | "flat">("gram"); const [price, setPrice] = useState(""); const [error, setError] = useState("");
  const baseQty = purchaseUnitType === "kg" ? new Decimal(1000) : purchaseUnitType === "piece" ? new Decimal(1) : new Decimal(size || 0);
  const submit = async () => { try { await apiFetch("/ingredients", { method: "POST", body: JSON.stringify({ name, purchaseUnitType, ...(size ? { size } : {}), packetBase: baseUnit, ...(price ? { purchasePriceRwf: price } : {}) }) }); router.push("/stock"); } catch (reason) { setError(reason instanceof Error ? reason.message : "Ingredient could not be added."); } };
  return <section><PageHeader title="Add ingredient" back="/stock" /><div className="grid gap-4 p-4 md:max-w-2xl md:p-6"><InputRow label="Name"><input className="min-h-12 rounded-xl border border-mist px-3" value={name} onChange={(event) => setName(event.target.value)} /></InputRow><InputRow label="Purchase unit"><select className="min-h-12 rounded-xl border border-mist bg-surface px-3" value={purchaseUnitType} onChange={(event) => setPurchaseUnitType(event.target.value)}><option value="kg">kg</option><option value="piece">piece</option><option value="packet">packet</option><option value="flat">flat</option></select></InputRow>{purchaseUnitType === "packet" ? <><InputRow label="Pack size"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={size} onChange={(event) => setSize(event.target.value)} /></InputRow><UnitPicker value={baseUnit} onChange={(value) => setBaseUnit(value as "gram" | "piece" | "fraction" | "flat")} /></> : null}<InputRow label="Price you pay"><input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /></InputRow><p className="rounded-xl bg-leaf-soft p-4">1 {purchaseUnitType} = {baseQty.toString()} {baseUnit}{price ? ` · ${formatMoney(new Decimal(price).dividedBy(baseQty.isZero() ? 1 : baseQty), 4)} per ${baseUnit}` : ""}</p>{error ? <ErrorState message={error} /> : null}</div><StickyActionBar><button className="min-h-12 w-full rounded-xl bg-leaf text-surface" onClick={() => void submit()}>Add ingredient</button></StickyActionBar></section>;
}
