import {
  Appliance,
  ConsumptionSnapshot,
  Room
} from "@/types/models";
import { countActiveDaysInRange, diffDays, nowIso } from "@/utils/dates";
import { generateId, roundCurrency } from "@/utils/formatters";
import { calculateApplianceEnergyDetailed } from "@/engines/applianceEnergy";
import { describeSchedule } from "@/engines/schedule";

export interface ApplianceConsumptionResult {
  applianceId: string;
  name: string;
  category: Appliance["category"];
  roomId?: string;
  quantity: number;
  calculationMode: Appliance["calculationMode"];
  activeDays: number;
  totalDays: number;
  runningKwh: number;
  standbyKwh: number;
  totalPeriodKwh: number;
  dailyKwh: number;
  weeklyKwh: number;
  monthly30DayKwh: number;
  annualKwh: number;
  standbyHoursInPeriod: number;
  assumptionSummary: string;
}

export interface InventoryConsumptionSummary {
  totalRunningKwh: number;
  totalStandbyKwh: number;
  totalPeriodKwh: number;
  dailyAverageKwh: number;
  items: Array<
    ApplianceConsumptionResult & {
      sharePercent: number;
      allocatedEnergyCost: number;
      marginalSavingsIfRemoved?: number;
    }
  >;
  byRoom: Array<{
    roomId: string;
    roomName: string;
    totalKwh: number;
    sharePercent: number;
    allocatedCost: number;
    applianceCount: number;
  }>;
}

export function clampDutyCycle(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value));
}

