import { describe, expect, it } from "vitest";
import type { Role } from "../src/services/auth.js";
import { attachRequestInfo, canViewProductionRequest } from "../src/services/requests.js";

describe("production request ownership", () => {
  const rows = [{ requestedByUserId: 7 }, { requestedByUserId: 8 }];

  it("limits alimentation to its own requests", () => {
    const visible = (role: Role) => rows.filter((row) => canViewProductionRequest(row, { userId: 7, role }));
    expect(visible("alimentation")).toEqual([{ requestedByUserId: 7 }]);
    expect(visible("admin")).toHaveLength(2);
    expect(visible("worker")).toHaveLength(2);
  });
});

describe("production request enrichment", () => {
  const rows = [
    { id: 1, productId: 9, tierId: 11, fulfilledByBatchId: 3, status: "pending", requestedByUserId: 7 },
    { id: 2, productId: 9, tierId: 12, fulfilledByBatchId: null, status: "in_progress", requestedByUserId: 8 },
    { id: 3, productId: 9, tierId: 11, fulfilledByBatchId: 4, status: "fulfilled", requestedByUserId: 7 }
  ];
  const lookup = {
    products: [{ id: 9, name: "Bread" }],
    tiers: [{ id: 11, label: "Large" }, { id: 12, label: "Small" }],
    transfers: [{ batchId: 3, status: "pending" as const }, { batchId: 4, status: "confirmed" as const }]
  };

  it("attaches names, the fulfilled batch and delivery status", () => {
    const enriched = attachRequestInfo(rows, lookup);
    expect(enriched[0]).toMatchObject({ productName: "Bread", tierLabel: "Large", fulfilledBatchId: 3, deliveryStatus: "pending_delivery" });
    expect(enriched[1]).toMatchObject({ productName: "Bread", tierLabel: "Small", fulfilledBatchId: null, deliveryStatus: null });
    expect(enriched[2].deliveryStatus).toBe("delivered");
  });

  it("treats a fulfilled batch without a transfer as manufactured", () => {
    const [enriched] = attachRequestInfo([rows[2]], { ...lookup, transfers: [] });
    expect(enriched.deliveryStatus).toBe("manufactured");
  });
});
