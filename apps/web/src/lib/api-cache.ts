export const CACHE_FRESH_MS = 30_000;
export const CACHE_STALE_MS = 300_000;

export type CachedValue<T> = { value: T; stale: boolean };

type CacheEntry = { value: unknown; storedAt: number; sessionKey: string };

const entries = new Map<string, CacheEntry>();
const listeners = new Set<() => void>();
let sessionKey: string | null = null;
let version = 0;

export function isCacheablePath(path: string): boolean {
  return (
    !path.startsWith("/auth") &&
    !path.startsWith("/reports") &&
    !path.startsWith("/audit") &&
    !path.includes("export")
  );
}

export function getCached<T>(path: string): CachedValue<T> | null {
  const entry = entries.get(path);
  if (!entry || entry.sessionKey !== sessionKey) {
    entries.delete(path);
    return null;
  }
  const age = Date.now() - entry.storedAt;
  if (age > CACHE_STALE_MS) {
    entries.delete(path);
    return null;
  }
  return { value: entry.value as T, stale: age > CACHE_FRESH_MS };
}

export function setCached<T>(path: string, value: T): void {
  if (sessionKey === null) return;
  entries.set(path, { value, storedAt: Date.now(), sessionKey });
}

export function clearApiCache(): void {
  entries.clear();
  version += 1;
  for (const listener of listeners) listener();
}

export function cacheVersion(): number {
  return version;
}

export function subscribeCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setSessionKey(id: number, role: string, active: boolean): void {
  const next = `${id}|${role}|${active}`;
  if (next === sessionKey) return;
  sessionKey = next;
  clearApiCache();
}
