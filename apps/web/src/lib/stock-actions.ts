import type { PublicRole } from "../components/app-shell";
import { copy } from "./copy";

export type StockAction = "rename" | "restock" | "adjust" | "wastage" | "price";

export function getStockActions(role: PublicRole): StockAction[] {
  return role === "admin" ? ["rename", "restock", "adjust", "wastage", "price"] : [];
}

export function getRestockPrice(enteredPrice: string, storedPrice: string | null | undefined): string {
  const entered = enteredPrice.trim();
  return entered !== "" ? entered : storedPrice ?? "";
}

export function getMovementLabel(type: string): string {
  return copy.movementTypes[type as keyof typeof copy.movementTypes] ?? type;
}
