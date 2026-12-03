import { Bill, TariffVersion, UtilityType } from "@/types/models";
import { calculateElectricityBill } from "@/engines/electricityTariff";
import { calculateWaterBill } from "@/engines/waterTariff";
import { analyzeMeterReadings } from "@/engines/meterReadings";
import { MeterReading, MeterReplacementEvent } from "@/types/models";
import { roundCurrency } from "@/utils/formatters";

export interface ForecastOutput {
  utilityType: UtilityType;
  periodStart: string;
  periodEnd: string;
  billingDays: number;
  elapsedDays: number;
  remainingDays: number;
  method: "meter_based" | "inventory_based" | "historical_average";
  methodLabel: string;
  observedUnitsToDate: number;
  currentAverageDailyUnits: number;
  expectedFinalUnits: number;
  lowerFinalUnits: number;
  upperFinalUnits: number;
  expectedFinalBillLkr: number;
  lowerFinalBillLkr: number;
  upperFinalBillLkr: number;
  confidence: "high" | "medium" | "low";
  observationCount: number;
  assumptions: string[];
  disclaimer: string;
}

/**
 * Forecasts end-of-period units & bill cost without double-counting meter observations and inventory estimates.
 * - Uses meter-based forecast when >= 2 readings exist inside the current cycle.
 * - Falls back cleanly to inventory-based or historical average when meter readings are insufficient.
 */
export function generateUtilityForecast(params: {
  utilityType: UtilityType;
  periodStart: string;
  periodEnd: string;
  billingDays: number;
  elapsedDays: number;
  remainingDays: number;
  readings: MeterReading[];
  replacements: MeterReplacementEvent[];
  inventoryPeriodUnits: number;
  historicalBills: Bill[];
  tariffVersions: TariffVersion[];
  tariffPlanId: string;
  includeTaxes?: boolean;
  seweragePercent?: number;
}): ForecastOutput {
  const {
    utilityType,
    periodStart,
    periodEnd,
    billingDays,
    elapsedDays,
    remainingDays,
    readings,
    replacements,
    inventoryPeriodUnits,
    historicalBills,
    tariffVersions,
    tariffPlanId,
    includeTaxes = true,
    seweragePercent = 0
  } = params;

  const periodReadings = readings
    .filter((r) => {
      const d = r.readingDateTime.slice(0, 10);
      return d >= periodStart && d <= periodEnd;
    })
    .sort((a, b) => a.readingDateTime.localeCompare(b.readingDateTime));

  const meterAnalysis = analyzeMeterReadings(periodReadings, replacements, periodStart, periodEnd);
  const safeDays = Math.max(1, billingDays);

  let method: ForecastOutput["method"] = "inventory_based";
  let methodLabel = "Inventory-based model";
  let observedUnitsToDate = 0;
  let dailyRate = 0;
  let expectedFinalUnits = 0;
  let spreadFactor = 0.15;
  let confidence: ForecastOutput["confidence"] = "low";
  const assumptions: string[] = [];

  if (periodReadings.length >= 2 && meterAnalysis.totalObservedDays >= 1) {
    // Meter-based forecast: observed + estimatedDaily * remainingDays (never adds full inventory!)
    method = "meter_based";
    methodLabel = "Meter-based projection";
    observedUnitsToDate = meterAnalysis.totalObservedUnits;
    dailyRate = meterAnalysis.overallAverageDailyUnits;
    const periodCoverageDays = Math.min(safeDays, Math.max(elapsedDays, meterAnalysis.totalObservedDays));
    const remDays = Math.max(0, safeDays - periodCoverageDays);
    expectedFinalUnits = observedUnitsToDate + dailyRate * remDays;
    spreadFactor = periodReadings.length >= 4 ? 0.08 : 0.12;
    confidence = periodReadings.length >= 4 ? "high" : "medium";

    assumptions.push(
      `Based on ${periodReadings.length} meter readings spanning ${meterAnalysis.totalObservedDays} observed days.`,
      `Observed rate: ${dailyRate.toFixed(2)} ${utilityType === "electricity" ? "kWh" : "m³"}/day projected across ${remDays} remaining days.`,
      "Inventory estimate is excluded from sum to prevent double-counting."
    );
  } else if (inventoryPeriodUnits > 0) {
    method = "inventory_based";
    methodLabel =
      utilityType === "electricity" ? "Appliance inventory projection" : "Water activity projection";
    dailyRate = inventoryPeriodUnits / safeDays;
    observedUnitsToDate = dailyRate * Math.min(safeDays, elapsedDays);
    expectedFinalUnits = inventoryPeriodUnits;
    spreadFactor = 0.15;
    confidence = "medium";
    assumptions.push(
      `Insufficient meter observations in current cycle (${periodReadings.length} reading).`,
      `Using active ${utilityType === "electricity" ? "appliance" : "water activity"} inventory schedules over ${safeDays} billing days.`
    );
  } else {
    method = "historical_average";
    methodLabel = "Historical bill average";
    const recentBills = [...historicalBills]
      .filter((b) => b.utilityType === utilityType && b.consumedUnits > 0)
      .sort((a, b) => b.billingEndDate.localeCompare(a.billingEndDate))
      .slice(0, 3);
    const avgDaily =
      recentBills.length > 0
        ? recentBills.reduce((s, b) => s + b.consumedUnits / Math.max(1, b.billingDays), 0) /
          recentBills.length
        : 0;
    dailyRate = avgDaily;
    observedUnitsToDate = dailyRate * Math.min(safeDays, elapsedDays);
    expectedFinalUnits = dailyRate * safeDays;
    spreadFactor = 0.18;
    confidence = recentBills.length >= 2 ? "medium" : "low";
    assumptions.push(
      recentBills.length > 0
        ? `Averaged daily consumption across last ${recentBills.length} recorded bills.`
        : "No meter readings, inventory items, or prior bills recorded yet."
    );
  }

  const lowerFinalUnits = Math.max(observedUnitsToDate, expectedFinalUnits * (1 - spreadFactor));
  const upperFinalUnits = expectedFinalUnits * (1 + spreadFactor);

  const priceUnits = (u: number): number => {
    if (utilityType === "electricity") {
      return calculateElectricityBill({
        units: Math.max(0, u),
        billingDays: safeDays,
        startDate: periodStart,
        endDate: periodEnd,
        versions: tariffVersions,
        tariffPlanId,
        includeTaxes
      }).totalBill;
    }
    return calculateWaterBill({
      unitsM3: Math.max(0, u),
      billingDays: safeDays,
      startDate: periodStart,
      endDate: periodEnd,
      versions: tariffVersions,
      tariffPlanId,
      includeVat: includeTaxes,
      seweragePercent
    }).totalBill;
  };

  return {
    utilityType,
    periodStart,
    periodEnd,
    billingDays: safeDays,
    elapsedDays,
    remainingDays,
    method,
    methodLabel,
    observedUnitsToDate,
    currentAverageDailyUnits: dailyRate,
    expectedFinalUnits,
    lowerFinalUnits,
    upperFinalUnits,
    expectedFinalBillLkr: roundCurrency(priceUnits(expectedFinalUnits)),
    lowerFinalBillLkr: roundCurrency(priceUnits(lowerFinalUnits)),
    upperFinalBillLkr: roundCurrency(priceUnits(upperFinalUnits)),
    confidence,
    observationCount: periodReadings.length,
    assumptions,
    disclaimer:
      "Lower and upper ranges are simple scenario estimates (+/- variance around current daily pace), not statistically validated confidence intervals."
  };
}
