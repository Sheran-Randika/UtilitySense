import {
  ApplianceCategory,
  ApplianceUsageSchedule,
  TimeOfDayBand
} from "@/types/models";
import { parseIsoDateUTC } from "@/utils/dates";

/**
 * Time-of-day bands (local time). Lengths sum to 24 h.
 *  morning   06:00–12:00 (6 h)
 *  afternoon 12:00–18:00 (6 h)
 *  evening   18:00–22:00 (4 h)  ← overlaps the CEB/LECO peak window 18:30–22:30
 *  night     22:00–06:00 (8 h)
 */
export const TIME_BANDS: Array<{ key: TimeOfDayBand; label: string; range: string; hours: number }> = [
  { key: "morning", label: "Morning", range: "06:00–12:00", hours: 6 },
  { key: "afternoon", label: "Afternoon", range: "12:00–18:00", hours: 6 },
  { key: "evening", label: "Evening", range: "18:00–22:00", hours: 4 },
  { key: "night", label: "Night", range: "22:00–06:00", hours: 8 }
];

export type BandShares = Record<TimeOfDayBand, number>;

export const EMPTY_BANDS = (): BandShares => ({ morning: 0, afternoon: 0, evening: 0, night: 0 });

const EVEN_24H: BandShares = { morning: 6 / 24, afternoon: 6 / 24, evening: 4 / 24, night: 8 / 24 };

/**
 * Assumed typical usage profile by category. These are generic assumptions (not measured)
 * and are always labelled "assumed profile" wherever they are displayed.
 */
const CATEGORY_PROFILES: Partial<Record<ApplianceCategory, BandShares>> = {
  led_bulb: { morning: 0.05, afternoon: 0.0, evening: 0.65, night: 0.3 },
  cfl_bulb: { morning: 0.05, afternoon: 0.0, evening: 0.65, night: 0.3 },
  incandescent_bulb: { morning: 0.05, afternoon: 0.0, evening: 0.65, night: 0.3 },
  ceiling_fan: { morning: 0.15, afternoon: 0.25, evening: 0.2, night: 0.4 },
  pedestal_fan: { morning: 0.15, afternoon: 0.25, evening: 0.2, night: 0.4 },
  air_conditioner: { morning: 0.0, afternoon: 0.15, evening: 0.25, night: 0.6 },
  television: { morning: 0.1, afternoon: 0.2, evening: 0.6, night: 0.1 },
  desktop_computer: { morning: 0.35, afternoon: 0.4, evening: 0.2, night: 0.05 },
  laptop: { morning: 0.35, afternoon: 0.4, evening: 0.2, night: 0.05 },
  monitor: { morning: 0.35, afternoon: 0.4, evening: 0.2, night: 0.05 },
  rice_cooker: { morning: 0.5, afternoon: 0.2, evening: 0.3, night: 0 },
  electric_kettle: { morning: 0.5, afternoon: 0.2, evening: 0.3, night: 0 },
  microwave_oven: { morning: 0.3, afternoon: 0.3, evening: 0.4, night: 0 },
  electric_oven: { morning: 0.2, afternoon: 0.3, evening: 0.5, night: 0 },
  induction_cooker: { morning: 0.4, afternoon: 0.25, evening: 0.35, night: 0 },
  iron: { morning: 0.7, afternoon: 0.1, evening: 0.2, night: 0 },
  washing_machine: { morning: 0.6, afternoon: 0.3, evening: 0.1, night: 0 },
  water_pump: { morning: 0.55, afternoon: 0.2, evening: 0.25, night: 0 },
  water_heater: { morning: 0.6, afternoon: 0.05, evening: 0.35, night: 0 },
  phone_charger: { morning: 0.05, afternoon: 0.1, evening: 0.25, night: 0.6 },
  ev_charger: { morning: 0, afternoon: 0, evening: 0.1, night: 0.9 },
  cctv_system: EVEN_24H,
  router: EVEN_24H,
  refrigerator: EVEN_24H,
  freezer: EVEN_24H
};

function isWeekend(dow: number): boolean {
  return dow === 0 || dow === 6;
}

function monthOf(dateIso: string): number {
  return Number(dateIso.slice(5, 7));
}

/**
 * Resolve the scheduled operating hours and the probability-weighted "active fraction" for a date.
 *
 * Precedence (highest first):
 *  1. Temporary change covering the date
 *  2. Seasonal rule matching the month
 *  3. Pattern (per_day / weekday_weekend / uniform)
 *
 * For the legacy uniform pattern with operatingDaysPerWeek < 7 and no specific days, the date
 * is treated as active with probability operatingDaysPerWeek / 7 (expected value), which keeps
 * totals identical to the previous engine.
 */
