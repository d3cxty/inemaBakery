import type { PublicRole } from "../components/app-shell";
import { copy } from "./copy";

export type HomeAction = { label: string; href: string };

export function getHomeActions(role: PublicRole): HomeAction[] {
  if (role === "alimentation") {
    return [
      { label: copy.home.recordSales, href: "/shop" },
      { label: copy.home.sendRequest, href: "/requests" },
      { label: copy.home.shopStock, href: "/shop/stock" }
    ];
  }
  if (role === "worker") {
    return [
      { label: copy.home.logBatch, href: "/production/new" },
      { label: copy.home.restock, href: "/stock/new" },
      { label: copy.home.sendRequest, href: "/requests" }
    ];
  }
  return [
    { label: copy.home.recordSales, href: "/shop" },
    { label: copy.home.logBatch, href: "/production/new" },
    { label: copy.home.sendRequest, href: "/requests" },
    { label: copy.home.restock, href: "/stock/new" }
  ];
}

export function shouldFetchProfit(role: PublicRole): boolean {
  return role === "admin";
}
