import type { CachedValue } from "./api-cache";

export type ApiResource<T> = {
  data: T | null;
  error: string;
  loading: boolean;
  refreshing: boolean;
};

export type ApiResourceState<T> = ApiResource<T> & {
  requestId: number;
};

export type ApiResourceAction<T> =
  | { type: "start"; cached: T | null; requestId: number }
  | { type: "success"; data: T; requestId: number }
  | { type: "failure"; message: string; requestId: number };

export function initialResourceState<T>(cached: CachedValue<T> | null, requestId = 0): ApiResourceState<T> {
  return {
    data: cached?.value ?? null,
    error: "",
    loading: cached === null,
    refreshing: cached !== null,
    requestId,
  };
}

export function resourceReducer<T>(state: ApiResourceState<T>, action: ApiResourceAction<T>): ApiResourceState<T> {
  if (action.type === "start") {
    return {
      data: action.cached,
      error: "",
      loading: action.cached === null,
      refreshing: action.cached !== null,
      requestId: action.requestId,
    };
  }
  if (action.requestId !== state.requestId) return state;
  if (action.type === "success") {
    return { data: action.data, error: "", loading: false, refreshing: false, requestId: action.requestId };
  }
  return { ...state, error: action.message, loading: false, refreshing: false };
}

export function apiErrorMessage(reason: unknown, fallback: string): string {
  if (reason instanceof Error && reason.message) return reason.message;
  if (typeof reason === "object" && reason !== null && "error" in reason) {
    const message = (reason as { error?: { message?: unknown } }).error?.message;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}
