import { Decimal } from "decimal.js";

export type BaseUnit = "gram" | "piece" | "fraction" | "flat";
export type PurchaseUnitType = "kg" | "g" | "sack" | "packet" | "carton" | "litre" | "ml" | "piece" | "tray";
export type InputUnit = BaseUnit | "kg" | "g" | "ml" | "l" | "pc";

export function resolvePurchaseUnit(
  type: PurchaseUnitType,
  opts?: { size?: Decimal.Value; packetBase?: BaseUnit | "g" | "pc" | "ml"; packetShare?: Decimal.Value }
) {
  if (type === "kg") return { baseUnit: "gram" as const, baseQtyPerPurchaseUnit: new Decimal(1000) };
  if (type === "g") return { baseUnit: "gram" as const, baseQtyPerPurchaseUnit: new Decimal(1) };
  if (type === "piece") return { baseUnit: "piece" as const, baseQtyPerPurchaseUnit: new Decimal(1) };
  if (type === "litre") return { baseUnit: "gram" as const, baseQtyPerPurchaseUnit: new Decimal(1000) };
  if (type === "ml") return { baseUnit: "gram" as const, baseQtyPerPurchaseUnit: new Decimal(1) };

  if (type === "packet") {
    if (!opts?.packetBase) throw new Error("packetBase is required");
    const packetBase: BaseUnit = opts.packetBase === "g" ? "gram"
      : opts.packetBase === "pc" ? "piece"
      : opts.packetBase === "ml" ? "gram"
      : opts.packetBase;
    if (opts.packetShare !== undefined) {
      const share = new Decimal(opts.packetShare);
      if (share.lte(0)) throw new Error("packetShare must be greater than zero");
      return { baseUnit: packetBase, baseQtyPerPurchaseUnit: share };
    }
    if (!opts.size || new Decimal(opts.size).lte(0)) throw new Error("size must be greater than zero");
    return { baseUnit: packetBase, baseQtyPerPurchaseUnit: new Decimal(opts.size) };
  }

  if (!opts?.size || new Decimal(opts.size).lte(0)) throw new Error("size must be greater than zero");
  if (type === "sack") return { baseUnit: "gram" as const, baseQtyPerPurchaseUnit: new Decimal(opts.size).times(1000) };
  if (type === "carton" || type === "tray") return { baseUnit: "piece" as const, baseQtyPerPurchaseUnit: new Decimal(opts.size) };
  throw new Error("unsupported purchase unit");
}

export function preservesBaseUnit(current: BaseUnit, next: BaseUnit): boolean {
  return current === next;
}

export function unitCost(price: Decimal.Value | null, baseQtyPerPurchaseUnit: Decimal.Value) {
  const qty = new Decimal(baseQtyPerPurchaseUnit);
  if (qty.lte(0)) throw new Error("base quantity must be greater than zero");
  return price === null ? null : new Decimal(price).dividedBy(qty);
}

export function toBase(qty: Decimal.Value, from: InputUnit, ingredientBase: BaseUnit) {
  const family = from === "g" || from === "kg" ? "gram"
    : from === "pc" || from === "piece" ? "piece"
    : from === "fraction" ? "fraction"
    : from === "flat" ? "flat"
    : null;

  if (family === null || family !== ingredientBase) throw new Error("unit family mismatch");
  return new Decimal(qty).times(from === "kg" ? 1000 : 1);
}

export function fromBaseForDisplay(qtyBase: Decimal.Value, base: BaseUnit) {
  const qty = new Decimal(qtyBase);
  if (base === "gram" && qty.gte(1000)) return { value: qty.dividedBy(1000), unit: "kg" };
  if (base === "piece") return { value: qty, unit: "pc" };
  return { value: qty, unit: base };
}
