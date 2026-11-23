import { describe, expect, it } from "vitest";
import { toNameOptions, tierLabel, toTierOptions } from "../src/lib/options";

describe("name options", () => {
  it("uses names as labels so id numbers are never shown to staff", () => {
    expect(toNameOptions([
      { id: 3, name: "Sandwich" },
      { id: 1, name: "Chapati" }
    ])).toEqual([
      { value: "1", label: "Chapati" },
      { value: "3", label: "Sandwich" }
    ]);
  });

  it("supports tier rows that expose a label instead of a name", () => {
    expect(toNameOptions([{ id: 11, label: "Standard" }])).toEqual([
      { value: "11", label: "Standard" }
    ]);
  });

  it("drops rows without a usable name instead of falling back to the id", () => {
    expect(toNameOptions([{ id: 42 }, { id: 1, name: "Ifarini" }])).toEqual([
      { value: "1", label: "Ifarini" }
    ]);
  });
});

describe("tier options", () => {
  it("shows the product name with each tier so Standard and Large are not mistaken for products", () => {
    const tiers = [
      { id: 5, label: "Standard", productName: "Sandwich" },
      { id: 6, label: "Large", productName: "Cake" }
    ];

    expect(toTierOptions(tiers)).toEqual([
      { value: "6", label: "Cake — Large" },
      { value: "5", label: "Sandwich — Standard" }
    ]);
    expect(tierLabel(tiers[0])).toBe("Sandwich — Standard");
  });

  it("falls back to the tier label when a product name is unavailable", () => {
    expect(toTierOptions([{ id: 11, label: "Standard" }])).toEqual([
      { value: "11", label: "Standard" }
    ]);
    expect(tierLabel({ id: 42 })).toBe("");
  });
});
