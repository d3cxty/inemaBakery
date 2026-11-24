import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  apiErrorMessage,
  initialResourceState,
  resourceReducer,
} from "../src/lib/api-resource";

describe("api resource state", () => {
  it("seeds data from a cached value", () => {
    expect(initialResourceState({ value: ["a"], stale: false }, 4)).toEqual({
      data: ["a"],
      error: "",
      loading: false,
      refreshing: true,
      requestId: 4,
    });
  });

  it("starts in a loading state without cached data", () => {
    expect(initialResourceState(null, 1)).toEqual({
      data: null,
      error: "",
      loading: true,
      refreshing: false,
      requestId: 1,
    });
  });

  it("keeps cached data visible while refreshing", () => {
    const state = initialResourceState({ value: ["a"], stale: true }, 2);
    const next = resourceReducer(state, { type: "start", cached: ["a"], requestId: 3 });
    expect(next).toEqual({ data: ["a"], error: "", loading: false, refreshing: true, requestId: 3 });
  });

  it("sets data on a matching success", () => {
    const state = initialResourceState(null, 5);
    expect(resourceReducer(state, { type: "success", data: ["b"], requestId: 5 })).toEqual({
      data: ["b"],
      error: "",
      loading: false,
      refreshing: false,
      requestId: 5,
    });
  });

  it("ignores results from a superseded request", () => {
    const state = initialResourceState(null, 6);
    expect(resourceReducer(state, { type: "success", data: ["b"], requestId: 5 })).toBe(state);
    expect(resourceReducer(state, { type: "failure", message: "old", requestId: 5 })).toBe(state);
  });

  it("keeps stale data and reports a failed refresh", () => {
    const state = initialResourceState({ value: ["a"], stale: false }, 7);
    expect(resourceReducer(state, { type: "failure", message: "offline", requestId: 7 })).toEqual({
      data: ["a"],
      error: "offline",
      loading: false,
      refreshing: false,
      requestId: 7,
    });
  });

  it("extracts error messages with a fallback", () => {
    expect(apiErrorMessage(new Error("down"), "fallback")).toBe("down");
    expect(apiErrorMessage(null, "fallback")).toBe("fallback");
  });

  it("uses the cache subscription and skips cache reads on refresh", () => {
    const source = readFileSync(
      resolve(__dirname, "../src/lib/use-api-resource.ts"),
      "utf8",
    );
    for (const token of [
      "useSyncExternalStore",
      "subscribeCache",
      "cacheVersion",
      "getCached",
      "skipCacheRead: true",
      "requestRef",
    ]) {
      expect(source).toContain(token);
    }
  });
});
