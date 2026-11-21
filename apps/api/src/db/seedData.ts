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
  ["Igitunguru", "piece", "100", undefined, undefined], ["Tocco", "packet", "2000", "1", "pc"], ["Beef Masala", "packet", "2000", "1", "pc"]
] as const;
