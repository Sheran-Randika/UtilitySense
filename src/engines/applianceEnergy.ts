import {
  Appliance,
  ApplianceCategory,
  ApplianceHistory,
  ApplianceUsageLog,
  DataSourceClass,
  Room,
  TimeOfDayBand
} from "@/types/models";
import { addDaysIso, diffDays } from "@/utils/dates";
import { roundCurrency } from "@/utils/formatters";
import {
  BandShares,
  EMPTY_BANDS,
  TIME_BANDS,
  resolveBandShares,
  resolveScheduleForDate
} from "@/engines/schedule";

type ApplianceState = Omit<Appliance, "id" | "createdAt" | "updatedAt">;

export type StateOrigin = "current" | "history" | "backfill" | "not_installed";

/**
 * Resolve which recorded appliance specification applied on a date.
 * History snapshots cover [effectiveFrom, effectiveTo). Dates before the earliest record are
 * "backfilled" with the earliest known state and flagged, so reports can say the estimate
 * assumes the appliance was used the same way before it was registered.
 */
export function resolveApplianceStateOn(
  appliance: Appliance,
  history: ApplianceHistory[],
  dateIso: string
): { state: ApplianceState | null; origin: StateOrigin } {
  if (appliance.installationDate && dateIso < appliance.installationDate.slice(0, 10)) {
    return { state: null, origin: "not_installed" };
  }
  const own = history
    .filter((h) => h.applianceId === appliance.id)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const match = own.find(
    (h) => h.effectiveFrom <= dateIso && (!h.effectiveTo || dateIso < h.effectiveTo)
  );
  if (match) return { state: match.snapshotState, origin: "history" };
  if (!appliance.effectiveFrom || dateIso >= appliance.effectiveFrom) {
    return { state: appliance, origin: "current" };
  }
  const earliest = own[0];
  if (earliest && dateIso < earliest.effectiveFrom) {
    return { state: earliest.snapshotState, origin: "backfill" };
  }
  return { state: appliance, origin: "backfill" };
}

/** Classify the data source of a scheduled (non-logged) estimate. */
export function classifyApplianceEstimateSource(state: ApplianceState): DataSourceClass {
  switch (state.calculationMode) {
    case "measured_average":
    case "measured_daily":
      return "appliance_measurement";
    case "annual_label":
      return "energy_label";
    default:
      if (state.wattageSource === "measured") return "appliance_measurement";
      if (state.isPresetDefault || state.wattageSource === "preset_default") return "default_assumption";
      return "estimated_schedule";
  }
}

export interface ExplanationLine {
  label: string;
  days: number;
  kwh: number;
  source: DataSourceClass;
}

export interface DetailedApplianceResult {
  applianceId: string;
  name: string;
  category: ApplianceCategory;
  roomId?: string;
  quantity: number;
  calculationMode: Appliance["calculationMode"];
  ratedWatts: number;
  standbyWatts: number;
  totalDays: number;
  operatingDays: number;
  operatingHours: number;
  runningKwh: number;
  standbyKwh: number;
  totalKwh: number;
  /** Average kWh per operating hour (0 when no operating hours) */
  hourlyKwh: number;
  dailyKwh: number;
  weeklyKwh: number;
  monthly30DayKwh: number;
  annualKwh: number;
  bands: BandShares;
  bandSource: "user_schedule" | "assumed_profile" | "continuous" | "mixed";
  sourceBreakdown: Partial<Record<DataSourceClass, number>>;
  primarySource: DataSourceClass;
  loggedDays: number;
  backfilledDays: number;
  notInstalledDays: number;
  historyDays: number;
  explanation: ExplanationLine[];
}

interface DayResult {
  running: number;
  standby: number;
  activeFraction: number;
  hours: number;
  source: DataSourceClass;
  label: string;
  bandShares: BandShares;
  bandSource: "user_schedule" | "assumed_profile" | "continuous";
}

const fmt = (n: number, d = 2) => Number(n.toFixed(d)).toString();

