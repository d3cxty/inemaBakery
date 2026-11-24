"use client";

import type { PublicRole } from "../components/app-shell";
import { useApiResource } from "./use-api-resource";

export function useRole(): { role: PublicRole | undefined; loading: boolean } {
  const resource = useApiResource<{ user: { role: PublicRole } }>("/auth/me");
  return { role: resource.data?.user.role, loading: resource.loading };
}
