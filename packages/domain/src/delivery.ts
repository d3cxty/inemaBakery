export type TransferState = "pending" | "confirmed";
export type DeliveryStatus = "manufactured" | "pending_delivery" | "delivered";

export function deriveDeliveryStatus(states: TransferState[]): DeliveryStatus {
  if (states.includes("confirmed")) return "delivered";
  if (states.includes("pending")) return "pending_delivery";
  return "manufactured";
}