export function resolveScheduleForDate(
  schedule: ApplianceUsageSchedule,
  dateIso: string
): { hoursOnActiveDay: number; activeFraction: number; rule: string } {
  const clampH = (h: number | undefined) => Math.max(0, Math.min(24, Number.isFinite(h) ? (h as number) : 0));
  const dow = parseIsoDateUTC(dateIso).getUTCDay();

  const temp = (schedule.temporaryChanges ?? []).find(
    (t) => t.startDate <= dateIso && dateIso <= t.endDate
  );
  if (temp) {
    const h = clampH(temp.dailyHours);
    return { hoursOnActiveDay: h, activeFraction: h > 0 ? 1 : 0, rule: `temporary:${temp.label}` };
  }

  const seasonal = (schedule.seasonalRules ?? []).find((r) => r.months.includes(monthOf(dateIso)));
  if (seasonal) {
    const h = clampH(seasonal.dailyHours);
    return { hoursOnActiveDay: h, activeFraction: h > 0 ? 1 : 0, rule: `seasonal:${seasonal.label}` };
  }

  const pattern = schedule.pattern ?? "uniform";
  if (pattern === "per_day" && schedule.perDayHours && schedule.perDayHours.length === 7) {
    const h = clampH(schedule.perDayHours[dow]);
    return { hoursOnActiveDay: h, activeFraction: h > 0 ? 1 : 0, rule: "per_day" };
  }
  if (pattern === "weekday_weekend") {
    const h = clampH(isWeekend(dow) ? schedule.weekendHours : schedule.weekdayHours);
    return { hoursOnActiveDay: h, activeFraction: h > 0 ? 1 : 0, rule: isWeekend(dow) ? "weekend" : "weekday" };
  }

  const hours = clampH(schedule.dailyOperatingHours);
  if (schedule.specificDaysOfWeek && schedule.specificDaysOfWeek.length > 0) {
    const on = schedule.specificDaysOfWeek.includes(dow);
    return { hoursOnActiveDay: hours, activeFraction: on ? 1 : 0, rule: "specific_days" };
  }
  const opd = Math.max(0, Math.min(7, schedule.operatingDaysPerWeek));
  return { hoursOnActiveDay: hours, activeFraction: opd / 7, rule: "uniform" };
}

/**
 * Return normalized running-energy shares per band for an appliance on an operating day,
 * and whether they come from the user's schedule or an assumed category profile.
 */
export function resolveBandShares(
  schedule: ApplianceUsageSchedule,
  category: ApplianceCategory,
  hoursOnActiveDay: number
): { shares: BandShares; source: "user_schedule" | "assumed_profile" | "continuous" } {
  const tod = schedule.timeOfDayHours;
  if (tod) {
    const total = (tod.morning ?? 0) + (tod.afternoon ?? 0) + (tod.evening ?? 0) + (tod.night ?? 0);
    if (total > 0) {
      return {
        shares: {
          morning: (tod.morning ?? 0) / total,
          afternoon: (tod.afternoon ?? 0) / total,
          evening: (tod.evening ?? 0) / total,
          night: (tod.night ?? 0) / total
        },
        source: "user_schedule"
      };
    }
  }
  if (hoursOnActiveDay >= 23.5) {
    return { shares: { ...EVEN_24H }, source: "continuous" };
  }
  return { shares: { ...(CATEGORY_PROFILES[category] ?? EVEN_24H) }, source: "assumed_profile" };
}

/** Typical weekly operating hours implied by a schedule for one reference week (no temp/seasonal rules). */
export function weeklyScheduledHours(schedule: ApplianceUsageSchedule): number {
  const pattern = schedule.pattern ?? "uniform";
  if (pattern === "per_day" && schedule.perDayHours?.length === 7) {
    return schedule.perDayHours.reduce((s, h) => s + Math.max(0, Math.min(24, h || 0)), 0);
  }
  if (pattern === "weekday_weekend") {
    return 5 * Math.max(0, schedule.weekdayHours ?? 0) + 2 * Math.max(0, schedule.weekendHours ?? 0);
  }
  const days = schedule.specificDaysOfWeek?.length
    ? schedule.specificDaysOfWeek.length
    : Math.max(0, Math.min(7, schedule.operatingDaysPerWeek));
  return days * Math.max(0, Math.min(24, schedule.dailyOperatingHours));
}

/** Human description of a schedule, e.g. "Mon–Fri 8 h, Sat–Sun 12 h". */
export function describeSchedule(schedule: ApplianceUsageSchedule): string {
  const pattern = schedule.pattern ?? "uniform";
  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  let base: string;
  if (pattern === "per_day" && schedule.perDayHours?.length === 7) {
    base = schedule.perDayHours.map((h, i) => `${DOW[i]} ${h}h`).join(", ");
  } else if (pattern === "weekday_weekend") {
    base = `Mon–Fri ${schedule.weekdayHours ?? 0} h, Sat–Sun ${schedule.weekendHours ?? 0} h`;
  } else if (schedule.specificDaysOfWeek?.length) {
    base = `${schedule.dailyOperatingHours} h on ${schedule.specificDaysOfWeek.map((d) => DOW[d]).join("/")}`;
  } else {
    base = `${schedule.dailyOperatingHours} h/day, ${schedule.operatingDaysPerWeek} days/week`;
  }
  const extras: string[] = [];
  if (schedule.seasonalRules?.length) extras.push(`${schedule.seasonalRules.length} seasonal rule(s)`);
  if (schedule.temporaryChanges?.length) extras.push(`${schedule.temporaryChanges.length} temporary change(s)`);
  return extras.length ? `${base} · ${extras.join(", ")}` : base;
}
