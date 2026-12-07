import {
  Appliance,
  SimulationModification,
  TariffVersion,
  WaterActivity,
} from "@/types/models";
import { calculateInventoryConsumptionSummary } from "@/engines/electricityConsumption";
import { calculateElectricityBill } from "@/engines/electricityTariff";
import { calculateWaterInventorySummary } from "@/engines/waterConsumption";
import { calculateWaterBill } from "@/engines/waterTariff";
import { roundCurrency } from "@/utils/formatters";

export interface SimulationResult {
  baselineElectricityKwh: number;
  modifiedElectricityKwh: number;
  electricityKwhSaved: number;
  electricityPercentReduction: number;
  baselineElectricityBillLkr: number;
  modifiedElectricityBillLkr: number;
  monthlyElectricitySavingsLkr: number;
  baselineWaterM3: number;
  modifiedWaterM3: number;
  waterM3Saved: number;
  waterPercentReduction: number;
  baselineWaterBillLkr: number;
  modifiedWaterBillLkr: number;
  monthlyWaterSavingsLkr: number;
  totalMonthlySavingsLkr: number;
  totalAnnualSavingsLkr: number;
  totalInvestmentLkr: number;
  simplePaybackMonths: number | null; // null if savings <= 0
}

export interface ReplacementPaybackResult {
  existingPeriodKwh: number;
  replacementPeriodKwh: number;
  monthlyKwhSaved: number;
  baselineBillLkr: number;
  replacementBillLkr: number;
  monthlyCostSavingsLkr: number;
  annualSavingsLkr: number;
  netInvestmentLkr: number;
  simplePaybackMonths: number | null;
  status: "positive_savings" | "no_savings" | "higher_consumption";
  message: string;
}

export function applyModificationsToAppliances(
  appliances: Appliance[],
  modifications: SimulationModification[],
): Appliance[] {
  const modMap = new Map(
    modifications
      .filter((m) => m.targetType === "appliance")
      .map((m) => [m.targetId, m]),
  );

  return appliances.map((app) => {
    const mod = modMap.get(app.id);
    if (!mod) return app;
    if (mod.disabled) return { ...app, isActive: false };

    return {
      ...app,
      ratedWatts: mod.ratedWattsOverride ?? app.ratedWatts,
      measuredAvgWatts:
        mod.ratedWattsOverride !== undefined &&
        app.calculationMode === "measured_average"
          ? mod.ratedWattsOverride
          : app.measuredAvgWatts,
      standbyWatts: mod.standbyWattsOverride ?? app.standbyWatts,
      schedule: {
        ...app.schedule,
        dailyOperatingHours:
          mod.dailyHoursOverride ?? app.schedule.dailyOperatingHours,
        cyclesPerWeek: mod.cyclesPerWeekOverride ?? app.schedule.cyclesPerWeek,
      },
    };
  });
}

export function applyModificationsToWaterActivities(
  activities: WaterActivity[],
  modifications: SimulationModification[],
): WaterActivity[] {
  const modMap = new Map(
    modifications
      .filter((m) => m.targetType === "water_activity")
      .map((m) => [m.targetId, m]),
  );

  return activities.map((act) => {
    const mod = modMap.get(act.id);
    if (!mod) return act;
    if (mod.disabled) return { ...act, isActive: false };

    return {
      ...act,
      minutesPerUse: mod.minutesPerUseOverride ?? act.minutesPerUse,
      flowRateLpm: mod.flowRateLpmOverride ?? act.flowRateLpm,
      usesPerDay: mod.usesPerDayOverride ?? act.usesPerDay,
    };
  });
}

