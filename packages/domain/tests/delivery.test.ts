import { describe, expect, it } from "vitest";
import { deriveDeliveryStatus } from "../src/delivery.js";

describe("deriveDeliveryStatus", () => {
  it("reports manufactured before a transfer exists", () => {
    expect(deriveDeliveryStatus([])).toBe("manufactured");
  });

  it("reports pending delivery while a transfer is unconfirmed", () => {
    expect(deriveDeliveryStatus(["pending"])).toBe("pending_delivery");
  });

  it("reports delivered once any transfer is confirmed", () => {
    expect(deriveDeliveryStatus(["pending", "confirmed"])).toBe("delivered");
    expect(deriveDeliveryStatus(["confirmed"])).toBe("delivered");
  });
});
