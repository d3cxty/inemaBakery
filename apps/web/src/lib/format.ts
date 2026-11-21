import Decimal from "decimal.js";

export function formatMoney(value: Decimal.Value, decimals = 0) {
  const amount = new Decimal(value);
  return `RWF ${amount.toDecimalPlaces(decimals).toNumber().toLocaleString("en-RW", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })}`;
}

export function formatUnitCost(value: Decimal.Value | null) {
  return value === null ? "price missing" : formatMoney(value, 4);
}

export function formatQuantity(value: Decimal.Value, unit: "g" | "ml" | "pc") {
  const amount = new Decimal(value);
  if (unit === "g" && amount.gte(1000)) return `${amount.dividedBy(1000).toDecimalPlaces(2).toString()} kg`;
  if (unit === "ml" && amount.gte(1000)) return `${amount.dividedBy(1000).toDecimalPlaces(2).toString()} L`;
  return `${amount.toDecimalPlaces(unit === "pc" ? 2 : 2).toString()} ${unit}`;
}

export function formatKigaliDate(value: string | Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kigali",
    weekday: "short",
    day: "2-digit",
    month: "short"
  }).format(new Date(value));
}