export function runCombinedWhatIfSimulation(params: {
  appliances: Appliance[];
  waterActivities: WaterActivity[];
  modifications: SimulationModification[];
  occupantsCount: number;
  periodStart: string;
  periodEnd: string;
  electricityTariffVersions: TariffVersion[];
  electricityTariffPlanId: string;
  waterTariffVersions: TariffVersion[];
  waterTariffPlanId: string;
  includeTaxes?: boolean;
  seweragePercent?: number;
}): SimulationResult {
  const {
    appliances,
    waterActivities,
    modifications,
    occupantsCount,
    periodStart,
    periodEnd,
    electricityTariffVersions,
    electricityTariffPlanId,
    waterTariffVersions,
    waterTariffPlanId,
    includeTaxes = true,
    seweragePercent = 0,
  } = params;

  const baseElecSummary = calculateInventoryConsumptionSummary(
    appliances,
    [],
    periodStart,
    periodEnd,
    0,
    30,
  );
  const modAppliances = applyModificationsToAppliances(
    appliances,
    modifications,
  );
  const modElecSummary = calculateInventoryConsumptionSummary(
    modAppliances,
    [],
    periodStart,
    periodEnd,
    0,
    30,
  );

  const baseElecBill = calculateElectricityBill({
    units: baseElecSummary.totalPeriodKwh,
    billingDays: 30,
    startDate: periodStart,
    endDate: periodEnd,
    versions: electricityTariffVersions,
    tariffPlanId: electricityTariffPlanId,
    includeTaxes,
  });
  const modElecBill = calculateElectricityBill({
    units: modElecSummary.totalPeriodKwh,
    billingDays: 30,
    startDate: periodStart,
    endDate: periodEnd,
    versions: electricityTariffVersions,
    tariffPlanId: electricityTariffPlanId,
    includeTaxes,
  });

  const baseWaterSummary = calculateWaterInventorySummary(
    waterActivities,
    [],
    occupantsCount,
    periodStart,
    periodEnd,
    0,
    30,
  );
  const modWaterActivities = applyModificationsToWaterActivities(
    waterActivities,
    modifications,
  );
  const modWaterSummary = calculateWaterInventorySummary(
    modWaterActivities,
    [],
    occupantsCount,
    periodStart,
    periodEnd,
    0,
    30,
  );

  const baseWaterBill = calculateWaterBill({
    unitsM3: baseWaterSummary.totalCubicMetres,
    billingDays: 30,
    startDate: periodStart,
    endDate: periodEnd,
    versions: waterTariffVersions,
    tariffPlanId: waterTariffPlanId,
    includeVat: includeTaxes,
    seweragePercent,
  });
  const modWaterBill = calculateWaterBill({
    unitsM3: modWaterSummary.totalCubicMetres,
    billingDays: 30,
    startDate: periodStart,
    endDate: periodEnd,
    versions: waterTariffVersions,
    tariffPlanId: waterTariffPlanId,
    includeVat: includeTaxes,
    seweragePercent,
  });

  const electricityKwhSaved =
    baseElecSummary.totalPeriodKwh - modElecSummary.totalPeriodKwh;
  const monthlyElectricitySavingsLkr = roundCurrency(
    baseElecBill.totalBill - modElecBill.totalBill,
  );
  const waterM3Saved =
    baseWaterSummary.totalCubicMetres - modWaterSummary.totalCubicMetres;
  const monthlyWaterSavingsLkr = roundCurrency(
    baseWaterBill.totalBill - modWaterBill.totalBill,
  );
  const totalMonthlySavingsLkr = roundCurrency(
    monthlyElectricitySavingsLkr + monthlyWaterSavingsLkr,
  );
  const totalAnnualSavingsLkr = roundCurrency(totalMonthlySavingsLkr * 12);

  const totalInvestmentLkr = roundCurrency(
    modifications.reduce(
      (s, m) => s + Math.max(0, m.replacementCostLkr ?? 0),
      0,
    ),
  );
  const simplePaybackMonths =
    totalInvestmentLkr > 0 && totalMonthlySavingsLkr > 0
      ? totalInvestmentLkr / totalMonthlySavingsLkr
      : null;

  return {
    baselineElectricityKwh: baseElecSummary.totalPeriodKwh,
    modifiedElectricityKwh: modElecSummary.totalPeriodKwh,
    electricityKwhSaved,
    electricityPercentReduction:
      baseElecSummary.totalPeriodKwh > 0
        ? (electricityKwhSaved / baseElecSummary.totalPeriodKwh) * 100
        : 0,
    baselineElectricityBillLkr: baseElecBill.totalBill,
    modifiedElectricityBillLkr: modElecBill.totalBill,
    monthlyElectricitySavingsLkr,
    baselineWaterM3: baseWaterSummary.totalCubicMetres,
    modifiedWaterM3: modWaterSummary.totalCubicMetres,
    waterM3Saved,
    waterPercentReduction:
      baseWaterSummary.totalCubicMetres > 0
        ? (waterM3Saved / baseWaterSummary.totalCubicMetres) * 100
        : 0,
    baselineWaterBillLkr: baseWaterBill.totalBill,
    modifiedWaterBillLkr: modWaterBill.totalBill,
    monthlyWaterSavingsLkr,
    totalMonthlySavingsLkr,
    totalAnnualSavingsLkr,
    totalInvestmentLkr,
    simplePaybackMonths,
  };
}

/**
 * Appliance Replacement & Investment Planner (Section 23)
 * Uses full household tariff calculation before vs after replacement.
 */
