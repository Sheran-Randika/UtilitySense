import {
  ConsumptionSnapshot,
  Room,
  WaterActivity
} from "@/types/models";
import { countActiveDaysInRange, diffDays, nowIso } from "@/utils/dates";
import { generateId, roundCurrency } from "@/utils/formatters";

export interface WaterActivityConsumptionResult {
  activityId: string;
  name: string;
  category: WaterActivity["category"];
  roomId?: string;
  calculationMode: WaterActivity["calculationMode"];
  activeDays: number;
  totalDays: number;
  totalLitres: number;
  totalCubicMetres: number;
  dailyLitres: number;
  dailyCubicMetres: number;
  monthly30DayLitres: number;
  monthly30DayCubicMetres: number;
  annualCubicMetres: number;
  assumptionSummary: string;
}

export interface WaterInventorySummary {
  totalLitres: number;
  totalCubicMetres: number;
  dailyAverageLitres: number;
  dailyAverageCubicMetres: number;
  litresPerOccupantPerDay: number;
  items: Array<
    WaterActivityConsumptionResult & {
      sharePercent: number;
      allocatedCost: number;
    }
  >;
}

/**
 * Water flow calibration calculator:
 * Flow rate (L/min) = Container volume (L) × 60 ÷ Filling time (seconds)
 */
export function calculateWaterFlowRateLpm(
  containerVolumeLitres: number,
  fillTimeSeconds: number
): number {
  if (!Number.isFinite(containerVolumeLitres) || containerVolumeLitres < 0) {
    throw new Error("Container volume cannot be negative.");
  }
  if (!Number.isFinite(fillTimeSeconds) || fillTimeSeconds <= 0) {
    throw new Error("Filling time must be greater than zero seconds.");
  }
  return (containerVolumeLitres * 60) / fillTimeSeconds;
}

export function calculateWaterActivityConsumption(
  activity: WaterActivity,
  periodStart: string,
  periodEnd: string,
  explicitTotalDays?: number
): WaterActivityConsumptionResult {
  const totalDays =
    explicitTotalDays !== undefined
      ? Math.max(0, explicitTotalDays)
      : Math.max(0, diffDays(periodStart, periodEnd));

  if (!activity.isActive || totalDays === 0) {
    return {
      activityId: activity.id,
      name: activity.name,
      category: activity.category,
      roomId: activity.roomId,
      calculationMode: activity.calculationMode,
      activeDays: 0,
      totalDays,
      totalLitres: 0,
      totalCubicMetres: 0,
      dailyLitres: 0,
      dailyCubicMetres: 0,
      monthly30DayLitres: 0,
      monthly30DayCubicMetres: 0,
      annualCubicMetres: 0,
      assumptionSummary: activity.isActive ? "Zero period days" : "Activity inactive"
    };
  }

  const operatingDaysPerWeek = Math.max(0, Math.min(7, activity.operatingDaysPerWeek));
  const activeDays =
    explicitTotalDays !== undefined
      ? operatingDaysPerWeek === 7 && !activity.specificDaysOfWeek?.length
        ? totalDays
        : (totalDays * operatingDaysPerWeek) / 7
      : countActiveDaysInRange(
          periodStart,
          periodEnd,
          operatingDaysPerWeek,
          activity.specificDaysOfWeek
        );

  // Guard against multiplying household members twice when frequencyScope === "household_total"
  const effectiveQty =
    activity.frequencyScope === "household_total"
      ? 1
      : Math.max(1, activity.applicableQuantity);

  let totalLitres = 0;
  let assumptionSummary = "";

  switch (activity.calculationMode) {
    case "flow_based": {
      const flowRate = Math.max(0, activity.flowRateLpm);
      const mins = Math.max(0, activity.minutesPerUse);
      const uses = Math.max(0, activity.usesPerDay);
      totalLitres = flowRate * mins * uses * effectiveQty * activeDays;
      assumptionSummary = `${flowRate} L/min × ${mins} min × ${uses}/day × ${effectiveQty} ${activity.frequencyScope === "household_total" ? "(household)" : "ppl/units"} × ${activeDays.toFixed(1)} days`;
      break;
    }
    case "volume_based": {
      const litresPerUse = Math.max(0, activity.litresPerUse);
      const uses = Math.max(0, activity.usesPerDay);
      totalLitres = litresPerUse * uses * effectiveQty * activeDays;
      assumptionSummary = `${litresPerUse} L/use × ${uses}/day × ${effectiveQty} ${activity.frequencyScope === "household_total" ? "(household)" : "ppl/units"} × ${activeDays.toFixed(1)} days`;
      break;
    }
    case "measured_daily": {
      const dailyL = Math.max(0, activity.measuredDailyLitres ?? 0);
      totalLitres = dailyL * activeDays;
      assumptionSummary = `${dailyL} L/day measured × ${activeDays.toFixed(1)} days`;
      break;
    }
  }

  const totalCubicMetres = totalLitres / 1000;
  const dailyLitres = totalDays > 0 ? totalLitres / totalDays : 0;
  const dailyCubicMetres = dailyLitres / 1000;
  const monthly30DayLitres = dailyLitres * 30;
  const monthly30DayCubicMetres = monthly30DayLitres / 1000;
  const annualCubicMetres = dailyCubicMetres * 365;

  return {
    activityId: activity.id,
    name: activity.name,
    category: activity.category,
    roomId: activity.roomId,
    calculationMode: activity.calculationMode,
    activeDays,
    totalDays,
    totalLitres,
    totalCubicMetres,
    dailyLitres,
    dailyCubicMetres,
    monthly30DayLitres,
    monthly30DayCubicMetres,
    annualCubicMetres,
    assumptionSummary
  };
}