function computeDay(state: ApplianceState, dateIso: string, log?: ApplianceUsageLog): DayResult {
  const zero: DayResult = {
    running: 0,
    standby: 0,
    activeFraction: 0,
    hours: 0,
    source: classifyApplianceEstimateSource(state),
    label: "Inactive",
    bandShares: EMPTY_BANDS(),
    bandSource: "assumed_profile"
  };
  if (!state.isActive || state.quantity <= 0) return zero;

  const qty = Math.max(0, state.quantity);
  const W = Math.max(0, state.ratedWatts);
  const avgW = Math.max(0, state.measuredAvgWatts ?? W);
  const sbW = Math.max(0, state.standbyWatts);
  const duty = Math.max(0, Math.min(1, Number.isFinite(state.schedule.dutyCycle) ? state.schedule.dutyCycle : 1));

  // 1. Directly measured kWh for the day replaces everything (already includes standby).
  if (log && log.kwh !== undefined && log.kwh >= 0) {
    const { shares, source } = resolveBandShares(state.schedule, state.category, log.hours ?? 0);
    return {
      running: log.kwh,
      standby: 0,
      activeFraction: log.kwh > 0 ? 1 : 0,
      hours: Math.max(0, log.hours ?? 0),
      source: "appliance_measurement",
      label: `Measured kWh logged (${log.source.replace("_", " ")})`,
      bandShares: shares,
      bandSource: source
    };
  }

  const sched = resolveScheduleForDate(state.schedule, dateIso);
  let hours = sched.hoursOnActiveDay;
  let f = sched.activeFraction;
  let source = classifyApplianceEstimateSource(state);
  let loggedPrefix = "";

  if (log && log.hours !== undefined && log.hours >= 0) {
    hours = Math.min(24, log.hours);
    f = hours > 0 || (log.cycles ?? 0) > 0 ? 1 : 0;
    if (source !== "appliance_measurement" && source !== "energy_label") source = "user_recorded_time";
    loggedPrefix = "Logged ";
  }

  let running = 0;
  let pluggedHours = hours;
  let label = "";

  switch (state.calculationMode) {
    case "rated_hours":
      running = (f * qty * W * hours) / 1000;
      label = `${loggedPrefix}${qty} × ${W} W × ${fmt(hours)} h ÷ 1000`;
      break;
    case "rated_duty_cycle":
      running = (f * qty * W * hours * duty) / 1000;
      label = `${loggedPrefix}${qty} × ${W} W × ${fmt(hours)} h × ${fmt(duty * 100, 1)}% duty ÷ 1000`;
      break;
    case "measured_average":
      // Measured average already includes compressor cycling: never apply duty cycle again.
      running = (f * qty * avgW * hours) / 1000;
      label = `${loggedPrefix}${qty} × ${avgW} W measured avg × ${fmt(hours)} h ÷ 1000`;
      break;
    case "per_cycle": {
      const kwhPerCycle = Math.max(0, state.kwhPerCycle ?? 0);
      if (log && log.cycles !== undefined) {
        running = qty * kwhPerCycle * Math.max(0, log.cycles);
        label = `Logged ${qty} × ${kwhPerCycle} kWh/cycle × ${log.cycles} cycles`;
        if (source !== "appliance_measurement") source = "user_recorded_time";
        f = log.cycles > 0 ? 1 : 0;
      } else {
        const cyclesPerWeek = Math.max(0, state.schedule.cyclesPerWeek ?? state.schedule.operatingDaysPerWeek);
        running = (qty * kwhPerCycle * cyclesPerWeek) / 7;
        label = `${qty} × ${kwhPerCycle} kWh/cycle × ${cyclesPerWeek}/7 cycles per day`;
        // Per-cycle appliances are plugged for the scheduled hours on every day (legacy behaviour).
        f = 1;
        pluggedHours = Math.max(0, Math.min(24, state.schedule.dailyOperatingHours));
      }
      break;
    }
    case "measured_daily": {
      const md = Math.max(0, state.measuredDailyKwh ?? 0);
      running = f * qty * md;
      label = `${qty} × ${md} kWh/day measured`;
      break;
    }
    case "annual_label": {
      const annual = Math.max(0, state.annualLabelKwh ?? 0);
      running = (qty * annual) / 365;
      label = `${qty} × ${annual} kWh/year label ÷ 365`;
      f = 1;
      pluggedHours = 24;
      hours = 24;
      break;
    }
  }

  let standbyHours = 0;
  if (
    sbW > 0 &&
    state.schedule.standbyMode !== "none" &&
    state.calculationMode !== "annual_label" &&
    state.calculationMode !== "measured_daily"
  ) {
    standbyHours = f * Math.max(0, 24 - pluggedHours);
    if (state.schedule.standbyMode === "all_non_operating") standbyHours += (1 - f) * 24;
  }
  const standby = (qty * sbW * standbyHours) / 1000;
  if (standby > 0) label += ` + standby ${qty} × ${sbW} W × ${fmt(standbyHours)} h`;

  const bandInfo = resolveBandShares(state.schedule, state.category, hours);
  return {
    running,
    standby,
    activeFraction: f,
    hours: f * hours,
    source,
    label: `${label} [${sched.rule}]`,
    bandShares: bandInfo.shares,
    bandSource: bandInfo.source
  };
}

