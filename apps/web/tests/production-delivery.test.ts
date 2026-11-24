import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { copy } from "../src/lib/copy";
import { canSendTransfer, getDeliveryLabel } from "../src/lib/delivery";

const webRoot = resolve(__dirname, "..");
const source = (path: string) => readFileSync(resolve(webRoot, path), "utf8");

describe("batch delivery UI", () => {
  it("labels every delivery state with sentence-case copy", () => {
    expect(getDeliveryLabel("manufactured")).toBe("Manufactured");
    expect(getDeliveryLabel("pending_delivery")).toBe("Pending delivery");
    expect(getDeliveryLabel("delivered")).toBe("Delivered");
    expect(getDeliveryLabel(null)).toBe("Not sent");
  });

  it("allows only bakery roles to send stock to the shop", () => {
    expect(canSendTransfer("admin")).toBe(true);
    expect(canSendTransfer("worker")).toBe(true);
    expect(canSendTransfer("alimentation")).toBe(false);
  });

  it("shows the delivery pill on the batch list", () => {
    expect(source("src/app/production/page.tsx")).toContain("getDeliveryLabel(row.deliveryStatus)");
  });

  it("gates the send sheet by role and posts batch, product and units", () => {
    const detail = source("src/app/production/[id]/page.tsx");
    expect(detail).toContain('canSendTransfer(role ?? "alimentation")');
    expect(detail).toContain('apiFetch("/shop-transfers"');
    expect(detail).toContain("batchId,");
    expect(detail).toContain("productId: selected.productId");
    expect(detail).toContain("unitsSent: units");
    expect(detail).toContain("getDeliveryLabel(batch.deliveryStatus)");
    expect(detail).toContain("useRole()");
    expect(detail).toContain("BottomSheet");
    expect(detail).toContain("reload();");
  });

  it("keeps bakery and request labels in copy instead of hardcoded strings", () => {
    const list = source("src/app/production/page.tsx");
    const detail = source("src/app/production/[id]/page.tsx");
    const requests = source("src/app/requests/page.tsx");
    expect(list).not.toContain('title="Bake"');
    expect(list).toContain("copy.production.bake");
    expect(detail).not.toContain("Mode: ");
    expect(detail).toContain("copy.production.mode");
    expect(detail).toContain("remainingUnits(");
    expect(requests).not.toContain("Request {row.id}");
    expect(requests).toContain("copy.requests.requestLabel");
  });

  it("keeps transfer confirmation revenue-free", () => {
    expect(copy.screens.transferNoRevenue).toBe("Transfer: no revenue until items are sold.");
    expect(source("src/app/production/[id]/page.tsx")).toContain("copy.screens.transferNoRevenue");
  });
});
