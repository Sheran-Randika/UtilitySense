import { TariffVersion } from "@/types/models";
import { calculateWaterBill } from "@/engines/waterTariff";
import { roundCurrency } from "@/utils/formatters";

export interface LeakTestEvaluation {
  differenceM3: number;
  differenceLitres: number;
  durationHours: number;
  litresPerHour: number;
  estimatedDailyLossLitres: number;
  estimatedMonthlyLossM3: number;
  estimatedMonthlyCostImpactLkr: number;
  status: "no_movement" | "minor_movement" | "suspected_leak";
  guidance: string;
  disclaimer: string;
  /** Overlooked water uses the user has not yet ruled out */
  uncheckedSources: string[];
  /** True only when movement was seen AND intentional use was stopped AND all overlooked sources were ruled out */
  readyToFlagPossibleLeak: boolean;
}

export const OVERLOOKED_WATER_SOURCES: Array<{ key: string; label: string }> = [
  { key: "tank_inlet", label: "Overhead tank is full or its inlet valve is closed (no automatic refilling)" },
  { key: "toilets", label: "No toilet was flushed and cisterns have finished refilling" },
  { key: "irrigation", label: "Garden sprinklers / irrigation timers are off" },
  { key: "appliances", label: "Washing machine, dishwasher, RO purifier and water heater are not drawing water" },
  { key: "taps", label: "All taps and showers are fully closed" }
];

/**
 * Water Leak Detection Assistant formula (Section 16):
 * Potential leakage rate (L/h) = (EndReading - StartReading) in m³ × 1000 ÷ Duration (hours)
 */
export function evaluateWaterLeakTest(params: {
  startReadingM3: number;
  endReadingM3: number;
  durationHours: number;
  confirmedNoIntentionalUse: boolean;
  baselineMonthlyM3?: number;
  waterTariffVersions: TariffVersion[];
  waterTariffPlanId: string;
  /** keys from OVERLOOKED_WATER_SOURCES that the user has confirmed */
  ruledOutSources?: string[];
}): LeakTestEvaluation {
  const {
    startReadingM3,
    endReadingM3,
    durationHours,
    confirmedNoIntentionalUse,
    baselineMonthlyM3 = 15,
    waterTariffVersions,
    waterTariffPlanId,
  } = params;

  if (!Number.isFinite(startReadingM3) || !Number.isFinite(endReadingM3)) {
    throw new Error("Start and end meter readings must be valid numbers.");
  }
  if (endReadingM3 < startReadingM3) {
    throw new Error("Ending reading cannot be less than starting reading.");
  }
  if (!Number.isFinite(durationHours) || durationHours <= 0) {
    throw new Error("Test duration must be greater than zero hours.");
  }

  const differenceM3 = endReadingM3 - startReadingM3;
  const differenceLitres = differenceM3 * 1000;
  const litresPerHour = differenceLitres / durationHours;
  const estimatedDailyLossLitres = litresPerHour * 24;
  const estimatedMonthlyLossM3 = (estimatedDailyLossLitres * 30) / 1000;

  let estimatedMonthlyCostImpactLkr = 0;
  if (estimatedMonthlyLossM3 > 0) {
    const withLoss = calculateWaterBill({
      unitsM3: baselineMonthlyM3 + estimatedMonthlyLossM3,
      billingDays: 30,
      versions: waterTariffVersions,
      tariffPlanId: waterTariffPlanId,
      includeVat: true,
    }).totalBill;
    const withoutLoss = calculateWaterBill({
      unitsM3: baselineMonthlyM3,
      billingDays: 30,
      versions: waterTariffVersions,
      tariffPlanId: waterTariffPlanId,
      includeVat: true,
    }).totalBill;
    estimatedMonthlyCostImpactLkr = roundCurrency(
      Math.max(0, withLoss - withoutLoss),
    );
  }

  let status: LeakTestEvaluation["status"] = "no_movement";
  let guidance =
    "Zero meter movement observed during the isolated test window. No continuous flow detected.";

  if (litresPerHour > 0 && litresPerHour < 1.5) {
    status = "minor_movement";
    guidance =
      "Minor meter movement detected. Inspect slow-dripping taps, toilet cistern flappers, and float valves before concluding a plumbing leak.";
  } else if (litresPerHour >= 1.5) {
    status = "suspected_leak";
    guidance = confirmedNoIntentionalUse
      ? "Notable continuous meter movement flagged for further investigation. Check overhead tank float valves, underground garden lines, toilet cisterns, and water pump non-return valves."
      : "Meter movement detected, but intentional water use was not confirmed stopped. Re-run with all taps, tanks, and automatic appliances off.";
  }

  const ruledOut = new Set(params.ruledOutSources ?? []);
  const uncheckedSources = params.ruledOutSources
    ? OVERLOOKED_WATER_SOURCES.filter((s) => !ruledOut.has(s.key)).map((s) => s.label)
    : [];
  const readyToFlagPossibleLeak = status === "suspected_leak" && confirmedNoIntentionalUse && uncheckedSources.length === 0;
  if (litresPerHour > 0 && uncheckedSources.length > 0) {
    guidance += ` Before treating this as a possible leak, rule out: ${uncheckedSources.join("; ")}.`;
  }

  return {
    uncheckedSources,
    readyToFlagPossibleLeak,
    differenceM3,
    differenceLitres,
    durationHours,
    litresPerHour,
    estimatedDailyLossLitres,
    estimatedMonthlyLossM3,
    estimatedMonthlyCostImpactLkr,
    status,
    guidance,
    disclaimer:
      "These figures are estimates assuming the measured rate were continuous. Meter movement can also be caused by automatic water tank refilling, RO purifiers, ice makers, or overlooked household draws - inspect fixtures before assuming a confirmed plumbing leak.",
  };
}
