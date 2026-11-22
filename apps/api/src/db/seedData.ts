import { Decimal } from "decimal.js";

export const seedProducts = ["Sandwich", "Chapati", "Pain Coupé", "Umundazi", "Isambusa", "Cake"];
export const goldenBatchTotals = ["9312.35", "4432.50", "11103.75", "24007.00", "6637.50", "10841.85"];
export const goldenRevenue = new Decimal("127500");
export const goldenCost = new Decimal("66334.95");

export const seedIngredients = [
  ["Ifarini", "kg", "1180", undefined, undefined], ["Amavuta", "kg", "3055", undefined, undefined], ["Umunyu", "packet", "350", "500", "g"],
  ["Umusemburo", "packet", "3425", "500", "g"], ["Baking Powder", "packet", "270", "90", "g"], ["Isukari", "kg", "2000", undefined, undefined],
  ["Inyama", "kg", "3000", undefined, undefined], ["Chipusi", "kg", "1400", undefined, undefined], ["Ibitunguru", "kg", "1000", undefined, undefined],
  ["Prestyl", "kg", "4400", undefined, undefined], ["Amagi", "piece", "200", undefined, undefined], ["Impupuro", "piece", "60", undefined, undefined],
  ["Igitunguru", "piece", "100", undefined, undefined], ["Tocco", "packet", "2000", undefined, "fraction", "0.10"], ["Beef Masala", "packet", "2000", undefined, "fraction", "0.10"]
] as const;

export const seedProductTiers = [
  ["Sandwich", "Standard", "1500"], ["Sandwich", "Large", "2000"],
  ["Chapati", "Standard", "200"],
  ["Pain Coupé", "Standard", "1500"], ["Pain Coupé", "Large", "2000"],
  ["Umundazi", "Standard", "200"], ["Umundazi", "Large", "500"],
  ["Isambusa", "Standard", "700"],
  ["Cake", "Standard", "300"], ["Cake", "Large", "500"]
] as const;

export const seedRecipes = [
  ["Sandwich", "Sandwich", "Umuriro", "800"],
  ["Chapati", "Chapati", "Gas", "500"],
  ["Pain Coupé", "Pain Coupé", "Umuriro", "800"],
  ["Umundazi", "Umundazi", "Umuriro", "1200"],
  ["Isambusa", "Isambusa", "Gas", "500"],
  ["Cake", "Cake", "Umuriro", "1200"]
] as const;

export type SeedRecipeItem = {
  recipeName: string;
  ingredientName: string;
  qtyBase: string;
  overrideUnitCostRwf?: string;
  note?: string;
};

export const seedRecipeItems: readonly SeedRecipeItem[] = [
  { recipeName: "Sandwich", ingredientName: "Ifarini", qtyBase: "4000", overrideUnitCostRwf: "1.32" },
  { recipeName: "Sandwich", ingredientName: "Amavuta", qtyBase: "270" },
  { recipeName: "Sandwich", ingredientName: "Umunyu", qtyBase: "40" },
  { recipeName: "Sandwich", ingredientName: "Umusemburo", qtyBase: "70" },
  { recipeName: "Sandwich", ingredientName: "Impupuro", qtyBase: "13" },
  { recipeName: "Sandwich", ingredientName: "Isukari", qtyBase: "560" },

  { recipeName: "Chapati", ingredientName: "Ifarini", qtyBase: "1500" },
  { recipeName: "Chapati", ingredientName: "Amavuta", qtyBase: "600" },
  { recipeName: "Chapati", ingredientName: "Baking Powder", qtyBase: "40" },
  { recipeName: "Chapati", ingredientName: "Umunyu", qtyBase: "30" },
  { recipeName: "Chapati", ingredientName: "Igitunguru", qtyBase: "1" },
  { recipeName: "Chapati", ingredientName: "Umusemburo", qtyBase: "10" },
  { recipeName: "Chapati", ingredientName: "Isukari", qtyBase: "10" },

  { recipeName: "Pain Coupé", ingredientName: "Ifarini", qtyBase: "5000", overrideUnitCostRwf: "1.32" },
  { recipeName: "Pain Coupé", ingredientName: "Amavuta", qtyBase: "350" },
  { recipeName: "Pain Coupé", ingredientName: "Umusemburo", qtyBase: "70" },
  { recipeName: "Pain Coupé", ingredientName: "Umunyu", qtyBase: "50" },
  { recipeName: "Pain Coupé", ingredientName: "Isukari", qtyBase: "700" },
  { recipeName: "Pain Coupé", ingredientName: "Impupuro", qtyBase: "12" },

  { recipeName: "Umundazi", ingredientName: "Ifarini", qtyBase: "6500" },
  { recipeName: "Umundazi", ingredientName: "Amavuta", qtyBase: "4000" },
  { recipeName: "Umundazi", ingredientName: "Umunyu", qtyBase: "20" },
  { recipeName: "Umundazi", ingredientName: "Isukari", qtyBase: "20", note: "First Isukari line" },
  { recipeName: "Umundazi", ingredientName: "Isukari", qtyBase: "800", note: "Second Isukari line" },
  { recipeName: "Umundazi", ingredientName: "Baking Powder", qtyBase: "130" },
  { recipeName: "Umundazi", ingredientName: "Chipusi", qtyBase: "330" },
  { recipeName: "Umundazi", ingredientName: "Umusemburo", qtyBase: "60" },

  { recipeName: "Isambusa", ingredientName: "Amagi", qtyBase: "20" },
  { recipeName: "Isambusa", ingredientName: "Inyama", qtyBase: "200" },
  { recipeName: "Isambusa", ingredientName: "Umunyu", qtyBase: "60" },
  { recipeName: "Isambusa", ingredientName: "Ifarini", qtyBase: "500" },
  { recipeName: "Isambusa", ingredientName: "Ibitunguru", qtyBase: "200" },
  { recipeName: "Isambusa", ingredientName: "Tocco", qtyBase: "0.1" },
  { recipeName: "Isambusa", ingredientName: "Beef Masala", qtyBase: "0.1" },
  { recipeName: "Isambusa", ingredientName: "Amavuta", qtyBase: "100" },

  { recipeName: "Cake", ingredientName: "Ifarini", qtyBase: "1600" },
  { recipeName: "Cake", ingredientName: "Prestyl", qtyBase: "750" },
  { recipeName: "Cake", ingredientName: "Amagi", qtyBase: "10" },
  { recipeName: "Cake", ingredientName: "Amavuta", qtyBase: "70" },
  { recipeName: "Cake", ingredientName: "Isukari", qtyBase: "1000" },
  { recipeName: "Cake", ingredientName: "Baking Powder", qtyBase: "80" }
];

export const seedRecipeYields = [
  ["Sandwich", "Standard", 13],
  ["Chapati", "Standard", 45],
  ["Pain Coupé", "Standard", 12],
  ["Umundazi", "Standard", 85], ["Umundazi", "Large", 40],
  ["Isambusa", "Standard", 20],
  ["Cake", "Standard", 30], ["Cake", "Large", 30]
] as const;
