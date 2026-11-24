"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { apiFetch } from "./api";
import { cacheVersion, getCached, subscribeCache } from "./api-cache";
import { apiErrorMessage, initialResourceState, resourceReducer, type ApiResource } from "./api-resource";

const LOAD_FAILED = "Could not load this page.";

export function useApiResource<T>(path: string | null): ApiResource<T> & { reload: () => void } {
  const version = useSyncExternalStore(subscribeCache, cacheVersion, cacheVersion);
  const [reloadToken, setReloadToken] = useState(0);
  const cached = useMemo(() => (path === null ? null : getCached<T>(path)), [path, version, reloadToken]);
  const [state, dispatch] = useReducer(resourceReducer<T>, cached, (value) => initialResourceState(value));
  const requestRef = useRef(0);

  useEffect(() => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    if (path === null) {
      dispatch({ type: "start", cached: null, requestId });
      return;
    }
    dispatch({ type: "start", cached: cached?.value ?? null, requestId });
    let cancelled = false;
    void apiFetch<T>(path, undefined, { skipCacheRead: true }).then(
      (data) => {
        if (!cancelled && requestRef.current === requestId) {
          dispatch({ type: "success", data, requestId });
        }
      },
      (reason: unknown) => {
        if (!cancelled && requestRef.current === requestId) {
          dispatch({ type: "failure", message: apiErrorMessage(reason, LOAD_FAILED), requestId });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [path, version, reloadToken]);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);
  if (path === null) return { data: null, error: "", loading: false, refreshing: false, reload };
  return { data: state.data, error: state.error, loading: state.loading, refreshing: state.refreshing, reload };
}
