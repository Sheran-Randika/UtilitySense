import { Appliance, DataSourceClass, WaterActivity } from "@/types/models";

export const DATA_SOURCE_META: Record<
  DataSourceClass,
  { label: string; short: string; reliability: number; tone: "success" | "electricity" | "water" | "warning" | "muted" }
> = {
  utility_meter: { label: "Actual utility meter reading", short: "Meter", reliability: 1, tone: "success" },
  appliance_measurement: { label: "Actual appliance-level measurement", short: "Measured", reliability: 0.9, tone: "success" },
  energy_label: { label: "Manufacturer energy label", short: "Energy label", reliability: 0.75, tone: "water" },
  user_recorded_time: { label: "User-recorded operating time", short: "Logged time", reliability: 0.7, tone: "water" },
  estimated_schedule: { label: "Estimated recurring schedule", short: "Estimated", reliability: 0.5, tone: "warning" },
  default_assumption: { label: "Default appliance assumption", short: "Default", reliability: 0.25, tone: "warning" },
  historical_forecast: { label: "Historical forecast", short: "Forecast", reliability: 0.4, tone: "muted" }
};

export interface QualityIssue {
  entityType: "appliance" | "water_activity" | "household";
  entityId?: string;
  entityName: string;
  severity: "high" | "medium" | "low";
  issue: string;
  suggestion: string;
  href?: string;
}

const CONTINUOUS_CYCLING = new Set(["refrigerator", "freezer", "air_conditioner", "water_heater"]);
const STANDBY_TYPICAL = new Set(["television", "desktop_computer", "microwave_oven", "air_conditioner", "monitor"]);

/** Rule-based checks of one appliance's inputs. Every finding explains why and how to fix it. */
export function assessApplianceInputs(a: Appliance): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const base = { entityType: "appliance" as const, entityId: a.id, entityName: a.name, href: `/appliances/${a.id}` };
  if (!a.isActive) return issues;

  const ratedModes = a.calculationMode === "rated_hours" || a.calculationMode === "rated_duty_cycle";
  if (ratedModes && a.ratedWatts <= 0) {
    issues.push({ ...base, severity: "high", issue: "Rated wattage is missing (0 W).", suggestion: "Enter the wattage from the appliance rating label." });
  }
  if (ratedModes && (a.isPresetDefault || a.wattageSource === "preset_default")) {
    issues.push({ ...base, severity: "medium", issue: "Wattage is a preset example, not this appliance's verified rating.", suggestion: "Check the rating label (back/underside) or measure with a plug-in energy monitor." });
  }
  if (CONTINUOUS_CYCLING.has(a.category) && a.calculationMode === "rated_hours" && a.schedule.dailyOperatingHours >= 12) {
    issues.push({ ...base, severity: "high", issue: `Modeled at full rated power for ${a.schedule.dailyOperatingHours} h/day. Compressor/thermostat appliances cycle on and off, so this likely overstates use.`, suggestion: "Switch to duty cycle, energy-label kWh/year, or a smart-plug measurement." });
  }
  if (a.calculationMode === "rated_duty_cycle" && CONTINUOUS_CYCLING.has(a.category) && a.schedule.dutyCycle >= 0.95) {
    issues.push({ ...base, severity: "medium", issue: "Duty cycle is ~100%, equivalent to running at full power continuously.", suggestion: "Typical refrigerator duty cycles are 30–50%. Measure if possible." });
  }
  if (a.calculationMode === "per_cycle" && !(a.kwhPerCycle && a.kwhPerCycle > 0)) {
    issues.push({ ...base, severity: "high", issue: "Energy per cycle is missing.", suggestion: "Enter kWh per cycle from the energy label or a smart-plug measurement." });
  }
  if (a.calculationMode === "annual_label" && !(a.annualLabelKwh && a.annualLabelKwh > 0)) {
    issues.push({ ...base, severity: "high", issue: "Annual energy-label kWh is missing.", suggestion: "Enter the kWh/year printed on the energy label." });
  }
  if (a.calculationMode === "measured_daily" && !(a.measuredDailyKwh && a.measuredDailyKwh > 0)) {
    issues.push({ ...base, severity: "high", issue: "Measured daily kWh is missing.", suggestion: "Record a measurement in the Measurement Assistant." });
  }
  if (
    (a.calculationMode === "rated_hours" || a.calculationMode === "rated_duty_cycle" || a.calculationMode === "measured_average") &&
    (a.schedule.pattern ?? "uniform") === "uniform" &&
    a.schedule.dailyOperatingHours <= 0
  ) {
    issues.push({ ...base, severity: "medium", issue: "Active but scheduled for 0 hours per day.", suggestion: "Set a usage schedule or mark the appliance inactive." });
  }
  if (!a.roomId) {
    issues.push({ ...base, severity: "low", issue: "Not assigned to a room, so room breakdowns cannot include it.", suggestion: "Assign a room." });
  }
  if (STANDBY_TYPICAL.has(a.category) && a.standbyWatts <= 0 && a.calculationMode !== "annual_label" && a.calculationMode !== "measured_daily") {
    issues.push({ ...base, severity: "low", issue: "Standby power is not modeled (0 W).", suggestion: "If it stays plugged in, enter standby watts (often 0.5–5 W)." });
  }
  return issues;
}