/**
 * Calculate one appliance's consumption over [periodStart, periodEnd) day by day.
 * - Uses the appliance specification effective on each date (ApplianceHistory).
 * - Days with an actual usage log use the log instead of the schedule (no double counting).
 * - Standby hours are only the non-operating hours of each day.
 */
export function calculateApplianceEnergyDetailed(params: {
  appliance: Appliance;
  periodStart: string;
  periodEnd: string;
  history?: ApplianceHistory[];
  logs?: ApplianceUsageLog[];
}): DetailedApplianceResult {
  const { appliance, periodStart, periodEnd, history = [], logs = [] } = params;
  const totalDays = Math.max(0, diffDays(periodStart, periodEnd));

  const logByDate = new Map<string, ApplianceUsageLog>();
  for (const l of logs) {
    if (l.applianceId !== appliance.id) continue;
    // If two logs exist for one date, the later-updated one wins (never sum duplicates).
    const prev = logByDate.get(l.date);
    if (!prev || prev.updatedAt < l.updatedAt) logByDate.set(l.date, l);
  }

  let running = 0;
  let standby = 0;
  let operatingDays = 0;
  let operatingHours = 0;
  let loggedDays = 0;
  let backfilledDays = 0;
  let notInstalledDays = 0;
  let historyDays = 0;
  const bands = EMPTY_BANDS();
  const bandSources = new Set<string>();
  const sourceBreakdown: Partial<Record<DataSourceClass, number>> = {};
  const lines = new Map<string, ExplanationLine>();

  for (let i = 0; i < totalDays; i++) {
    const date = addDaysIso(periodStart, i);
    const { state, origin } = resolveApplianceStateOn(appliance, history, date);
    if (!state) {
      notInstalledDays++;
      continue;
    }
    if (origin === "backfill") backfilledDays++;
    if (origin === "history") historyDays++;
    const log = logByDate.get(date);
    if (log) loggedDays++;

    const day = computeDay(state, date, log);
    running += day.running;
    standby += day.standby;
    operatingDays += day.activeFraction;
    operatingHours += day.hours;

    const dayTotal = day.running + day.standby;
    sourceBreakdown[day.source] = (sourceBreakdown[day.source] ?? 0) + dayTotal;

    // Running energy by the band profile; standby spread evenly over the 24 h day.
    for (const b of TIME_BANDS) {
      bands[b.key] += day.running * day.bandShares[b.key] + day.standby * (b.hours / 24);
    }
    if (day.running > 0) bandSources.add(day.bandSource);

    const key = `${origin === "backfill" ? "Assumed same as first record: " : origin === "history" ? "Historical spec: " : ""}${day.label}`;
    const line = lines.get(key) ?? { label: key, days: 0, kwh: 0, source: day.source };
    line.days += 1;
    line.kwh += dayTotal;
    lines.set(key, line);
  }

  const totalKwh = running + standby;
  const dailyKwh = totalDays > 0 ? totalKwh / totalDays : 0;
  let primarySource: DataSourceClass = classifyApplianceEstimateSource(appliance);
  let best = -1;
  for (const [k, v] of Object.entries(sourceBreakdown)) {
    if ((v ?? 0) > best) {
      best = v ?? 0;
      primarySource = k as DataSourceClass;
    }
  }

  return {
    applianceId: appliance.id,
    name: appliance.name,
    category: appliance.category,
    roomId: appliance.roomId,
    quantity: appliance.quantity,
    calculationMode: appliance.calculationMode,
    ratedWatts: appliance.ratedWatts,
    standbyWatts: appliance.standbyWatts,
    totalDays,
    operatingDays,
    operatingHours,
    runningKwh: running,
    standbyKwh: standby,
    totalKwh,
    hourlyKwh: operatingHours > 0 ? running / operatingHours : 0,
    dailyKwh,
    weeklyKwh: dailyKwh * 7,
    monthly30DayKwh: dailyKwh * 30,
    annualKwh: dailyKwh * 365,
    bands,
    bandSource:
      bandSources.size === 1 ? ([...bandSources][0] as DetailedApplianceResult["bandSource"]) : bandSources.size === 0 ? "assumed_profile" : "mixed",
    sourceBreakdown,
    primarySource,
    loggedDays,
    backfilledDays,
    notInstalledDays,
    historyDays,
    explanation: [...lines.values()].sort((a, b) => b.kwh - a.kwh)
  };
}

