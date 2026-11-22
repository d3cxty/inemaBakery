import { resolvePurchaseUnit, type PurchaseUnitType } from "@inema/domain";
import type { PublicRole } from "../components/app-shell";
import { copy } from "./copy";

export type StockAction = "rename" | "restock" | "adjust" | "wastage" | "price" | "unit";
export type PacketBase = "g" | "ml" | "pc" | "fraction" | "flat";

export function getStockActions(role: PublicRole): StockAction[] {
  return role === "admin" ? ["rename", "restock", "adjust", "wastage", "price", "unit"] : [];
}

export function getRestockPrice(enteredPrice: string, storedPrice: string | null | undefined): string {
  const entered = enteredPrice.trim();
  return entered !== "" ? entered : storedPrice ?? "";
}

export function getMovementLabel(type: string): string {
  return copy.movementTypes[type as keyof typeof copy.movementTypes] ?? type;
}

export function needsPurchaseUnitSize(type: PurchaseUnitType): boolean {
  return type === "sack" || type === "packet" || type === "carton" || type === "tray";
}

export function previewPurchaseUnit(type: PurchaseUnitType, size: string, packetBase: PacketBase) {
  try {
    const resolved = resolvePurchaseUnit(type, { size, packetBase });
    return { baseUnit: resolved.baseUnit, baseQtyPerPurchaseUnit: resolved.baseQtyPerPurchaseUnit.toString() };
  } catch {
    return null;
  }
}
