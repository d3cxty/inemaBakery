"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "../../../components/app-shell";
import { apiFetch } from "../../../lib/api";

export default function NewIngredientPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [purchaseUnitType, setPurchaseUnitType] = useState("kg");
  const [size, setSize] = useState("");
  const [packetBase, setPacketBase] = useState("g");
  const [price, setPrice] = useState("");
  const [error, setError] = useState("");
  const baseQty = purchaseUnitType === "kg" || purchaseUnitType === "litre" ? 1000 : purchaseUnitType === "g" || purchaseUnitType === "ml" || purchaseUnitType === "piece" ? 1 : Number(size || 0) * (purchaseUnitType === "sack" ? 1000 : 1);
  const baseUnit = purchaseUnitType === "litre" || purchaseUnitType === "ml" ? "ml" : purchaseUnitType === "piece" || purchaseUnitType === "tray" || (purchaseUnitType === "packet" && packetBase === "pc") ? "pc" : "g";
  const submit = async () => {
    try {
      await apiFetch("/ingredients", { method: "POST", body: JSON.stringify({ name, purchaseUnitType, ...(size ? { size } : {}), ...(purchaseUnitType === "packet" ? { packetBase } : {}), ...(price ? { purchasePriceRwf: price } : {}) }) });
      router.push("/stock");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Ingredient could not be added."); }
  };
  return <section><PageHeader title="Add ingredient" back="/stock" /><div className="grid gap-4 p-4 md:max-w-2xl md:p-6">
    <label className="grid gap-2">Name<input className="min-h-12 rounded-xl border border-mist px-3" value={name} onChange={(event) => setName(event.target.value)} /></label>
    <label className="grid gap-2">How do you buy it?<select className="min-h-12 rounded-xl border border-mist bg-surface px-3" value={purchaseUnitType} onChange={(event) => setPurchaseUnitType(event.target.value)}>{["kg", "g", "sack", "packet", "litre", "ml", "piece", "tray"].map((unit) => <option key={unit}>{unit}</option>)}</select></label>
    {["sack", "packet", "tray"].includes(purchaseUnitType) ? <label className="grid gap-2">{purchaseUnitType === "sack" ? "Sack weight (kg)" : purchaseUnitType === "tray" ? "Pieces per tray" : "Pack size"}<input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={size} onChange={(event) => setSize(event.target.value)} />{purchaseUnitType === "packet" ? <select className="min-h-12 rounded-xl border border-mist bg-surface px-3" value={packetBase} onChange={(event) => setPacketBase(event.target.value)}><option>g</option><option>ml</option><option>pc</option></select> : null}</label> : null}
    <label className="grid gap-2">Price you pay<input className="min-h-12 rounded-xl border border-mist px-3" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
    <p className="rounded-xl bg-leaf-soft p-4">1 {purchaseUnitType} = {baseQty.toLocaleString()} {baseUnit}{price && baseQty ? ` | RWF ${(Number(price) / baseQty).toFixed(2)} per ${baseUnit}` : ""}</p>
    {error ? <p className="text-berry" role="alert">{error}</p> : null}
    <button className="min-h-12 rounded-xl bg-leaf text-surface" onClick={submit}>Add ingredient</button>
  </div></section>;
}
