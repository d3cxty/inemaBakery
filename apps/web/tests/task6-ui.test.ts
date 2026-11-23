import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const webRoot = resolve(__dirname, "..");
const source = (path: string) => readFileSync(resolve(webRoot, path), "utf8");

describe("Task 6 batch and product UI", () => {
  it("offers exactly two batch paths", () => {
    const page = source("src/app/production/new/page.tsx");
    expect(page).toContain("options={[copy.production.previousBatch, copy.production.fromScratch]}");
    expect(page).toContain("copy.production.previousBatch");
    expect(page).toContain("copy.production.fromScratch");
    expect(page).not.toContain("Default base batch");
    expect(page).not.toContain("reverse_calculator");
  });

  it("builds server payloads through the pure helper only", () => {
    const page = source("src/app/production/new/page.tsx");
    expect(page).toContain("buildBatchPayload(values)");
    expect(page).toContain('apiFetch<Preview>("/production/preview"');
    expect(page).toContain('apiFetch<{ batchId: number; warnings: Preview["warnings"] }>("/production"');
  });

  it("shows the frozen snapshot profit only to admins on batch detail", () => {
    const page = source("src/app/production/[id]/page.tsx");
    expect(page).toContain("batchProfitSummary({ profitRwf: batch.profitRwf, salePriceRwf: batch.salePriceRwf, saleUnits: batch.saleUnits })");
    expect(page).toContain("{isAdmin && profit ? (");
    expect(page).toContain("copy.production.frozenProfitHint");
    expect(page).not.toContain("batch.outputs.find((output) => output.tierId === batch.saleTierId)?.priceRwf");
  });

  it("hides batch cost and profit data from non-admin roles", () => {
    const detail = source("src/app/production/[id]/page.tsx");
    expect(detail).toContain("{isAdmin && batch.totalProductionCostRwf ?");
    expect(detail).toContain("{isAdmin && item.lineCostRwfSnapshot ?");
    const list = source("src/app/production/page.tsx");
    expect(list).toContain('role === "admin" && row.totalProductionCostRwf');
    const create = source("src/app/production/new/page.tsx");
    expect(create).toContain('role === "admin" ? (');
  });

  it("guards batch date edit and delete with confirmation", () => {
    const page = source("src/app/production/[id]/page.tsx");
    expect(page).toContain('apiFetch(`/production/${params.id}`, { method: "PATCH"');
    expect(page).toContain('apiFetch(`/production/${params.id}`, { method: "DELETE" })');
    expect(page).toContain("copy.production.deleteBatchConfirm");
    expect(page).toContain("copy.production.keepBatch");
  });

  it("wires full product and tier CRUD with guarded deletes", () => {
    const page = source("src/app/products/page.tsx");
    expect(page).toContain('apiFetch(`/products/${editing.id}`, { method: "PATCH"');
    expect(page).toContain('apiFetch(`/products/${deleting.id}`, { method: "DELETE" })');
    expect(page).toContain('"/products/tiers"');
    expect(page).toContain('apiFetch(`/products/tiers/${deletingTier.id}`, { method: "DELETE" })');
    expect(page).toContain("copy.products.deleteConfirm");
    expect(page).toContain("copy.products.deleteTierConfirm");
    const create = source("src/app/products/new/page.tsx");
    expect(create).toContain('apiFetch("/products", { method: "POST"');
    expect(create).toContain('role === "admin"');
  });

  it("confirms request and transfer actions with toasts", () => {
    const requests = source("src/app/requests/page.tsx");
    expect(requests).toContain("setToast(copy.requests.created)");
    expect(requests).toContain("setToast(statusToast(String(payload.status ?? \"\")))");
    expect(requests).toContain("copy.requests.fulfilled");
    const transfers = source("src/app/transfers/page.tsx");
    expect(transfers).toContain("setToast(copy.transfers.confirmedToast)");
  });

  it("keeps delivery status and the no-revenue reminder coherent", () => {
    const detail = source("src/app/production/[id]/page.tsx");
    expect(detail).toContain("getDeliveryLabel(batch.deliveryStatus)");
    expect(detail).toContain("copy.screens.transferNoRevenue");
    expect(detail).toContain("remainingUnits(selected.units");
    const list = source("src/app/production/page.tsx");
    expect(list).toContain("getDeliveryLabel(row.deliveryStatus)");
  });

  it("links products in the role-aware navigation", () => {
    const shell = source("src/components/app-shell.tsx");
    expect(shell).toContain('href: "/products"');
    expect(shell).toContain("[stock, bake, recipes, products]");
  });
});
