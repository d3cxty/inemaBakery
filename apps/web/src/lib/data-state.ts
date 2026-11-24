import type { ApiResource } from "./api-resource";

export type DataStateStatus = "skeleton" | "content" | "error" | "empty";

export function dataStateStatus<T>(state: Pick<ApiResource<T>, "data" | "error" | "loading">): DataStateStatus {
  if (state.data !== null && !(Array.isArray(state.data) && state.data.length === 0)) return "content";
  if (state.loading) return "skeleton";
  if (state.error) return "error";
  return "empty";
}

export function hasRefreshError<T>(state: Pick<ApiResource<T>, "data" | "error">): boolean {
  return state.data !== null && state.error !== "";
}
