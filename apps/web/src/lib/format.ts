import Decimal from "decimal.js";

export function formatMoney(value: Decimal.Value, decimals = 0) {
  const amount = new Decimal(value).toDecimalPlaces(decimals).toFixed(decimals);
  const [whole, fraction] = amount.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `RWF ${fraction === undefined ? grouped : `${grouped}.${fraction}`}`;
}

export function formatUnitCost(value: Decimal.Value | null) {
  return value === null ? "price missing" : formatMoney(value, 4);
}

export function formatQuantity(value: Decimal.Value, unit: "gram" | "piece" | "fraction" | "flat") {
  const amount = new Decimal(value);
  if (unit === "gram" && amount.gte(1000)) return `${amount.dividedBy(1000).toDecimalPlaces(2).toString()} kg`;
  return `${amount.toDecimalPlaces(2).toString()} ${unit}`;
}

export function formatKigaliDate(value: string | Date) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kigali",
    weekday: "short",
    day: "2-digit",
    month: "short"
  }).format(new Date(value));
}
