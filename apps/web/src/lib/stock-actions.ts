import type { PublicRole } from "../components/app-shell";

export type StockAction = "rename" | "restock" | "adjust" | "wastage" | "price";

export function getStockActions(role: PublicRole): StockAction[] {
  return role === "admin" ? ["rename", "restock", "adjust", "wastage", "price"] : [];
}