export interface HouseholdElectricityItem extends DetailedApplianceResult {
  sharePercent: number;
  allocatedEnergyCost: number;
  marginalSavingsIfRemoved?: number;
}

export interface HouseholdElectricityResult {
  periodStart: string;
  periodEnd: string;
  totalDays: number;
  totalKwh: number;
  runningKwh: number;
  standbyKwh: number;
  dailyAverageKwh: number;
  items: HouseholdElectricityItem[];
  byRoom: Array<{ roomId: string; roomName: string; totalKwh: number; sharePercent: number; allocatedCost: number; applianceCount: number }>;
  byCategory: Array<{ category: ApplianceCategory; totalKwh: number; sharePercent: number; allocatedCost: number; count: number }>;
  bands: BandShares;
  sourceBreakdown: Partial<Record<DataSourceClass, number>>;
  backfilledKwh: number;
}

/**
 * Household-level electricity estimate for an exact period.
 * Pass ALL appliances (including currently inactive ones): history decides whether each was active.
 */
export function calculateHouseholdElectricity(params: {
  appliances: Appliance[];
  rooms: Room[];
  periodStart: string;
  periodEnd: string;
  history?: ApplianceHistory[];
  logs?: ApplianceUsageLog[];
  /** Energy charge to allocate proportionally (allocated cost is NOT the saving from removal) */
  energyChargeToAllocate?: number;
  marginalSavingsFn?: (baselineKwh: number, savedKwh: number) => number;
}): HouseholdElectricityResult {
  const { appliances, rooms, periodStart, periodEnd, history, logs, energyChargeToAllocate = 0, marginalSavingsFn } = params;
  const results = appliances.map((appliance) =>
    calculateApplianceEnergyDetailed({ appliance, periodStart, periodEnd, history, logs })
  );
  const totalDays = Math.max(0, diffDays(periodStart, periodEnd));
  const runningKwh = results.reduce((s, r) => s + r.runningKwh, 0);
  const standbyKwh = results.reduce((s, r) => s + r.standbyKwh, 0);
  const totalKwh = runningKwh + standbyKwh;

  const items: HouseholdElectricityItem[] = results
    .map((r) => ({
      ...r,
      sharePercent: totalKwh > 0 ? (r.totalKwh / totalKwh) * 100 : 0,
      allocatedEnergyCost: totalKwh > 0 ? roundCurrency((r.totalKwh / totalKwh) * energyChargeToAllocate) : 0,
      marginalSavingsIfRemoved:
        marginalSavingsFn && r.totalKwh > 0 ? roundCurrency(marginalSavingsFn(totalKwh, r.totalKwh)) : marginalSavingsFn ? 0 : undefined
    }))
    .sort((a, b) => b.totalKwh - a.totalKwh);

  const roomName = new Map(rooms.map((r) => [r.id, r.name]));
  const roomAcc = new Map<string, { roomId: string; roomName: string; totalKwh: number; allocatedCost: number; applianceCount: number }>();
  const catAcc = new Map<ApplianceCategory, { category: ApplianceCategory; totalKwh: number; allocatedCost: number; count: number }>();
  const bands = EMPTY_BANDS();
  const sourceBreakdown: Partial<Record<DataSourceClass, number>> = {};
  let backfilledKwh = 0;

  for (const it of items) {
    const rid = it.roomId && roomName.has(it.roomId) ? it.roomId : "unassigned";
    const room = roomAcc.get(rid) ?? { roomId: rid, roomName: rid === "unassigned" ? "Unassigned" : roomName.get(rid)!, totalKwh: 0, allocatedCost: 0, applianceCount: 0 };
    room.totalKwh += it.totalKwh;
    room.allocatedCost = roundCurrency(room.allocatedCost + it.allocatedEnergyCost);
    room.applianceCount += 1;
    roomAcc.set(rid, room);

    const cat = catAcc.get(it.category) ?? { category: it.category, totalKwh: 0, allocatedCost: 0, count: 0 };
    cat.totalKwh += it.totalKwh;
    cat.allocatedCost = roundCurrency(cat.allocatedCost + it.allocatedEnergyCost);
    cat.count += it.quantity;
    catAcc.set(it.category, cat);

    for (const b of TIME_BANDS) bands[b.key] += it.bands[b.key];
    for (const [k, v] of Object.entries(it.sourceBreakdown)) {
      const key = k as DataSourceClass;
      sourceBreakdown[key] = (sourceBreakdown[key] ?? 0) + (v ?? 0);
    }
    if (it.totalDays > 0) backfilledKwh += it.totalKwh * (it.backfilledDays / it.totalDays);
  }

  const share = (k: number) => (totalKwh > 0 ? (k / totalKwh) * 100 : 0);
  return {
    periodStart,
    periodEnd,
    totalDays,
    totalKwh,
    runningKwh,
    standbyKwh,
    dailyAverageKwh: totalDays > 0 ? totalKwh / totalDays : 0,
    items,
    byRoom: [...roomAcc.values()].map((r) => ({ ...r, sharePercent: share(r.totalKwh) })).sort((a, b) => b.totalKwh - a.totalKwh),
    byCategory: [...catAcc.values()].map((c) => ({ ...c, sharePercent: share(c.totalKwh) })).sort((a, b) => b.totalKwh - a.totalKwh),
    bands,
    sourceBreakdown,
    backfilledKwh
  };
}

