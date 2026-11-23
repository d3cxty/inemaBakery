import Decimal from "decimal.js";
import type { PublicRole } from "../components/app-shell";
import { copy } from "./copy";

export type ShopSection = { label: string; href: string };
export type EndOfDayCountRow = { productId: number; unsoldUnits: number; leftoverUnits: number; wastageUnits: number };
export type EndOfDayPayload = {
  date: string;
  countedCashRwf: string;
  countedMomoRwf: string;
  reason?: string;
  rows: EndOfDayCountRow[];
};

export function calculateSalesTotal(products: Array<{ id: number; priceRwf: string | null }>, counts: Record<number, number>): string {
  return products.reduce(
    (sum, product) => product.priceRwf === null ? sum : sum.plus(new Decimal(counts[product.id] ?? 0).times(product.priceRwf)),
    new Decimal(0)
  ).toString();
}

export function isValidCount(value: string): boolean {
  return value === "" || /^\d+(\.\d{1,2})?$/.test(value);
}

export function canRecordSales(role: PublicRole): boolean {
  return role === "admin" || role === "alimentation";
}

export function getShopSections(role: PublicRole): ShopSection[] {
  const requests = { label: copy.navigation.requests, href: "/requests" };
  const deliveries = { label: copy.navigation.deliveries, href: "/transfers" };
  const shopStock = { label: copy.navigation.shopStockHeading, href: "/shop/stock" };
  return role === "worker" ? [requests, deliveries] : [requests, deliveries, shopStock];
}

export function buildEndOfDayPayload(
  date: string,
  countedCashRwf: string,
  countedMomoRwf: string,
  rows: EndOfDayCountRow[],
  reason?: string
): EndOfDayPayload {
  return {
    date,
    countedCashRwf: countedCashRwf === "" ? "0" : countedCashRwf,
    countedMomoRwf: countedMomoRwf === "" ? "0" : countedMomoRwf,
    ...(reason && reason.trim() !== "" ? { reason } : {}),
    rows
  };
}
