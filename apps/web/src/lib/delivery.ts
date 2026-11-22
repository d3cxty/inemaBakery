import type { DeliveryStatus } from "@inema/domain";
import type { PublicRole } from "../components/app-shell";
import { copy } from "./copy";

export function getDeliveryLabel(status: DeliveryStatus | null): string {
  switch (status) {
    case "manufactured": return copy.delivery.manufactured;
    case "pending_delivery": return copy.delivery.pendingDelivery;
    case "delivered": return copy.delivery.delivered;
    case null: return copy.requests.notSent;
  }
}

export function canSendTransfer(role: PublicRole): boolean {
  return role === "admin" || role === "worker";
}
