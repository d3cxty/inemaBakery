import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CACHE_FRESH_MS,
  CACHE_STALE_MS,
  cacheVersion,
  clearApiCache,
  getCached,
  isCacheablePath,
  setCached,
  setSessionKey,
  subscribeCache,
} from "../src/lib/api-cache";
import { apiFetch } from "../src/lib/api";

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-24T10:00:00Z"));
  clearApiCache();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  clearApiCache();
});

describe("api cache", () => {
  it("does not store values before an identity is known", () => {
    setCached("/products", "orphan");
    expect(getCached("/products")).toBeNull();
  });

  it("returns a fresh cached value", () => {
    setSessionKey(1, "admin", true);
    setCached("/products", { items: [1] });
    expect(getCached("/products")).toEqual({ value: { items: [1] }, stale: false });
  });

  it("marks a value stale after the fresh window and expires it after the stale window", () => {
    setSessionKey(2, "admin", true);
    setCached("/products", "value");
    vi.setSystemTime(new Date(Date.now() + CACHE_FRESH_MS + 1));
    expect(getCached("/products")).toEqual({ value: "value", stale: true });
    vi.setSystemTime(new Date(Date.now() + CACHE_STALE_MS));
    expect(getCached("/products")).toBeNull();
  });

  it("notifies subscribers and bumps the version when cleared", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeCache(listener);
    const before = cacheVersion();
    clearApiCache();
    expect(cacheVersion()).toBe(before + 1);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it("removes entries from a previous identity", () => {
    setSessionKey(3, "admin", true);
    setCached("/products", "old user");
    setSessionKey(4, "worker", true);
    expect(getCached("/products")).toBeNull();
  });

  it("excludes auth, reports, audit, and export paths", () => {
    expect(isCacheablePath("/auth/me")).toBe(false);
    expect(isCacheablePath("/auth/login")).toBe(false);
    expect(isCacheablePath("/reports/summary")).toBe(false);
    expect(isCacheablePath("/audit")).toBe(false);
    expect(isCacheablePath("/reports/export/all.csv")).toBe(false);
  });

  it("reuses GET responses until a refresh skips the cache", async () => {
    setSessionKey(5, "admin", true);
    const fetchMock = vi.fn(async () => jsonResponse([{ id: 1 }]));
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("/products");
    await apiFetch("/products");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await apiFetch("/products", undefined, { skipCacheRead: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("clears cached reads after a successful mutation", async () => {
    setSessionKey(6, "admin", true);
    const fetchMock = vi.fn(async () => jsonResponse([{ id: 1 }]));
    vi.stubGlobal("fetch", fetchMock);
    await apiFetch("/products");
    expect(getCached("/products")).not.toBeNull();
    await apiFetch("/products", { method: "POST", body: "{}" });
    expect(getCached("/products")).toBeNull();
  });

  it("clears cached reads after a 401", async () => {
    setSessionKey(7, "admin", true);
    setCached("/products", "sensitive");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: { code: "UNAUTHORIZED", message: "No" } }), { status: 401 })),
    );
    await expect(apiFetch("/products", undefined, { skipCacheRead: true })).rejects.toMatchObject({ status: 401 });
    expect(getCached("/products")).toBeNull();
  });

  it("sets identity from /auth/me without caching it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ user: { id: 8, role: "worker", active: true } })),
    );
    const auth = await apiFetch<{ user: { id: number; role: string; active: boolean } }>("/auth/me");
    expect(auth.user.id).toBe(8);
    expect(getCached("/auth/me")).toBeNull();
    setCached("/products", "after identity");
    expect(getCached("/products")).toEqual({ value: "after identity", stale: false });
  });

  it("never persists cached values", async () => {
    const source = await import("node:fs").then(({ readFileSync }) =>
      readFileSync(new URL("../src/lib/api-cache.ts", import.meta.url), "utf8"),
    );
    expect(source).not.toContain("localStorage");
    expect(source).not.toContain("sessionStorage");
    expect(source).not.toContain("indexedDB");
    expect(source).not.toContain("caches.");
  });
});
