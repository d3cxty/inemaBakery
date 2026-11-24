import { clearApiCache, getCached, isCacheablePath, setCached, setSessionKey } from "./api-cache";

export type ApiError = {
  error: { code: string; message: string; details?: unknown };
};

type ApiFetchOptions = { skipCacheRead?: boolean };

export async function apiFetch<T>(path: string, init?: RequestInit, options?: ApiFetchOptions): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const canCacheRead = method === "GET" && isCacheablePath(path);
  if (canCacheRead && !options?.skipCacheRead) {
    const cached = getCached<T>(path);
    if (cached) return cached.value;
  }

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, { ...init, credentials: "include", headers: { "content-type": "application/json", ...init?.headers } });
  } catch (error) {
    if (init?.method && init.method !== "GET") throw new Error("You are offline. Your form is still open; reconnect and try again.");
    throw error;
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiError | null;
    if (response.status === 401) clearApiCache();
    if (response.status === 401 && typeof window !== "undefined" && window.location.pathname !== "/login") {
      window.location.assign("/login");
    }
    const failure = new Error(body?.error.message ?? "Request failed") as Error & { status?: number; code?: string };
    failure.status = response.status;
    failure.code = body?.error.code;
    throw failure;
  }
  if (response.status === 204) {
    if (method !== "GET") clearApiCache();
    return undefined as T;
  }

  const data = (await response.json()) as T;
  if (path === "/auth/me") {
    const user = (data as { user?: { id?: number; role?: string; active?: boolean } } | null)?.user;
    if (typeof user?.id === "number" && typeof user.role === "string" && typeof user.active === "boolean") {
      setSessionKey(user.id, user.role, user.active);
    }
  }
  if (canCacheRead) setCached(path, data);
  if (method !== "GET") clearApiCache();
  return data;
}
