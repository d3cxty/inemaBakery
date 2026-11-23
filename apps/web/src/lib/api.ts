export type ApiError = {
  error: { code: string; message: string; details?: unknown };
};

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, { ...init, credentials: "include", headers: { "content-type": "application/json", ...init?.headers } });
  } catch (error) {
    if (init?.method && init.method !== "GET") throw new Error("You are offline. Your form is still open; reconnect and try again.");
    throw error;
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiError | null;
    if (response.status === 401 && typeof window !== "undefined" && window.location.pathname !== "/login") {
      window.location.assign("/login");
    }
    const failure = new Error(body?.error.message ?? "Request failed") as Error & { status?: number; code?: string };
    failure.status = response.status;
    failure.code = body?.error.code;
    throw failure;
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
