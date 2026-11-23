import { describe, expect, it } from "vitest";
import { productTiers, shopTransfers } from "../src/db/schema.js";
import { createShopTransfer } from "../src/services/transfers.js";
import { fakeDb, type FakeWrite } from "./helpers/fake-db.js";

function dbWithOutput(units: number | null, sent: Array<{ unitsSent: number }>) {
  const writes: FakeWrite[] = [];
  const db = fakeDb({
    select: (table) => {
      if (table === shopTransfers) return sent;
      if (table === productTiers) return [];
      if (units === null) return [];
      return [{ units }];
    },
    insert: (write) => writes.push(write)
  });
  return { db, writes };
}

describe("createShopTransfer product output cap", () => {
  it("rejects a send that exceeds the output remaining after earlier transfers", async () => {
    const { db, writes } = dbWithOutput(10, [{ unitsSent: 8 }]);
    await expect(createShopTransfer(db, {
      batchId: 1, productId: 5, unitsSent: 3, actorUserId: 7
    })).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
    expect(writes).toHaveLength(0);
  });

  it("accepts a send within the remaining output and stores it by product", async () => {
    const { db, writes } = dbWithOutput(10, [{ unitsSent: 8 }]);
    const created = await createShopTransfer(db, {
      batchId: 1, productId: 5, unitsSent: 2, actorUserId: 7
    });
    expect(created).toMatchObject({ productId: 5, tierId: null, unitsSent: 2, status: "pending" });
    expect(writes[0]?.values).toMatchObject({ productId: 5, tierId: null });
  });

  it("rejects a send when the batch produced no units for the product", async () => {
    const { db, writes } = dbWithOutput(null, []);
    await expect(createShopTransfer(db, {
      batchId: 1, productId: 5, unitsSent: 1, actorUserId: 7
    })).rejects.toMatchObject({ code: "NOT_FOUND", status: 404 });
    expect(writes).toHaveLength(0);
  });
});
