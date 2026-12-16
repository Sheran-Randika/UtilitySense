import {
  DataSourceClass,
  HouseholdMember,
  Room,
  WaterActivity,
  WaterActivityCategory,
  WaterActivityHistory,
  WaterActivityLog,
} from "@/types/models";
import { addDaysIso, diffDays, parseIsoDateUTC } from "@/utils/dates";
import { roundCurrency } from "@/utils/formatters";

type WaterState = Omit<WaterActivity, "id" | "createdAt" | "updatedAt">;

/** Flow-based litres for a single use: L/min × minutes. */
export function litresPerUseFlow(flowLpm: number, minutes: number): number {
  if (flowLpm < 0 || minutes < 0)
    throw new Error("Flow rate and duration cannot be negative.");
  return flowLpm * minutes;
}

/** Litres  billing units (1 unit = 1 m³ = 1,000 L). */
export function litresToWaterUnits(litres: number): number {
  return litres / 1000;
}

export function resolveWaterStateOn(
  activity: WaterActivity,
  history: WaterActivityHistory[],
  dateIso: string,
): { state: WaterState; origin: "current" | "history" | "backfill" } {
  const own = history
    .filter((h) => h.waterActivityId === activity.id)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const match = own.find(
    (h) =>
      h.effectiveFrom <= dateIso && (!h.effectiveTo || dateIso < h.effectiveTo),
  );
  if (match) return { state: match.snapshotState, origin: "history" };
  if (!activity.effectiveFrom || dateIso >= activity.effectiveFrom)
    return { state: activity, origin: "current" };
  const earliest = own[0];
  return {
    state:
      earliest && dateIso < earliest.effectiveFrom
        ? earliest.snapshotState
        : activity,
    origin: "backfill",
  };
}

/** True when a tank-filling activity only re-supplies activities that are already modeled. */
export function isSupplyOnlyTankFill(
  state: Pick<WaterActivity, "category" | "tankFillRole">,
): boolean {
  return (
    state.category === "water_tank_filling" &&
    state.tankFillRole !== "independent_use"
  );
}

export function classifyWaterSource(
  state: WaterState,
  logged: boolean,
): DataSourceClass {
  if (logged) return "user_recorded_time";
  if (
    state.calculationMode === "measured_daily" ||
    state.flowSource === "measured"
  )
    return "appliance_measurement";
  if (state.flowSource === "preset_default") return "default_assumption";
  return "estimated_schedule";
}

function dayLitres(
  state: WaterState,
  dateIso: string,
  log?: WaterActivityLog,
): { litres: number; label: string; logged: boolean } {
  if (!state.isActive) return { litres: 0, label: "Inactive", logged: false };
  const qty =
    state.frequencyScope === "household_total"
      ? 1
      : Math.max(1, state.applicableQuantity);
  const scopeLabel =
    state.frequencyScope === "household_total"
      ? "household"
      : `${qty} people/units`;

  if (log) {
    if (log.litres !== undefined && log.litres >= 0)
      return { litres: log.litres, label: "Logged litres", logged: true };
    const uses = Math.max(0, log.uses ?? state.usesPerDay);
    if (state.calculationMode === "flow_based") {
      const mins = Math.max(0, log.minutesPerUse ?? state.minutesPerUse);
      // Logged uses are the household total for that day: no further quantity multiplication.
      return {
        litres: state.flowRateLpm * mins * uses,
        label: `Logged ${state.flowRateLpm} L/min × ${mins} min × ${uses} uses`,
        logged: true,
      };
    }
    return {
      litres: state.litresPerUse * uses,
      label: `Logged ${state.litresPerUse} L × ${uses} uses`,
      logged: true,
    };
  }

  const dow = parseIsoDateUTC(dateIso).getUTCDay();
  let f: number;
  if (state.specificDaysOfWeek && state.specificDaysOfWeek.length > 0)
    f = state.specificDaysOfWeek.includes(dow) ? 1 : 0;
  else f = Math.max(0, Math.min(7, state.operatingDaysPerWeek)) / 7;

  switch (state.calculationMode) {
    case "flow_based": {
      const l =
        f *
        Math.max(0, state.flowRateLpm) *
        Math.max(0, state.minutesPerUse) *
        Math.max(0, state.usesPerDay) *
        qty;
      return {
        litres: l,
        label: `${state.flowRateLpm} L/min × ${state.minutesPerUse} min × ${state.usesPerDay}/day × ${scopeLabel}`,
        logged: false,
      };
    }
    case "volume_based": {
      const l =
        f *
        Math.max(0, state.litresPerUse) *
        Math.max(0, state.usesPerDay) *
        qty;
      return {
        litres: l,
        label: `${state.litresPerUse} L/use × ${state.usesPerDay}/day × ${scopeLabel}`,
        logged: false,
      };
    }
    case "measured_daily": {
      const l = f * Math.max(0, state.measuredDailyLitres ?? 0);
      return {
        litres: l,
        label: `${state.measuredDailyLitres ?? 0} L/day measured`,
        logged: false,
      };
    }
  }
}

