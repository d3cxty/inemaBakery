import { resolvePurchaseUnit, unitCost, type BaseUnit, type PurchaseUnitType } from "@inema/domain";
import Decimal from "decimal.js";
import { copy } from "./copy";
import { formatUnitCost } from "./format";

export type IngredientFormValues = {
  name: string;
  purchaseUnitType: PurchaseUnitType;
  size?: string;
  packetBase?: "g" | "ml" | "pc" | "fraction" | "flat";
  packetShare?: string;
  purchasePriceRwf?: string;
  lowStockThreshold?: string;
  startingStock?: string;
};

export type IngredientFormPreview = { conversion: string; cost: string };

export type StoredIngredient = {
  name: string;
  purchaseUnitType: PurchaseUnitType;
  baseUnit: BaseUnit;
  baseQtyPerPurchaseUnit: string;
  purchasePriceRwf?: string | null;
  lowStockThreshold?: string | null;
};

function formatBaseQuantity(value: Decimal): string {
  const [whole, fraction] = value.toFixed().split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

function optionalText(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function ingredientFormPreview(values: IngredientFormValues): IngredientFormPreview {
  let resolved;
  try {
    resolved = resolvePurchaseUnit(values.purchaseUnitType, {
      size: optionalText(values.size),
      packetBase: values.packetBase,
      packetShare: optionalText(values.packetShare)
    });
  } catch {
    return { conversion: copy.form.enterValidConversion, cost: copy.priceMissing };
  }

  const unit = copy.form.baseUnits[resolved.baseUnit];
  const conversion = copy.form.conversionLine
    .replace("{purchase}", copy.form.purchaseUnits[values.purchaseUnitType])
    .replace("{base}", formatBaseQuantity(resolved.baseQtyPerPurchaseUnit))
    .replace("{unit}", unit);
  const price = optionalText(values.purchasePriceRwf);
  let cost: string = copy.priceMissing;
  if (price !== undefined) {
    try {
      cost = copy.form.costPerBaseUnit
        .replace("{cost}", formatUnitCost(unitCost(price, resolved.baseQtyPerPurchaseUnit)))
        .replace("{unit}", unit);
    } catch {
      cost = copy.form.priceInvalid;
    }
  }
  return { conversion, cost };
}

export function toIngredientFormValues(row: StoredIngredient): IngredientFormValues {
  const quantity = new Decimal(row.baseQtyPerPurchaseUnit);
  const values: IngredientFormValues = { name: row.name, purchaseUnitType: row.purchaseUnitType };

  if (row.purchaseUnitType === "sack") values.size = quantity.dividedBy(1000).toString();
  if (row.purchaseUnitType === "carton" || row.purchaseUnitType === "tray") values.size = quantity.toString();
  if (row.purchaseUnitType === "packet") {
    values.packetBase = row.baseUnit === "gram" ? "g" : row.baseUnit === "piece" ? "pc" : row.baseUnit;
    if (quantity.lt(1)) values.packetShare = quantity.toString();
    else values.size = quantity.toString();
  }

  const price = optionalText(row.purchasePriceRwf);
  const threshold = optionalText(row.lowStockThreshold);
  if (price !== undefined) values.purchasePriceRwf = price;
  if (threshold !== undefined) values.lowStockThreshold = threshold;
  return values;
}
