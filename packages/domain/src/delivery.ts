export type TransferState = "pending" | "confirmed";
export type DeliveryStatus = "manufactured" | "pending_delivery" | "delivered";

export function remainingUnits(outputUnits: number, transfers: Array<{ unitsSent: number }>): number {
  const sent = transfers.reduce((total, transfer) => total + transfer.unitsSent, 0);
  return Math.max(0, outputUnits - sent);
}

export function deriveDeliveryStatus(states: TransferState[]): DeliveryStatus {
  if (states.includes("confirmed")) return "delivered";
  if (states.includes("pending")) return "pending_delivery";
  return "manufactured";
}
