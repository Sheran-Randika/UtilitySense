/**
 * Date & Timezone utilities defaulting to Asia/Colombo (+05:30).
 * Keeps calendar dates ISO YYYY-MM-DD without UTC off-by-one drift.
 */

export const DEFAULT_TIMEZONE = "Asia/Colombo";

export function toIsoDate(
  date: Date | string,
  timeZone = DEFAULT_TIMEZONE,
): string {
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return date;
  }
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) {
    return toIsoDate(new Date(), timeZone);
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${day}`;
}

export function todayIso(timeZone = DEFAULT_TIMEZONE): string {
  return toIsoDate(new Date(), timeZone);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function parseIsoDateUTC(isoDate: string): Date {
  const clean = isoDate.slice(0, 10);
  const [y, m, d] = clean.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function diffDays(startIso: string, endIso: string): number {
  const start = parseIsoDateUTC(startIso);
  const end = parseIsoDateUTC(endIso);
  const ms = end.getTime() - start.getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = parseIsoDateUTC(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return "-";
  const d = parseIsoDateUTC(isoDate);
  return new Intl.DateTimeFormat("en-LK", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(d);
}

export function countActiveDaysInRange(
  startIso: string,
  endIso: string,
  operatingDaysPerWeek: number,
  specificDaysOfWeek?: number[],
): number {
  const totalDays = Math.max(0, diffDays(startIso, endIso));
  if (totalDays === 0) return 0;

  if (specificDaysOfWeek && specificDaysOfWeek.length > 0) {
    let count = 0;
    const set = new Set(specificDaysOfWeek);
    for (let i = 0; i < totalDays; i++) {
      const d = parseIsoDateUTC(addDaysIso(startIso, i));
      if (set.has(d.getUTCDay())) count++;
    }
    return count;
  }

  const clampedDaysPerWeek = Math.max(0, Math.min(7, operatingDaysPerWeek));
  if (clampedDaysPerWeek === 7) return totalDays;
  return (totalDays * clampedDaysPerWeek) / 7;
}

export function getCurrentBillingWindow(
  billingCycleStartDay: number,
  referenceIso = todayIso(),
): {
  startDate: string;
  endDate: string;
  billingDays: number;
  elapsedDays: number;
  remainingDays: number;
} {
  const ref = parseIsoDateUTC(referenceIso);
  const dayOfMonth = ref.getUTCDate();
  const clampedStartDay = Math.max(1, Math.min(28, billingCycleStartDay || 1));

  let startYear = ref.getUTCFullYear();
  let startMonth = ref.getUTCMonth();

  if (dayOfMonth < clampedStartDay) {
    startMonth -= 1;
    if (startMonth < 0) {
      startMonth = 11;
      startYear -= 1;
    }
  }

  const start = new Date(Date.UTC(startYear, startMonth, clampedStartDay));
  let endYear = startYear;
  let endMonth = startMonth + 1;
  if (endMonth > 11) {
    endMonth = 0;
    endYear += 1;
  }
  const end = new Date(Date.UTC(endYear, endMonth, clampedStartDay));

  const startDate = start.toISOString().slice(0, 10);
  const endDate = end.toISOString().slice(0, 10);
  const billingDays = Math.max(1, diffDays(startDate, endDate));
  const elapsedDays = Math.max(
    1,
    Math.min(billingDays, diffDays(startDate, referenceIso) + 1),
  );
  const remainingDays = Math.max(0, billingDays - elapsedDays);

  return { startDate, endDate, billingDays, elapsedDays, remainingDays };
}