export function assessWaterActivityInputs(w: WaterActivity): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const base = { entityType: "water_activity" as const, entityId: w.id, entityName: w.name, href: `/water-activities/${w.id}/edit` };
  if (!w.isActive) return issues;
  if (w.calculationMode === "flow_based" && w.flowRateLpm <= 0) {
    issues.push({ ...base, severity: "high", issue: "Flow rate is missing.", suggestion: "Measure the flow with a bucket and timer in the Flow Measurement Assistant." });
  }
  if (w.calculationMode === "flow_based" && w.flowSource !== "measured" && ["showering", "hand_washing", "washing_dishes", "outdoor_taps", "gardening"].includes(w.category)) {
    issues.push({ ...base, severity: "medium", issue: "Flow rate is an assumed value, not measured.", suggestion: "Time how long a known container takes to fill (Flow Measurement Assistant)." });
  }
  if (w.calculationMode === "volume_based" && w.litresPerUse <= 0) {
    issues.push({ ...base, severity: "high", issue: "Litres per use is missing.", suggestion: "Enter the volume per use (e.g., cistern size or washing machine label)." });
  }
  if (w.usesPerDay <= 0 && w.calculationMode !== "measured_daily") {
    issues.push({ ...base, severity: "medium", issue: "Active but 0 uses per day.", suggestion: "Set usage frequency or mark inactive." });
  }
  if (!w.roomId) {
    issues.push({ ...base, severity: "low", issue: "Not assigned to a room.", suggestion: "Assign a room or outdoor area." });
  }
  return issues;
}

export interface UtilityQualitySummary {
  /** kWh- or litre-weighted reliability, 0–100 */
  reliabilityPercent: number;
  /** Share of inputs that have no high-severity gaps, 0–100 */
  completenessPercent: number;
  sourceShares: Array<{ source: DataSourceClass; label: string; amount: number; sharePercent: number }>;
  rating: "high" | "medium" | "low";
}

export function summarizeSourceQuality(
  sourceBreakdown: Partial<Record<DataSourceClass, number>>,
  itemCount: number,
  itemsWithHighIssues: number
): UtilityQualitySummary {
  const total = Object.values(sourceBreakdown).reduce((s, v) => s + (v ?? 0), 0);
  const weighted = Object.entries(sourceBreakdown).reduce(
    (s, [k, v]) => s + (v ?? 0) * DATA_SOURCE_META[k as DataSourceClass].reliability,
    0
  );
  const reliabilityPercent = total > 0 ? (weighted / total) * 100 : 0;
  const completenessPercent = itemCount > 0 ? ((itemCount - itemsWithHighIssues) / itemCount) * 100 : 0;
  const sourceShares = Object.entries(sourceBreakdown)
    .filter(([, v]) => (v ?? 0) > 0)
    .map(([k, v]) => ({
      source: k as DataSourceClass,
      label: DATA_SOURCE_META[k as DataSourceClass].label,
      amount: v ?? 0,
      sharePercent: total > 0 ? ((v ?? 0) / total) * 100 : 0
    }))
    .sort((a, b) => b.amount - a.amount);
  const score = Math.min(reliabilityPercent, completenessPercent + 20);
  return {
    reliabilityPercent,
    completenessPercent,
    sourceShares,
    rating: score >= 70 ? "high" : score >= 45 ? "medium" : "low"
  };
}

const SEVERITY_RANK = { high: 0, medium: 1, low: 2 } as const;

export function rankIssues(issues: QualityIssue[]): QualityIssue[] {
  return [...issues].sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
}
