import { describe, expect, it } from "vitest";
import { ingredientFormPreview, toIngredientFormValues } from "./ingredient-form";

describe("ingredientFormPreview", () => {
  it("converts a carton to piece and derives its cost per piece", () => {
    expect(ingredientFormPreview({
      name: "Eggs",
      purchaseUnitType: "carton",
      size: "30",
      purchasePriceRwf: "60000"
    })).toEqual({ conversion: "1 carton = 30 piece", cost: "RWF 2,000.0000 per piece" });
  });

  it("converts a packet share to its base unit and derives its cost per base unit", () => {
    expect(ingredientFormPreview({
      name: "Masala",
      purchaseUnitType: "packet",
      packetBase: "pc",
      packetShare: "0.1",
      purchasePriceRwf: "500"
    })).toEqual({ conversion: "1 packet = 0.1 piece", cost: "RWF 5,000.0000 per piece" });
  });

  it("derives the price per base unit for a kilogram purchase", () => {
    expect(ingredientFormPreview({
      name: "Flour",
      purchaseUnitType: "kg",
      purchasePriceRwf: "1275"
    })).toEqual({ conversion: "1 kg = 1,000 gram", cost: "RWF 1.2750 per gram" });
  });

  it("prompts for a valid price instead of crashing on non-numeric text", () => {
    expect(ingredientFormPreview({ name: "Flour", purchaseUnitType: "kg", purchasePriceRwf: "abc" })).toEqual({
      conversion: "1 kg = 1,000 gram",
      cost: "Enter the price you pay."
    });
  });

  it("shows the conversion prompt and a missing price when inputs are incomplete", () => {
    expect(ingredientFormPreview({ name: "Flour", purchaseUnitType: "sack", size: "0" })).toEqual({
      conversion: "Enter a valid size to see the conversion.",
      cost: "price missing"
    });
    expect(ingredientFormPreview({ name: "Flour", purchaseUnitType: "kg" })).toEqual({
      conversion: "1 kg = 1,000 gram",
      cost: "price missing"
    });
  });
});

describe("toIngredientFormValues", () => {
  it("turns a stored sack into editable size and price fields", () => {
    expect(toIngredientFormValues({
      name: "Flour",
      purchaseUnitType: "sack",
      baseUnit: "gram",
      baseQtyPerPurchaseUnit: "50000",
      purchasePriceRwf: "145000",
      lowStockThreshold: null
    })).toEqual({ name: "Flour", purchaseUnitType: "sack", size: "50", purchasePriceRwf: "145000" });
  });

  it("turns a stored fractional packet into a packet share editor", () => {
    expect(toIngredientFormValues({
      name: "Masala",
      purchaseUnitType: "packet",
      baseUnit: "piece",
      baseQtyPerPurchaseUnit: "0.1",
      purchasePriceRwf: null,
      lowStockThreshold: "1"
    })).toEqual({
      name: "Masala",
      purchaseUnitType: "packet",
      packetBase: "pc",
      packetShare: "0.1",
      lowStockThreshold: "1"
    });
  });
});