export function calculateApplianceReplacementPayback(params: {
  existingAppliance: Appliance;
  allHouseholdAppliances: Appliance[];
  replacementWatts: number;
  replacementStandbyWatts?: number;
  purchasePriceLkr: number;
  installationCostLkr?: number;
  expectedMonthlyMaintenanceLkr?: number;
  periodStart: string;
  periodEnd: string;
  electricityTariffVersions: TariffVersion[];
  electricityTariffPlanId: string;
  includeTaxes?: boolean;
}): ReplacementPaybackResult {
  const {
    existingAppliance,
    allHouseholdAppliances,
    replacementWatts,
    replacementStandbyWatts = 0,
    purchasePriceLkr,
    installationCostLkr = 0,
    expectedMonthlyMaintenanceLkr = 0,
    periodStart,
    periodEnd,
    electricityTariffVersions,
    electricityTariffPlanId,
    includeTaxes = true,
  } = params;

  const baseSummary = calculateInventoryConsumptionSummary(
    allHouseholdAppliances,
    [],
    periodStart,
    periodEnd,
    0,
    30,
  );
  const modifiedList = allHouseholdAppliances.map((a) =>
    a.id === existingAppliance.id
      ? {
          ...a,
          ratedWatts: Math.max(0, replacementWatts),
          measuredAvgWatts:
            a.calculationMode === "measured_average"
              ? Math.max(0, replacementWatts)
              : a.measuredAvgWatts,
          standbyWatts: Math.max(0, replacementStandbyWatts),
          calculationMode:
            a.calculationMode === "annual_label"
              ? "rated_duty_cycle"
              : a.calculationMode,
        }
      : a,
  );
  const newSummary = calculateInventoryConsumptionSummary(
    modifiedList,
    [],
    periodStart,
    periodEnd,
    0,
    30,
  );

  const existingItem = baseSummary.items.find(
    (i) => i.applianceId === existingAppliance.id,
  );
  const replacementItem = newSummary.items.find(
    (i) => i.applianceId === existingAppliance.id,
  );

  const existingPeriodKwh = existingItem?.totalPeriodKwh ?? 0;
  const replacementPeriodKwh = replacementItem?.totalPeriodKwh ?? 0;
  const monthlyKwhSaved = existingPeriodKwh - replacementPeriodKwh;

  const baselineBill = calculateElectricityBill({
    units: baseSummary.totalPeriodKwh,
    billingDays: 30,
    startDate: periodStart,
    endDate: periodEnd,
    versions: electricityTariffVersions,
    tariffPlanId: electricityTariffPlanId,
    includeTaxes,
  });
  const replacementBill = calculateElectricityBill({
    units: newSummary.totalPeriodKwh,
    billingDays: 30,
    startDate: periodStart,
    endDate: periodEnd,
    versions: electricityTariffVersions,
    tariffPlanId: electricityTariffPlanId,
    includeTaxes,
  });

  const grossMonthlySavings =
    baselineBill.totalBill - replacementBill.totalBill;
  const monthlyCostSavingsLkr = roundCurrency(
    grossMonthlySavings - Math.max(0, expectedMonthlyMaintenanceLkr),
  );
  const annualSavingsLkr = roundCurrency(monthlyCostSavingsLkr * 12);
  const netInvestmentLkr = roundCurrency(
    Math.max(0, purchasePriceLkr) + Math.max(0, installationCostLkr),
  );

  if (monthlyCostSavingsLkr <= 0) {
    return {
      existingPeriodKwh,
      replacementPeriodKwh,
      monthlyKwhSaved,
      baselineBillLkr: baselineBill.totalBill,
      replacementBillLkr: replacementBill.totalBill,
      monthlyCostSavingsLkr,
      annualSavingsLkr,
      netInvestmentLkr,
      simplePaybackMonths: null,
      status: monthlyKwhSaved < 0 ? "higher_consumption" : "no_savings",
      message:
        monthlyKwhSaved < 0
          ? "Replacement increases energy consumption based on current operating inputs - no financial payback."
          : "Estimated net monthly savings are zero or negative after maintenance costs - financial payback cannot be achieved.",
    };
  }

  return {
    existingPeriodKwh,
    replacementPeriodKwh,
    monthlyKwhSaved,
    baselineBillLkr: baselineBill.totalBill,
    replacementBillLkr: replacementBill.totalBill,
    monthlyCostSavingsLkr,
    annualSavingsLkr,
    netInvestmentLkr,
    simplePaybackMonths:
      netInvestmentLkr > 0 ? netInvestmentLkr / monthlyCostSavingsLkr : 0,
    status: "positive_savings",
    message:
      "Estimated payback is an illustrative simple payback based on current tariff rates and usage schedules, not a guaranteed financial return.",
  };
}
