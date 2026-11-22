import { describe, expect, it } from "vitest";
import { createShopTransfer } from "../src/services/transfers.js";

function dbWithOutput(units: number | null, sent: Array<{ unitsSent: number }>) {
  const results: unknown[][] = [units === null ? [] : [{ units }], sent];
  let index = 0;
  let inserted = false;
  const chain = {
    from: () => chain,
    where: () => chain,
    for: () => chain,
    limit: async () => results[index++] ?? [],
    then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(results[index++] ?? []).then(resolve, reject)
  };
  return {
    db: {
      transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({
        select: () => chain,
        insert: () => ({ values: (values: Record<string, unknown>) => {
          inserted = true;
          const row = [{ id: 1, ...values }];
          return {
            returning: async () => row,
            then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => Promise.resolve(row).then(resolve, reject)
          };
        } })
      })
    } as never,
    wasInserted: () => inserted
  };
}

describe("createShopTransfer batch cap", () => {
  it("rejects a send that exceeds the output remaining after earlier transfers", async () => {
    const { db, wasInserted } = dbWithOutput(10, [{ unitsSent: 8 }]);
    await expect(createShopTransfer(db, {
      batchId: 1, tierId: 2, unitsSent: 3, actorUserId: 7
    })).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
    expect(wasInserted()).toBe(false);
  });

  it("accepts a send within the remaining output", async () => {
    const { db, wasInserted } = dbWithOutput(10, [{ unitsSent: 8 }]);
    const created = await createShopTransfer(db, {
      batchId: 1, tierId: 2, unitsSent: 2, actorUserId: 7
    });
    expect(created).toMatchObject({ unitsSent: 2, status: "pending" });
    expect(wasInserted()).toBe(true);
  });

  it("rejects a send when the batch produced no units for the tier", async () => {
    const { db, wasInserted } = dbWithOutput(null, []);
    await expect(createShopTransfer(db, {
      batchId: 1, tierId: 2, unitsSent: 1, actorUserId: 7
    })).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    expect(wasInserted()).toBe(false);
  });
});
