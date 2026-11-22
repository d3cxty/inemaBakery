import { describe, expect, it } from "vitest";
import { updateUser } from "../src/services/users.js";

function dbRecordingGuardOrder() {
  const events: string[] = [];
  const target = { id: 9, phone: "0788123456", role: "admin", active: true, createdAt: new Date() };
  return {
    db: {
      transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({
        select: (fields?: Record<string, unknown>) => {
          const label = fields && "count" in fields ? "count" : fields && "id" in fields ? "admin-lock" : "target";
          const result = label === "target" ? [target] : label === "count" ? [{ count: 2 }] : [];
          const whereResult = {
            for: async (mode: string) => { events.push(`${label}:${mode}`); return result; },
            then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) => {
              events.push(label);
              return Promise.resolve(result).then(resolve, reject);
            }
          };
          return { from: () => ({ where: () => whereResult }) };
        },
        update: () => ({ set: () => ({ where: () => ({ returning: async () => [target] }) }) }),
        insert: () => ({ values: async () => [] })
      })
    } as never,
    events
  };
}

describe("last active admin guard", () => {
  it("locks the active admin rows before counting them inside the transaction", async () => {
    const { db, events } = dbRecordingGuardOrder();
    await updateUser(db, 9, { role: "worker" }, 1);
    expect(events).toEqual(["target", "admin-lock:update", "count"]);
  });
});
