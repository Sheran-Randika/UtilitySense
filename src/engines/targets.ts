/**
 * Consumption target planner.
 *
 *   Remaining allowance       = Target − Already consumed
 *   Recommended daily average = Remaining allowance ÷ Remaining days
 *   Required daily reduction  = max(0, Current daily pace − Recommended daily average)
 *
 * Adjustments are suggested greedily from the largest *flexible* items (always-on loads such as
 * refrigerators, routers and CCTV are excluded), each reduced by at most `maxReductionShare`.
 */
export interface TargetItem {
  id: string;
  name: string;
  dailyUnits: number;
  /** Units per operating hour, if known - used to express the reduction as hours */
  unitsPerHour?: number;
  flexible: boolean;
}

export interface TargetAdjustment {
  id: string;
  name: string;
  reduceUnitsPerDay: number;
  reduceHoursPerDay?: number;
  suggestion: string;
}

export interface TargetPlan {
  targetUnits: number;
  consumedUnits: number;
  remainingDays: number;
  remainingAllowance: number;
  recommendedDailyUnits: number;
  currentDailyUnits: number;
  projectedFinalUnits: number;
  status: "on_track" | "at_risk" | "exceeded" | "no_target";
  requiredDailyReduction: number;
  adjustments: TargetAdjustment[];
  uncoveredDailyReduction: number;
  explanation: string;
}

const NON_FLEXIBLE_CATEGORIES = new Set([
  "refrigerator",
  "freezer",
  "router",
  "cctv_system",
]);

export function isFlexibleCategory(category: string): boolean {
  return !NON_FLEXIBLE_CATEGORIES.has(category);
}

export function planConsumptionTarget(params: {
  targetUnits: number;
  consumedUnits: number;
  remainingDays: number;
  currentDailyUnits: number;
  items: TargetItem[];
  unit: string;
  maxReductionShare?: number;
}): TargetPlan {
  const { targetUnits, consumedUnits, unit, items } = params;
  const remainingDays = Math.max(0, params.remainingDays);
  const currentDailyUnits = Math.max(0, params.currentDailyUnits);
  const maxShare = params.maxReductionShare ?? 0.3;
  const projectedFinalUnits = consumedUnits + currentDailyUnits * remainingDays;

  if (!(targetUnits > 0)) {
    return {
      targetUnits: 0,
      consumedUnits,
      remainingDays,
      remainingAllowance: 0,
      recommendedDailyUnits: 0,
      currentDailyUnits,
      projectedFinalUnits,
      status: "no_target",
      requiredDailyReduction: 0,
      adjustments: [],
      uncoveredDailyReduction: 0,
      explanation: "Set a target to get a daily allowance.",
    };
  }

  const remainingAllowance = targetUnits - consumedUnits;
  if (remainingAllowance <= 0) {
    return {
      targetUnits,
      consumedUnits,
      remainingDays,
      remainingAllowance,
      recommendedDailyUnits: 0,
      currentDailyUnits,
      projectedFinalUnits,
      status: "exceeded",
      requiredDailyReduction: currentDailyUnits,
      adjustments: [],
      uncoveredDailyReduction: 0,
      explanation: `Already used ${consumedUnits.toFixed(1)} ${unit}, which is over the ${targetUnits} ${unit} target by ${Math.abs(remainingAllowance).toFixed(1)} ${unit}.`,
    };
  }

  const recommendedDailyUnits =
    remainingDays > 0 ? remainingAllowance / remainingDays : remainingAllowance;
  const requiredDailyReduction = Math.max(
    0,
    currentDailyUnits - recommendedDailyUnits,
  );

  const adjustments: TargetAdjustment[] = [];
  let left = requiredDailyReduction;
  if (left > 0) {
    for (const item of [...items]
      .filter((i) => i.flexible && i.dailyUnits > 0)
      .sort((a, b) => b.dailyUnits - a.dailyUnits)) {
      if (left <= 1e-9) break;
      const cut = Math.min(left, item.dailyUnits * maxShare);
      if (cut <= 0) continue;
      const hours =
        item.unitsPerHour && item.unitsPerHour > 0
          ? cut / item.unitsPerHour
          : undefined;
      adjustments.push({
        id: item.id,
        name: item.name,
        reduceUnitsPerDay: cut,
        reduceHoursPerDay: hours,
        suggestion:
          hours !== undefined
            ? `Use ${item.name} about ${hours < 1 ? `${Math.round(hours * 60)} minutes` : `${hours.toFixed(1)} hours`} less per day (−${cut.toFixed(2)} ${unit}/day).`
            : `Reduce ${item.name} by ${((cut / item.dailyUnits) * 100).toFixed(0)}% (−${cut.toFixed(2)} ${unit}/day).`,
      });
      left -= cut;
    }
  }

  return {
    targetUnits,
    consumedUnits,
    remainingDays,
    remainingAllowance,
    recommendedDailyUnits,
    currentDailyUnits,
    projectedFinalUnits,
    status: requiredDailyReduction > 0 ? "at_risk" : "on_track",
    requiredDailyReduction,
    adjustments,
    uncoveredDailyReduction: Math.max(0, left),
    explanation: `Target ${targetUnits} ${unit} − used ${consumedUnits.toFixed(1)} ${unit} = ${remainingAllowance.toFixed(1)} ${unit} left over ${remainingDays} days  ${recommendedDailyUnits.toFixed(2)} ${unit}/day.`,
  };
}
