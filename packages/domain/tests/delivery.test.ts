import { describe, expect, it } from "vitest";
import { deriveDeliveryStatus, remainingUnits } from "../src/delivery.js";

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

describe("remainingUnits", () => {
  it("subtracts every transfer already sent for the same batch output", () => {
    expect(remainingUnits(20, [{ unitsSent: 6 }, { unitsSent: 4 }])).toBe(10);
  });

  it("never reports a negative remainder", () => {
    expect(remainingUnits(5, [{ unitsSent: 8 }])).toBe(0);
  });

  it("returns the whole output when nothing has been sent", () => {
    expect(remainingUnits(12, [])).toBe(12);
  });
});
