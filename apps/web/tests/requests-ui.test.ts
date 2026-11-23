import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { getHomeActions } from "../src/lib/home-actions";
import { getRequestStatusLabel } from "../src/lib/requests";

const page = readFileSync(resolve(__dirname, "../src/app/requests/page.tsx"), "utf8");

describe("request tracking UI", () => {
  it("maps request states to plain-language labels", () => {
    expect(getRequestStatusLabel("pending")).toBe("Pending");
    expect(getRequestStatusLabel("in_progress")).toBe("In progress");
    expect(getRequestStatusLabel("fulfilled")).toBe("Fulfilled");
    expect(getRequestStatusLabel("cancelled")).toBe("Cancelled");
  });

  it("uses product and batch pickers when creating and fulfilling", () => {
    expect(page).toContain("<NameSelect");
    expect(page).toContain("copy.requests.chooseBatch");
    expect(page).toContain('method: "PATCH"');
    expect(page).toContain("batchId:");
    expect(page).toContain("getRequestStatusLabel(row.status)");
    expect(page).not.toContain("toTierOptions");
    expect(page).not.toContain("copy.form.tier");
    expect(page).not.toContain("tierId:");
  });

  it("posts a product-keyed request with no legacy tier field", () => {
    expect(page).toContain("productId: Number(productId), quantity: Number(quantity)");
    expect(page).not.toContain("tierId: Number(tierId)");
  });

  it("shows linked batch and delivery information after fulfilment", () => {
    expect(page).toContain("fulfilledBatchId");
    expect(page).toContain("getDeliveryLabel(row.deliveryStatus)");
    expect(page).toContain('href={`/production/${row.fulfilledBatchId}`}');
  });

  it("keeps the create and status actions role-gated", () => {
    expect(page).toContain('role === "alimentation" || role === "admin"');
    expect(page).toContain('role === "worker" || role === "admin"');
  });

  it("removes the request shortcut from the worker home", () => {
    expect(getHomeActions("worker").some((action) => action.href === "/requests")).toBe(false);
    expect(getHomeActions("alimentation").some((action) => action.href === "/requests")).toBe(true);
  });
});