export interface DetailedWaterItem {
  activityId: string;
  name: string;
  category: WaterActivityCategory;
  roomId?: string;
  memberId?: string;
  fixtureName?: string;
  totalLitres: number;
  totalCubicMetres: number;
  dailyLitres: number;
  monthly30DayLitres: number;
  annualCubicMetres: number;
  loggedDays: number;
  backfilledDays: number;
  supplyOnly: boolean;
  primarySource: DataSourceClass;
  explanation: Array<{ label: string; days: number; litres: number }>;
  sharePercent: number;
  allocatedCost: number;
}

export interface HouseholdWaterResult {
  periodStart: string;
  periodEnd: string;
  totalDays: number;
  /** End-use litres (excludes supply-only tank filling) */
  totalLitres: number;
  totalCubicMetres: number;
  dailyAverageLitres: number;
  litresPerPersonPerDay: number;
  /** Litres of tank filling that were excluded because the tank supplies modeled activities */
  supplyOnlyLitres: number;
  items: DetailedWaterItem[];
  byRoom: Array<{
    roomId: string;
    roomName: string;
    litres: number;
    sharePercent: number;
  }>;
  byMember: Array<{
    memberId: string;
    memberName: string;
    litres: number;
    sharePercent: number;
  }>;
  byFixture: Array<{ fixture: string; litres: number; sharePercent: number }>;
  byCategory: Array<{
    category: WaterActivityCategory;
    litres: number;
    sharePercent: number;
  }>;
  sourceBreakdown: Partial<Record<DataSourceClass, number>>;
}

