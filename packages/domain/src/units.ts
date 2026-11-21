import { Decimal } from "decimal.js";

export type BaseUnit = "g" | "ml" | "pc";
export type PurchaseUnitType = "kg" | "g" | "sack" | "packet" | "litre" | "ml" | "piece" | "tray";
export type InputUnit = "g" | "kg" | "ml" | "l" | "pc";

export function resolvePurchaseUnit(type: PurchaseUnitType, opts?: { size?: Decimal.Value; packetBase?: BaseUnit }) {
  if (type === "kg") return { baseUnit: "g" as const, baseQtyPerPurchaseUnit: new Decimal(1000) };
  if (type === "g") return { baseUnit: "g" as const, baseQtyPerPurchaseUnit: new Decimal(1) };
  if (type === "litre") return { baseUnit: "ml" as const, baseQtyPerPurchaseUnit: new Decimal(1000) };
  if (type === "ml") return { baseUnit: "ml" as const, baseQtyPerPurchaseUnit: new Decimal(1) };
  if (type === "piece") return { baseUnit: "pc" as const, baseQtyPerPurchaseUnit: new Decimal(1) };
  if (!opts?.size || new Decimal(opts.size).lte(0)) throw new Error("size must be greater than zero");
  if (type === "packet" && !opts.packetBase) throw new Error("packetBase is required");
  if (type === "sack") return { baseUnit: "g" as const, baseQtyPerPurchaseUnit: new Decimal(opts.size).times(1000) };
  if (type === "tray") return { baseUnit: "pc" as const, baseQtyPerPurchaseUnit: new Decimal(opts.size) };
  return { baseUnit: opts.packetBase as BaseUnit, baseQtyPerPurchaseUnit: new Decimal(opts.size) };
}

export function unitCost(price: Decimal.Value | null, baseQtyPerPurchaseUnit: Decimal.Value) {
  const qty = new Decimal(baseQtyPerPurchaseUnit);
  if (qty.lte(0)) throw new Error("base quantity must be greater than zero");
  return price === null ? null : new Decimal(price).dividedBy(qty);
}

export function toBase(qty: Decimal.Value, from: InputUnit, ingredientBase: BaseUnit) {
  const family = from === "g" || from === "kg" ? "g" : from === "ml" || from === "l" ? "ml" : "pc";
  if (family !== ingredientBase) throw new Error("unit family mismatch");
  return new Decimal(qty).times(from === "kg" || from === "l" ? 1000 : 1);
}

export function fromBaseForDisplay(qtyBase: Decimal.Value, base: BaseUnit) {
  const qty = new Decimal(qtyBase);
  if (base === "g" && qty.gte(1000)) return { value: qty.dividedBy(1000), unit: "kg" };
  if (base === "ml" && qty.gte(1000)) return { value: qty.dividedBy(1000), unit: "l" };
  return { value: qty, unit: base };
}