export function calculateWaterInventorySummary(
  activities: WaterActivity[],
  _rooms: Room[],
  occupantsCount: number,
  periodStart: string,
  periodEnd: string,
  totalAllocatedCostLkr = 0,
  explicitTotalDays?: number
): WaterInventorySummary {
  // Tank filling that only re-supplies modeled showers/taps is excluded to avoid double counting.
  const supplyOnlyIds = new Set(
    activities
      .filter((a) => a.category === "water_tank_filling" && a.tankFillRole !== "independent_use")
      .map((a) => a.id)
  );
  const results = activities
    .filter((act) => !supplyOnlyIds.has(act.id))
    .map((act) => calculateWaterActivityConsumption(act, periodStart, periodEnd, explicitTotalDays));

  const totalLitres = results.reduce((s, r) => s + r.totalLitres, 0);
  const totalCubicMetres = totalLitres / 1000;
  const totalDays =
    explicitTotalDays !== undefined
      ? Math.max(1, explicitTotalDays)
      : Math.max(1, diffDays(periodStart, periodEnd));
  const dailyAverageLitres = totalLitres / totalDays;
  const dailyAverageCubicMetres = totalCubicMetres / totalDays;
  const litresPerOccupantPerDay =
    occupantsCount > 0 ? dailyAverageLitres / occupantsCount : dailyAverageLitres;

  const items = results
    .map((r) => ({
      ...r,
      sharePercent: totalLitres > 0 ? (r.totalLitres / totalLitres) * 100 : 0,
      allocatedCost:
        totalLitres > 0 ? roundCurrency((r.totalLitres / totalLitres) * totalAllocatedCostLkr) : 0
    }))
    .sort((a, b) => b.totalLitres - a.totalLitres);

  return {
    totalLitres,
    totalCubicMetres,
    dailyAverageLitres,
    dailyAverageCubicMetres,
    litresPerOccupantPerDay,
    items
  };
}

export function buildWaterSnapshot(
  householdId: string,
  summary: WaterInventorySummary,
  periodStart: string,
  periodEnd: string,
  totalBillEstimateLkr: number,
  tariffVersionId?: string,
  finalized = true
): ConsumptionSnapshot {
  const ts = nowIso();
  return {
    id: generateId("snap"),
    householdId,
    utilityType: "water",
    periodStart,
    periodEnd,
    billingDays: Math.max(1, diffDays(periodStart, periodEnd)),
    estimatedUnits: summary.totalCubicMetres,
    estimatedCost: totalBillEstimateLkr,
    tariffVersionId,
    itemBreakdown: summary.items.map((i) => ({
      itemId: i.activityId,
      name: i.name,
      units: i.totalCubicMetres,
      allocatedCost: i.allocatedCost,
      sharePercent: i.sharePercent
    })),
    assumptionsNote: `Captured water inventory snapshot over ${periodStart} to ${periodEnd} as of ${ts.slice(0, 10)}.`,
    finalized,
    createdAt: ts,
    updatedAt: ts
  };
}