export function calculateApplianceConsumption(
  appliance: Appliance,
  periodStart: string,
  periodEnd: string,
  explicitTotalDays?: number
): ApplianceConsumptionResult {
  const totalDays =
    explicitTotalDays !== undefined
      ? Math.max(0, explicitTotalDays)
      : Math.max(0, diffDays(periodStart, periodEnd));

  // Calendar-accurate path: delegate to the day-by-day engine so weekday/weekend, per-day,
  // seasonal and temporary schedules are honoured on the actual dates of the period.
  if (explicitTotalDays === undefined && appliance.isActive && appliance.quantity > 0 && totalDays > 0) {
    const detailed = calculateApplianceEnergyDetailed({
      appliance: { ...appliance, effectiveFrom: "", installationDate: undefined },
      periodStart,
      periodEnd
    });
    const sbW = Math.max(0, appliance.standbyWatts);
    return {
      applianceId: appliance.id,
      name: appliance.name,
      category: appliance.category,
      roomId: appliance.roomId,
      quantity: appliance.quantity,
      calculationMode: appliance.calculationMode,
      activeDays: detailed.operatingDays,
      totalDays,
      runningKwh: detailed.runningKwh,
      standbyKwh: detailed.standbyKwh,
      totalPeriodKwh: detailed.totalKwh,
      dailyKwh: detailed.dailyKwh,
      weeklyKwh: detailed.weeklyKwh,
      monthly30DayKwh: detailed.monthly30DayKwh,
      annualKwh: detailed.annualKwh,
      standbyHoursInPeriod: sbW > 0 ? (detailed.standbyKwh * 1000) / (appliance.quantity * sbW) : 0,
      assumptionSummary: `${describeSchedule(appliance.schedule)} · ${detailed.explanation[0]?.label ?? ""}`
    };
  }

  if (!appliance.isActive || totalDays === 0 || appliance.quantity <= 0) {
    return {
      applianceId: appliance.id,
      name: appliance.name,
      category: appliance.category,
      roomId: appliance.roomId,
      quantity: Math.max(0, appliance.quantity),
      calculationMode: appliance.calculationMode,
      activeDays: 0,
      totalDays,
      runningKwh: 0,
      standbyKwh: 0,
      totalPeriodKwh: 0,
      dailyKwh: 0,
      weeklyKwh: 0,
      monthly30DayKwh: 0,
      annualKwh: 0,
      standbyHoursInPeriod: 0,
      assumptionSummary: appliance.isActive ? "Zero period days" : "Appliance inactive"
    };
  }

  const qty = Math.max(0, appliance.quantity);
  const ratedWatts = Math.max(0, appliance.ratedWatts);
  const measuredAvgWatts = Math.max(0, appliance.measuredAvgWatts ?? ratedWatts);
  const standbyWatts = Math.max(0, appliance.standbyWatts);
  const dailyHours = Math.max(0, Math.min(24, appliance.schedule.dailyOperatingHours));
  const dutyCycle = clampDutyCycle(appliance.schedule.dutyCycle);
  const operatingDaysPerWeek = Math.max(0, Math.min(7, appliance.schedule.operatingDaysPerWeek));

  const activeDays =
    explicitTotalDays !== undefined
      ? operatingDaysPerWeek === 7 && !appliance.schedule.specificDaysOfWeek?.length
        ? totalDays
        : (totalDays * operatingDaysPerWeek) / 7
      : countActiveDaysInRange(
          periodStart,
          periodEnd,
          operatingDaysPerWeek,
          appliance.schedule.specificDaysOfWeek
        );

  const inactiveDays = Math.max(0, totalDays - activeDays);

  let runningKwh = 0;
  let effectivePluggedOperatingHoursPerActiveDay = dailyHours;
  let assumptionSummary = "";

  switch (appliance.calculationMode) {
    case "rated_hours": {
      // Do NOT apply dutyCycle here; rated_hours assumes full-power effective hours.
      runningKwh = (qty * ratedWatts * dailyHours * activeDays) / 1000;
      assumptionSummary = `${qty} × ${ratedWatts}W × ${dailyHours}h/day × ${activeDays.toFixed(1)} active days ÷ 1000`;
      break;
    }
    case "rated_duty_cycle": {
      runningKwh = (qty * ratedWatts * dailyHours * dutyCycle * activeDays) / 1000;
      assumptionSummary = `${qty} × ${ratedWatts}W × ${dailyHours}h/day × ${(dutyCycle * 100).toFixed(1)}% duty cycle × ${activeDays.toFixed(1)} days ÷ 1000`;
      break;
    }
    case "measured_average": {
      // Measured average power already incorporates duty cycle; never apply dutyCycle twice.
      runningKwh = (qty * measuredAvgWatts * dailyHours * activeDays) / 1000;
      assumptionSummary = `${qty} × ${measuredAvgWatts}W measured avg × ${dailyHours}h/day × ${activeDays.toFixed(1)} days ÷ 1000`;
      break;
    }
    case "per_cycle": {
      const cyclesPerWeek = Math.max(
        0,
        appliance.schedule.cyclesPerWeek ?? operatingDaysPerWeek
      );
      const totalCycles = (cyclesPerWeek * totalDays) / 7;
      const kwhPerCycle = Math.max(0, appliance.kwhPerCycle ?? 0);
      runningKwh = qty * kwhPerCycle * totalCycles;
      effectivePluggedOperatingHoursPerActiveDay = Math.min(24, Math.max(0, dailyHours));
      assumptionSummary = `${qty} × ${kwhPerCycle} kWh/cycle × ${totalCycles.toFixed(1)} cycles`;
      break;
    }
    case "measured_daily": {
      const measuredDaily = Math.max(0, appliance.measuredDailyKwh ?? 0);
      runningKwh = qty * measuredDaily * activeDays;
      assumptionSummary = `${qty} × ${measuredDaily} kWh/day measured × ${activeDays.toFixed(1)} days`;
      break;
    }
    case "annual_label": {
      const annualLabel = Math.max(0, appliance.annualLabelKwh ?? 0);
      runningKwh = (qty * annualLabel * totalDays) / 365;
      effectivePluggedOperatingHoursPerActiveDay = 24;
      assumptionSummary = `${qty} × ${annualLabel} kWh/year label × (${totalDays} ÷ 365)`;
      break;
    }
  }

  // Standby calculation: never double-count active operating hours
  let standbyHoursInPeriod = 0;
  if (
    standbyWatts > 0 &&
    appliance.schedule.standbyMode !== "none" &&
    appliance.calculationMode !== "annual_label" &&
    appliance.calculationMode !== "measured_daily"
  ) {
    const offHoursOnActiveDay = Math.max(0, 24 - effectivePluggedOperatingHoursPerActiveDay);
    standbyHoursInPeriod = activeDays * offHoursOnActiveDay;
    if (appliance.schedule.standbyMode === "all_non_operating") {
      standbyHoursInPeriod += inactiveDays * 24;
    }
  }

  const standbyKwh = (qty * standbyWatts * standbyHoursInPeriod) / 1000;
  const totalPeriodKwh = runningKwh + standbyKwh;
  const dailyKwh = totalDays > 0 ? totalPeriodKwh / totalDays : 0;
  const weeklyKwh = dailyKwh * 7;
  const monthly30DayKwh = dailyKwh * 30;
  const annualKwh = dailyKwh * 365;

  return {
    applianceId: appliance.id,
    name: appliance.name,
    category: appliance.category,
    roomId: appliance.roomId,
    quantity: qty,
    calculationMode: appliance.calculationMode,
    activeDays,
    totalDays,
    runningKwh,
    standbyKwh,
    totalPeriodKwh,
    dailyKwh,
    weeklyKwh,
    monthly30DayKwh,
    annualKwh,
    standbyHoursInPeriod,
    assumptionSummary
  };
}

