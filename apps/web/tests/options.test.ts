import { describe, expect, it } from "vitest";
import { copy } from "../src/lib/copy";
import { formatProductPrice, toNameOptions, toProductOptions } from "../src/lib/options";

const ownerProducts = [
  { id: 1, name: "Cake small", priceRwf: "300" },
  { id: 2, name: "Cake big", priceRwf: "500" },
  { id: 3, name: "Amandazi big", priceRwf: "500" },
  { id: 4, name: "Amandazi small", priceRwf: "200" },
  { id: 5, name: "Amandazi ipaki", priceRwf: null },
  { id: 6, name: "Sandwich", priceRwf: "1500" },
  { id: 7, name: "Paincoupe", priceRwf: "1500" },
  { id: 8, name: "Capati", priceRwf: "200" },
  { id: 9, name: "Isambusa", priceRwf: "700" }
];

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

  it("supports rows that expose a label instead of a name", () => {
    expect(toNameOptions([{ id: 11, label: "Plain" }])).toEqual([
      { value: "11", label: "Plain" }
    ]);
  });

  it("drops rows without a usable name instead of falling back to the id", () => {
    expect(toNameOptions([{ id: 42 }, { id: 1, name: "Ifarini" }])).toEqual([
      { value: "1", label: "Ifarini" }
    ]);
  });
});

describe("product options", () => {
  it("shows the owner's nine exact product names and no tiers", () => {
    const options = toProductOptions(ownerProducts);
    expect(options).toHaveLength(9);
    expect(options.map((option) => option.label).sort()).toEqual([
      "Amandazi big",
      "Amandazi ipaki",
      "Amandazi small",
      "Cake big",
      "Cake small",
      "Capati",
      "Isambusa",
      "Paincoupe",
      "Sandwich"
    ]);
    expect(options.every((option) => /^\d+$/.test(option.value))).toBe(true);
    const valuesByLabel = new Map(options.map((option) => [option.label, option.value]));
    expect(valuesByLabel.get("Cake small")).toBe("1");
    expect(valuesByLabel.get("Amandazi ipaki")).toBe("5");
    expect(options.some((option) => /tier|standard|large/i.test(option.label))).toBe(false);
  });

  it("drops products without a usable name", () => {
    expect(toProductOptions([{ id: 42, name: "  ", priceRwf: "10" }, { id: 1, name: "Isambusa", priceRwf: "700" }])).toEqual([
      { value: "1", label: "Isambusa" }
    ]);
  });
});

describe("product price display", () => {
  it("formats a known price as money", () => {
    expect(formatProductPrice("1500")).toBe("RWF 1,500");
  });

  it("shows missing instead of zero when no price is set", () => {
    expect(formatProductPrice(null)).toBe(copy.priceMissing);
    expect(formatProductPrice(undefined)).toBe(copy.priceMissing);
    expect(formatProductPrice("  ")).toBe(copy.priceMissing);
  });
});
