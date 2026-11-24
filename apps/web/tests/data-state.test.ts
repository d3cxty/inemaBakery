import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { dataStateStatus, hasRefreshError } from "../src/lib/data-state";

const source = (path: string) => readFileSync(resolve(__dirname, "..", path), "utf8");

describe("shared data states", () => {
  it("shows content whenever data exists", () => {
    expect(dataStateStatus({ data: ["a"], error: "stale refresh failed", loading: false })).toBe("content");
  });

  it("shows a skeleton before the first result", () => {
    expect(dataStateStatus({ data: null, error: "", loading: true })).toBe("skeleton");
  });

  it("shows an error when the first load fails", () => {
    expect(dataStateStatus({ data: null, error: "offline", loading: false })).toBe("error");
  });

  it("shows empty once a successful load has no data", () => {
    expect(dataStateStatus({ data: [], error: "", loading: false })).toBe("empty");
  });

  it("keeps a refresh error banner when a cached empty list fails to refresh", () => {
    expect(hasRefreshError({ data: [], error: "offline", loading: false })).toBe(true);
  });

  it("does not show a refresh banner before the first result fails", () => {
    expect(hasRefreshError({ data: null, error: "offline", loading: false })).toBe(false);
  });

  it("does not show a refresh banner when the refresh succeeds", () => {
    expect(hasRefreshError({ data: [], error: "", loading: false })).toBe(false);
  });

  it("provides a route-level loader", () => {
    const loading = source("src/app/loading.tsx");
    expect(loading).toContain("use client");
    expect(loading).toContain("Skeleton");
    expect(loading).toContain('role="status"');
    expect(loading).toContain('aria-live="polite"');
    expect(loading).toContain("copy.screens.loadingPage");
  });

  it("composes refreshing, error, empty, and skeleton states", () => {
    const ui = source("src/components/ui.tsx");
    for (const token of [
      "dataStateStatus",
      "state.refreshing",
      "copy.screens.updating",
      "ErrorState",
      "EmptyState",
      "state.reload",
      "copy.screens.retry",
    ]) {
      expect(ui).toContain(token);
    }
  });

  it("labels the Products batch link as Templates", () => {
    const products = source("src/app/products/page.tsx");
    expect(products).toContain("copy.navigation.templates");
    expect(products).toContain('href="/templates"');
    expect(products).toContain('<Icon name="recipes"');
    expect(products).not.toContain("copy.templates.title");
  });
});