export function calculateHouseholdWater(params: {
  activities: WaterActivity[];
  rooms: Room[];
  members?: HouseholdMember[];
  occupantsCount: number;
  periodStart: string;
  periodEnd: string;
  history?: WaterActivityHistory[];
  logs?: WaterActivityLog[];
  usageChargeToAllocate?: number;
}): HouseholdWaterResult {
  const {
    activities,
    rooms,
    members = [],
    occupantsCount,
    periodStart,
    periodEnd,
    history = [],
    logs = [],
    usageChargeToAllocate = 0,
  } = params;
  const totalDays = Math.max(0, diffDays(periodStart, periodEnd));
  const sourceBreakdown: Partial<Record<DataSourceClass, number>> = {};

  const raw = activities.map((act) => {
    const logMap = new Map<string, WaterActivityLog>();
    for (const l of logs) {
      if (l.activityId !== act.id) continue;
      const prev = logMap.get(l.date);
      if (!prev || prev.updatedAt < l.updatedAt) logMap.set(l.date, l);
    }
    let litres = 0;
    let loggedDays = 0;
    let backfilledDays = 0;
    let supplyOnly = isSupplyOnlyTankFill(act);
    const lines = new Map<
      string,
      { label: string; days: number; litres: number }
    >();
    const srcAcc: Partial<Record<DataSourceClass, number>> = {};
    for (let i = 0; i < totalDays; i++) {
      const date = addDaysIso(periodStart, i);
      const { state, origin } = resolveWaterStateOn(act, history, date);
      if (origin === "backfill") backfilledDays++;
      supplyOnly = isSupplyOnlyTankFill(state);
      const log = logMap.get(date);
      const d = dayLitres(state, date, log);
      if (d.logged) loggedDays++;
      litres += d.litres;
      const src = classifyWaterSource(state, d.logged);
      srcAcc[src] = (srcAcc[src] ?? 0) + d.litres;
      const line = lines.get(d.label) ?? { label: d.label, days: 0, litres: 0 };
      line.days++;
      line.litres += d.litres;
      lines.set(d.label, line);
    }
    let primarySource: DataSourceClass = classifyWaterSource(act, false);
    let best = -1;
    for (const [k, v] of Object.entries(srcAcc))
      if ((v ?? 0) > best) {
        best = v ?? 0;
        primarySource = k as DataSourceClass;
      }
    if (!supplyOnly)
      for (const [k, v] of Object.entries(srcAcc))
        sourceBreakdown[k as DataSourceClass] =
          (sourceBreakdown[k as DataSourceClass] ?? 0) + (v ?? 0);
    const daily = totalDays > 0 ? litres / totalDays : 0;
    return {
      activityId: act.id,
      name: act.name,
      category: act.category,
      roomId: act.roomId,
      memberId: act.memberId,
      fixtureName: act.fixtureName,
      totalLitres: litres,
      totalCubicMetres: litres / 1000,
      dailyLitres: daily,
      monthly30DayLitres: daily * 30,
      annualCubicMetres: (daily * 365) / 1000,
      loggedDays,
      backfilledDays,
      supplyOnly,
      primarySource,
      explanation: [...lines.values()].filter(
        (l) => l.litres > 0 || lines.size === 1,
      ),
    };
  });

  const endUse = raw.filter((r) => !r.supplyOnly);
  const totalLitres = endUse.reduce((s, r) => s + r.totalLitres, 0);
  const supplyOnlyLitres = raw
    .filter((r) => r.supplyOnly)
    .reduce((s, r) => s + r.totalLitres, 0);
  const share = (l: number) => (totalLitres > 0 ? (l / totalLitres) * 100 : 0);

  const items: DetailedWaterItem[] = raw
    .map((r) => ({
      ...r,
      sharePercent: r.supplyOnly ? 0 : share(r.totalLitres),
      allocatedCost:
        r.supplyOnly || totalLitres <= 0
          ? 0
          : roundCurrency(
              (r.totalLitres / totalLitres) * usageChargeToAllocate,
            ),
    }))
    .sort((a, b) => b.totalLitres - a.totalLitres);

  const roomNames = new Map(rooms.map((r) => [r.id, r.name]));
  const memberNames = new Map(members.map((m) => [m.id, m.name]));
  const group = <K extends string>(keyFn: (i: DetailedWaterItem) => K) => {
    const acc = new Map<K, number>();
    for (const i of items)
      if (!i.supplyOnly)
        acc.set(keyFn(i), (acc.get(keyFn(i)) ?? 0) + i.totalLitres);
    return acc;
  };

  const byRoom = [
    ...group((i) =>
      i.roomId && roomNames.has(i.roomId) ? i.roomId : "unassigned",
    ).entries(),
  ]
    .map(([roomId, litres]) => ({
      roomId,
      roomName: roomId === "unassigned" ? "Unassigned" : roomNames.get(roomId)!,
      litres,
      sharePercent: share(litres),
    }))
    .sort((a, b) => b.litres - a.litres);
  const byMember = [
    ...group((i) =>
      i.memberId && memberNames.has(i.memberId) ? i.memberId : "shared",
    ).entries(),
  ]
    .map(([memberId, litres]) => ({
      memberId,
      memberName:
        memberId === "shared"
          ? "Shared / household"
          : memberNames.get(memberId)!,
      litres,
      sharePercent: share(litres),
    }))
    .sort((a, b) => b.litres - a.litres);
  const byFixture = [...group((i) => i.fixtureName?.trim() || i.name).entries()]
    .map(([fixture, litres]) => ({
      fixture,
      litres,
      sharePercent: share(litres),
    }))
    .sort((a, b) => b.litres - a.litres);
  const byCategory = [...group((i) => i.category).entries()]
    .map(([category, litres]) => ({
      category,
      litres,
      sharePercent: share(litres),
    }))
    .sort((a, b) => b.litres - a.litres);

  const daily = totalDays > 0 ? totalLitres / totalDays : 0;
  return {
    periodStart,
    periodEnd,
    totalDays,
    totalLitres,
    totalCubicMetres: totalLitres / 1000,
    dailyAverageLitres: daily,
    litresPerPersonPerDay: occupantsCount > 0 ? daily / occupantsCount : daily,
    supplyOnlyLitres,
    items,
    byRoom,
    byMember,
    byFixture,
    byCategory,
    sourceBreakdown,
  };
}