/** The band with the most estimated energy, and the appliances expected to run in it. */
export function identifyPeakBand(result: HouseholdElectricityResult): {
  band: TimeOfDayBand;
  kwh: number;
  sharePercent: number;
  kwhPerHour: number;
  topAppliances: Array<{ applianceId: string; name: string; kwh: number }>;
} | null {
  if (result.totalKwh <= 0) return null;
  // Compare intensity (kWh per band hour), not raw totals, since bands differ in length.
  let bestBand = TIME_BANDS[0];
  let bestIntensity = -1;
  for (const b of TIME_BANDS) {
    const intensity = result.bands[b.key] / b.hours;
    if (intensity > bestIntensity) {
      bestIntensity = intensity;
      bestBand = b;
    }
  }
  const kwh = result.bands[bestBand.key];
  return {
    band: bestBand.key,
    kwh,
    sharePercent: (kwh / result.totalKwh) * 100,
    kwhPerHour: bestIntensity / Math.max(1, result.totalDays),
    topAppliances: result.items
      .map((i) => ({ applianceId: i.applianceId, name: i.name, kwh: i.bands[bestBand.key] }))
      .filter((i) => i.kwh > 0.01)
      .sort((a, b) => b.kwh - a.kwh)
      .slice(0, 5)
  };
}
