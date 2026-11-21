import { describe, expect, it } from "vitest";
import { InsufficientStockError } from "../src/services/production.js";

describe("production", () => {
  it("exposes structured insufficient-stock details", () => {
    const error = new InsufficientStockError([{ ingredientId: 1, name: "Ifarini", need: "100", have: "20" }]);
    expect(error.code).toBe("INSUFFICIENT_STOCK");
    expect(error.shortfalls[0].need).toBe("100");
  });
});
