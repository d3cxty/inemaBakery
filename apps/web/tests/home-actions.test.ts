import { describe, expect, it } from "vitest";
import { getHomeActions, shouldFetchProfit } from "../src/lib/home-actions";

describe("home quick actions", () => {
  it("links quick actions to the new work areas", () => {
    expect(getHomeActions("admin").map((action) => action.href)).toContain("/shop");
    expect(getHomeActions("worker").some((action) => action.href === "/sales")).toBe(false);
    expect(getHomeActions("alimentation").map((action) => action.href)).toContain("/requests");
  });

  it("gives each role exactly its permitted actions", () => {
    expect(getHomeActions("admin").map((action) => action.href)).toEqual([
      "/shop", "/production/new", "/requests", "/stock/new"
    ]);
    expect(getHomeActions("worker").map((action) => action.href)).toEqual([
      "/production/new", "/stock/new", "/requests"
    ]);
    expect(getHomeActions("alimentation").map((action) => action.href)).toEqual([
      "/shop", "/requests", "/shop/stock"
    ]);
  });

  it("fetches the admin-only profit summary only for admins", () => {
    expect(shouldFetchProfit("admin")).toBe(true);
    expect(shouldFetchProfit("worker")).toBe(false);
    expect(shouldFetchProfit("alimentation")).toBe(false);
  });
});
