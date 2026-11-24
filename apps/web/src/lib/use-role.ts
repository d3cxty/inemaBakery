"use client";

import type { PublicRole } from "../components/app-shell";
import { useApiResource } from "./use-api-resource";

export function useRole(): { role: PublicRole | undefined; loading: boolean; error: string; reload: () => void } {
  const resource = useApiResource<{ user: { role: PublicRole } }>("/auth/me");
  return { role: resource.data?.user.role, loading: resource.loading, error: resource.error, reload: resource.reload };
}
