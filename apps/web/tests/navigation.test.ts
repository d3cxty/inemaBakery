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

  it("puts product and recipe management in the mobile More sheet for bakery roles", () => {
    for (const role of ["admin", "worker"] as const) {
      const hrefs = getRoleNavigation(role).more.map((row) => "href" in row ? row.href : row.action);
      expect(hrefs).toContain("/products");
      expect(hrefs).toContain("/recipes");
    }
  });

  it("does not offer product or recipe management to alimentation", () => {
    const hrefs = getRoleNavigation("alimentation").more.map((row) => "href" in row ? row.href : row.action);

    expect(hrefs).not.toContain("/products");
    expect(hrefs).not.toContain("/recipes");
  });

  it("never links to the removed sales page or admin settings for staff", () => {
    const rows = (role: "admin" | "worker" | "alimentation") => {
      const nav = getRoleNavigation(role);
      return [...nav.primary, ...nav.sections.flatMap((section) => section.items), ...nav.more];
    };
    for (const role of ["admin", "worker", "alimentation"] as const) {
      expect(rows(role).some((row) => "href" in row && row.href === "/sales")).toBe(false);
    }
    expect(getRoleNavigation("worker").more.map((row) => "href" in row ? row.href : row.action)).toEqual(["/recipes", "/products", "signOut"]);
    expect(getRoleNavigation("admin").more.map((row) => row.label)).toEqual(["Products", "Recipes", "Reports", "Audit", "Users", "Settings", "Sign out"]);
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
