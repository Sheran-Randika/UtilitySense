import { Budget, TariffVersion, UtilityType } from "@/types/models";
import { calculateElectricityBill } from "@/engines/electricityTariff";
import { calculateWaterBill } from "@/engines/waterTariff";

export interface BudgetEvaluation {
  utilityType: UtilityType;
  unitTarget?: number;
  derivedUnitLimitFromCostBudget?: number;
  effectiveUnitTarget?: number;
  costBudget?: number;
  consumedUnitsToDate: number;
  projectedFinalUnits: number;
  estimatedCostToDate: number;
  projectedFinalCost: number;
  remainingUnitsToTarget?: number;
  recommendedDailyUnitsRemaining?: number;
  remainingBudgetLkr?: number;
  unitProgressPercent: number;
  costProgressPercent: number;
  triggeredThresholds: number[]; // subset of alertThresholds crossed
  highestTriggeredThreshold?: number;
  guidanceMessage: string;
}

/**
 * Solves for the maximum units whose calculated tariff bill <= costBudget using monotonic binary search.
 */
export function solveUnitLimitFromCostBudget(params: {
  utilityType: UtilityType;
  costBudget: number;
  billingDays: number;
  startDate: string;
  endDate: string;
  tariffVersions: TariffVersion[];
  tariffPlanId: string;
  includeTaxes?: boolean;
  seweragePercent?: number;
}): number {
  const {
    utilityType,
    costBudget,
    billingDays,
    startDate,
    endDate,
    tariffVersions,
    tariffPlanId,
    includeTaxes = true,
    seweragePercent = 0
  } = params;

  if (!Number.isFinite(costBudget) || costBudget <= 0) return 0;

  const getCost = (u: number) =>
    utilityType === "electricity"
      ? calculateElectricityBill({
          units: u,
          billingDays,
          startDate,
          endDate,
          versions: tariffVersions,
          tariffPlanId,
          includeTaxes
        }).totalBill
      : calculateWaterBill({
          unitsM3: u,
          billingDays,
          startDate,
          endDate,
          versions: tariffVersions,
          tariffPlanId,
          includeVat: includeTaxes,
          seweragePercent
        }).totalBill;

  const zeroCost = getCost(0);
  if (costBudget < zeroCost) return 0;

  let lo = 0;
  let hi = utilityType === "electricity" ? 2000 : 300;
  for (let iter = 0; iter < 32; iter++) {
    const mid = (lo + hi) / 2;
    if (getCost(mid) <= costBudget) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return Math.floor(lo * 100) / 100;
}

export function evaluateUtilityBudget(params: {
  utilityType: UtilityType;
  budget?: Budget;
  consumedUnitsToDate: number;
  projectedFinalUnits: number;
  estimatedCostToDate: number;
  projectedFinalCost: number;
  remainingDays: number;
  billingDays: number;
  startDate: string;
  endDate: string;
  tariffVersions: TariffVersion[];
  tariffPlanId: string;
  includeTaxes?: boolean;
  seweragePercent?: number;
}): BudgetEvaluation {
  const {
    utilityType,
    budget,
    consumedUnitsToDate,
    projectedFinalUnits,
    estimatedCostToDate,
    projectedFinalCost,
    remainingDays,
    billingDays,
    startDate,
    endDate,
    tariffVersions,
    tariffPlanId,
    includeTaxes = true,
    seweragePercent = 0
  } = params;

  const unitLabel = utilityType === "electricity" ? "kWh" : "m³";
  const unitTarget =
    utilityType === "electricity" ? budget?.electricityUnitTarget : budget?.waterUnitTarget;
  const costBudget =
    utilityType === "electricity" ? budget?.electricityCostBudget : budget?.waterCostBudget;

  const derivedUnitLimitFromCostBudget =
    costBudget && costBudget > 0
      ? solveUnitLimitFromCostBudget({
          utilityType,
          costBudget,
          billingDays,
          startDate,
          endDate,
          tariffVersions,
          tariffPlanId,
          includeTaxes,
          seweragePercent
        })
      : undefined;

  const effectiveUnitTarget =
    unitTarget && derivedUnitLimitFromCostBudget
      ? Math.min(unitTarget, derivedUnitLimitFromCostBudget)
      : unitTarget ?? derivedUnitLimitFromCostBudget;

  const unitProgressPercent =
    effectiveUnitTarget && effectiveUnitTarget > 0
      ? (consumedUnitsToDate / effectiveUnitTarget) * 100
      : 0;

  const costProgressPercent =
    costBudget && costBudget > 0 ? (estimatedCostToDate / costBudget) * 100 : 0;

  const maxProgress = Math.max(unitProgressPercent, costProgressPercent);
  const thresholds = budget?.alertThresholds ?? [50, 75, 90, 100];
  const triggeredThresholds = thresholds.filter((th) => maxProgress >= th).sort((a, b) => a - b);
  const highestTriggeredThreshold =
    triggeredThresholds.length > 0
      ? triggeredThresholds[triggeredThresholds.length - 1]
      : undefined;

  const remainingUnitsToTarget =
    effectiveUnitTarget !== undefined
      ? Math.max(0, effectiveUnitTarget - consumedUnitsToDate)
      : undefined;

  const recommendedDailyUnitsRemaining =
    remainingUnitsToTarget !== undefined && remainingDays > 0
      ? remainingUnitsToTarget / remainingDays
      : remainingUnitsToTarget !== undefined
        ? 0
        : undefined;

  const remainingBudgetLkr =
    costBudget !== undefined ? costBudget - estimatedCostToDate : undefined;

  let guidanceMessage = `Set a monthly ${utilityType} unit or cost target to track remaining daily allowance.`;
  if (effectiveUnitTarget !== undefined) {
    if (remainingDays > 0) {
      guidanceMessage = `Your ${utilityType} target is ${effectiveUnitTarget.toFixed(1)} ${unitLabel}. You have consumed ${consumedUnitsToDate.toFixed(1)} ${unitLabel} with ${remainingDays} days remaining. Your remaining daily target is ${(recommendedDailyUnitsRemaining ?? 0).toFixed(2)} ${unitLabel}.`;
    } else {
      guidanceMessage = `Target ${effectiveUnitTarget.toFixed(1)} ${unitLabel}; ${consumedUnitsToDate.toFixed(1)} ${unitLabel} consumed in period.`;
    }
  }

  return {
    utilityType,
    unitTarget,
    derivedUnitLimitFromCostBudget,
    effectiveUnitTarget,
    costBudget,
    consumedUnitsToDate,
    projectedFinalUnits,
    estimatedCostToDate,
    projectedFinalCost,
    remainingUnitsToTarget,
    recommendedDailyUnitsRemaining,
    remainingBudgetLkr,
    unitProgressPercent,
    costProgressPercent,
    triggeredThresholds,
    highestTriggeredThreshold,
    guidanceMessage
  };
}
