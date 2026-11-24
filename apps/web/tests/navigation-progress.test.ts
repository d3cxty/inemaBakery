import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { shouldShowProgress, type NavigationClick } from "../src/lib/navigation-progress";

const click = (overrides: Partial<NavigationClick> = {}): NavigationClick => ({
  currentPathname: "/products",
  href: "/stock",
  button: 0,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...overrides,
});

describe("navigation progress", () => {
  it("shows for a plain same-origin path change", () => {
    expect(shouldShowProgress(click())).toBe(true);
  });

  it("shows for a different query on the same path", () => {
    expect(shouldShowProgress(click({ currentPathname: "/shop", href: "/shop?date=2026-11-24" }))).toBe(true);
  });

  it("ignores modified or non-primary clicks", () => {
    for (const override of [
      { metaKey: true },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
      { button: 1 },
    ]) {
      expect(shouldShowProgress(click(override))).toBe(false);
    }
  });

  it("ignores new tabs, downloads, hashes, same page, empty, and external links", () => {
    for (const overrides of [
      { target: "_blank" },
      { download: "report.csv" },
      { download: "" },
      { href: "#section" },
      { href: "/products#section" },
      { href: "/products" },
      { href: "" },
      { href: "https://example.com/stock" },
    ]) {
      expect(shouldShowProgress(click(overrides))).toBe(false);
    }
  });

  it("wires a capture-phase progress bar in the app shell", () => {
    const source = readFileSync(resolve(__dirname, "../src/components/app-shell.tsx"), "utf8");
    for (const token of [
      'addEventListener("click"',
      "true",
      "setNavigating",
      "usePathname",
      "8000",
      'role="progressbar"',
      "copy.screens.navigating",
    ]) {
      expect(source).toContain(token);
    }
  });

  it("shows a visible label and spinner, not just a one-pixel line", () => {
    const source = readFileSync(resolve(__dirname, "../src/components/app-shell.tsx"), "utf8");
    for (const token of [
      "h-1",
      "animate-spin",
      "border-t-leaf",
      ">{copy.screens.navigating}<",
      'aria-live="polite"',
    ]) {
      expect(source).toContain(token);
    }
  });
});
