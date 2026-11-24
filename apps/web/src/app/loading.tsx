"use client";

import { Skeleton } from "../components/ui";
import { copy } from "../lib/copy";

export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="grid gap-3 p-4 md:p-6">
      <span className="sr-only">{copy.screens.loadingPage}</span>
      <Skeleton className="h-9 w-40" />
      <Skeleton className="h-28" />
      <Skeleton className="h-28" />
    </div>
  );
}
