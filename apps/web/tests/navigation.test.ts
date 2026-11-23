import { describe, expect, it } from "vitest";
import { getRoleNavigation } from "../src/components/app-shell";

describe("compact role navigation", () => {
  it("shows four short work tabs plus More for bakery roles", () => {
    for (const role of ["admin", "worker"] as const) {
      expect(getRoleNavigation(role).primary.map((item) => item.href)).toEqual(["/", "/stock", "/production", "/shop"]);
    }
  });

  it("gives alimentation only Home and Shop", () => {
    expect(getRoleNavigation("alimentation").primary.map((item) => item.href)).toEqual(["/", "/shop"]);
  });

  it("puts product management in the mobile More sheet for bakery roles", () => {
    for (const role of ["admin", "worker"] as const) {
      const hrefs = getRoleNavigation(role).more.map((row) => "href" in row ? row.href : row.action);
      expect(hrefs).toContain("/products");
    }
  });

  it("does not offer product management to alimentation", () => {
    const hrefs = getRoleNavigation("alimentation").more.map((row) => "href" in row ? row.href : row.action);
    expect(hrefs).not.toContain("/products");
  });

  it("never links to the removed recipe or sales pages", () => {
    const rows = (role: "admin" | "worker" | "alimentation") => {
      const nav = getRoleNavigation(role);
      return [...nav.primary, ...nav.sections.flatMap((section) => section.items), ...nav.more];
    };
    for (const role of ["admin", "worker", "alimentation"] as const) {
      const hrefs = rows(role).flatMap((row) => "href" in row ? [row.href] : []);
      expect(hrefs).not.toContain("/recipes");
      expect(hrefs).not.toContain("/sales");
    }
    expect(getRoleNavigation("worker").more.map((row) => "href" in row ? row.href : row.action)).toEqual(["/products", "signOut"]);
    expect(getRoleNavigation("admin").more.map((row) => row.label)).toEqual(["Products", "Templates", "Reports", "Audit", "Users", "Settings", "Sign out"]);
  });

  it("keeps bulk prices under admin Business and never under staff headings", () => {
    const admin = getRoleNavigation("admin");
    expect(admin.sections.find((section) => section.heading === "Business")?.items.map((item) => item.href)).toContain("/stock/prices");
    for (const role of ["worker", "alimentation"] as const) {
      const all = getRoleNavigation(role).sections.flatMap((section) => section.items);
      expect(all.some((item) => item.href === "/stock/prices")).toBe(false);
    }
  });
});
