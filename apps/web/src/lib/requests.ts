import { copy } from "./copy";

export function getRequestStatusLabel(status: string): string {
  switch (status) {
    case "pending": return copy.requests.statusPending;
    case "in_progress": return copy.requests.statusInProgress;
    case "fulfilled": return copy.requests.statusFulfilled;
    case "cancelled": return copy.requests.statusCancelled;
    default: return copy.requests.unknownStatus;
  }
}
