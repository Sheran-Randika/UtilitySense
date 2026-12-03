import { CurrencyCode } from "@/types/models";

const CURRENCY_PREFIX: Record<CurrencyCode, string> = {
  LKR: "Rs.",
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹"
};

export function formatCurrency(
  amount: number | undefined | null,
  currency: CurrencyCode = "LKR",
  fractionDigits = 2
): string {
  const safe = Number.isFinite(amount) ? (amount as number) : 0;
  const prefix = CURRENCY_PREFIX[currency] ?? "Rs.";
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits
  }).format(Math.abs(safe));
  return safe < 0 ? `-${prefix} ${formatted}` : `${prefix} ${formatted}`;
}

export function formatNumber(value: number | undefined | null, decimals = 2): string {
  const safe = Number.isFinite(value) ? (value as number) : 0;
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(safe);
}

export function formatUnits(value: number, utilityType: "electricity" | "water"): string {
  if (utilityType === "electricity") {
    return `${formatNumber(value, 2)} kWh`;
  }
  return `${formatNumber(value, 2)} m³`;
}

export function formatLitres(litres: number): string {
  if (litres >= 1000) {
    return `${formatNumber(litres, 0)} L (${formatNumber(litres / 1000, 2)} m³)`;
  }
  return `${formatNumber(litres, 0)} L`;
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function generateId(prefix = "id"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}