export function calculateInventoryConsumptionSummary(
  appliances: Appliance[],
  rooms: Room[],
  periodStart: string,
  periodEnd: string,
  totalAllocatedEnergyCostLkr = 0,
  explicitTotalDays?: number,
  marginalSavingsFn?: (baselineKwh: number, savedKwh: number) => number
): InventoryConsumptionSummary {
  const results = appliances.map((a) =>
    calculateApplianceConsumption(a, periodStart, periodEnd, explicitTotalDays)
  );

  const totalRunningKwh = results.reduce((sum, r) => sum + r.runningKwh, 0);
  const totalStandbyKwh = results.reduce((sum, r) => sum + r.standbyKwh, 0);
  const totalPeriodKwh = totalRunningKwh + totalStandbyKwh;
  const totalDays =
    explicitTotalDays !== undefined
      ? Math.max(1, explicitTotalDays)
      : Math.max(1, diffDays(periodStart, periodEnd));
  const dailyAverageKwh = totalPeriodKwh / totalDays;

  const items = results
    .map((r) => {
      const sharePercent = totalPeriodKwh > 0 ? (r.totalPeriodKwh / totalPeriodKwh) * 100 : 0;
      const allocatedEnergyCost =
        totalPeriodKwh > 0
          ? roundCurrency((r.totalPeriodKwh / totalPeriodKwh) * totalAllocatedEnergyCostLkr)
          : 0;
      const marginalSavingsIfRemoved = marginalSavingsFn
        ? roundCurrency(marginalSavingsFn(totalPeriodKwh, r.totalPeriodKwh))
        : undefined;
      return {
        ...r,
        sharePercent,
        allocatedEnergyCost,
        marginalSavingsIfRemoved
      };
    })
    .sort((a, b) => b.totalPeriodKwh - a.totalPeriodKwh);

  const roomLookup = new Map(rooms.map((rm) => [rm.id, rm.name]));
  const roomAcc = new Map<
    string,
    { roomId: string; roomName: string; totalKwh: number; allocatedCost: number; applianceCount: number }
  >();

  for (const item of items) {
    const rmId = item.roomId || "unassigned";
    const rmName = item.roomId ? roomLookup.get(item.roomId) ?? "Other Room" : "Unassigned";
    const existing = roomAcc.get(rmId) ?? {
      roomId: rmId,
      roomName: rmName,
      totalKwh: 0,
      allocatedCost: 0,
      applianceCount: 0
    };
    existing.totalKwh += item.totalPeriodKwh;
    existing.allocatedCost = roundCurrency(existing.allocatedCost + item.allocatedEnergyCost);
    if (item.totalPeriodKwh > 0) existing.applianceCount += 1;
    roomAcc.set(rmId, existing);
  }

  const byRoom = Array.from(roomAcc.values())
    .map((rm) => ({
      ...rm,
      sharePercent: totalPeriodKwh > 0 ? (rm.totalKwh / totalPeriodKwh) * 100 : 0
    }))
    .sort((a, b) => b.totalKwh - a.totalKwh);

  return {
    totalRunningKwh,
    totalStandbyKwh,
    totalPeriodKwh,
    dailyAverageKwh,
    items,
    byRoom
  };
}

export function buildElectricitySnapshot(
  householdId: string,
  summary: InventoryConsumptionSummary,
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
    utilityType: "electricity",
    periodStart,
    periodEnd,
    billingDays: Math.max(1, diffDays(periodStart, periodEnd)),
    estimatedUnits: summary.totalPeriodKwh,
    estimatedCost: totalBillEstimateLkr,
    tariffVersionId,
    itemBreakdown: summary.items.map((item) => ({
      itemId: item.applianceId,
      name: item.name,
      units: item.totalPeriodKwh,
      allocatedCost: item.allocatedEnergyCost,
      sharePercent: item.sharePercent
    })),
    assumptionsNote: `Captured snapshot over ${periodStart} to ${periodEnd} preserving appliance schedules & wattages as of ${ts.slice(0, 10)}.`,
    finalized,
    createdAt: ts,
    updatedAt: ts
  };
}
