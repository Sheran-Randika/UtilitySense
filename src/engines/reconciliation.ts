import { UtilityType } from "@/types/models";

export interface ReconciliationResult {
  utilityType: UtilityType;
  periodStart: string;
  periodEnd: string;
  actualUnits: number;
  estimatedUnits: number;
  unexplainedUnits: number; // actual - estimated (positive = unaccounted, negative = overestimated)
  absoluteDifference: number;
  coveragePercent: number; // (estimated / actual) * 100, safe for 0
  variancePercent: number; // ((actual - estimated) / actual) * 100, safe for 0
  confidence: "high" | "medium" | "low";
  status: "matched" | "unexplained_surplus" | "overestimated" | "no_actual_data";
  explanation: string;
  possibleFactors: string[];
}

export function reconcileConsumption(params: {
  utilityType: UtilityType;
  periodStart: string;
  periodEnd: string;
  actualUnits: number;
  estimatedUnits: number;
  hasOfficialActual: boolean;
  measuredItemShare?: number; // 0..1 fraction of items using measured data vs presets
}): ReconciliationResult {
  const {
    utilityType,
    periodStart,
    periodEnd,
    actualUnits: rawActual,
    estimatedUnits: rawEstimated,
    hasOfficialActual,
    measuredItemShare = 0
  } = params;

  const actualUnits = Math.max(0, rawActual);
  const estimatedUnits = Math.max(0, rawEstimated);
  const unexplainedUnits = actualUnits - estimatedUnits;
  const absoluteDifference = Math.abs(unexplainedUnits);

  if (!hasOfficialActual && actualUnits === 0) {
    return {
      utilityType,
      periodStart,
      periodEnd,
      actualUnits: 0,
      estimatedUnits,
      unexplainedUnits: -estimatedUnits,
      absoluteDifference: estimatedUnits,
      coveragePercent: 0,
      variancePercent: 0,
      confidence: "low",
      status: "no_actual_data",
      explanation:
        "No actual meter reading or official bill is available for this period yet. Add meter readings or a bill to compare against your inventory estimate.",
      possibleFactors: []
    };
  }

  let coveragePercent = 0;
  let variancePercent = 0;

  if (actualUnits === 0 && estimatedUnits === 0) {
    coveragePercent = 100;
    variancePercent = 0;
  } else if (actualUnits === 0) {
    coveragePercent = 0;
    variancePercent = -100;
  } else {
    coveragePercent = (estimatedUnits / actualUnits) * 100;
    variancePercent = (unexplainedUnits / actualUnits) * 100;
  }

  const absVarPct = Math.abs(variancePercent);
  let status: ReconciliationResult["status"] = "matched";
  if (actualUnits === 0 && estimatedUnits === 0) {
    status = "matched";
  } else if (unexplainedUnits > Math.max(0.5, actualUnits * 0.1)) {
    status = "unexplained_surplus";
  } else if (unexplainedUnits < -Math.max(0.5, actualUnits * 0.1)) {
    status = "overestimated";
  }

  let confidence: ReconciliationResult["confidence"] = "low";
  if (hasOfficialActual && absVarPct <= 15 && measuredItemShare >= 0.3) {
    confidence = "high";
  } else if (hasOfficialActual && absVarPct <= 25) {
    confidence = "medium";
  }

  const unitLabel = utilityType === "electricity" ? "kWh" : "m³";
  let explanation = "";
  const possibleFactors: string[] = [];

  if (status === "matched") {
    explanation = `Your estimated ${utilityType === "electricity" ? "appliance" : "water activity"} model explains ${coveragePercent.toFixed(1)}% of actual usage (${estimatedUnits.toFixed(2)} vs ${actualUnits.toFixed(2)} ${unitLabel}).`;
  } else if (status === "unexplained_surplus") {
    explanation = `Actual ${utilityType} usage (${actualUnits.toFixed(2)} ${unitLabel}) exceeds your modeled inventory (${estimatedUnits.toFixed(2)} ${unitLabel}) by ${unexplainedUnits.toFixed(2)} ${unitLabel} (${variancePercent.toFixed(1)}% unexplained).`;
    if (utilityType === "electricity") {
      possibleFactors.push(
        "Unrecorded or seasonal appliances not yet listed in inventory",
        "Actual daily operating hours higher than assumed schedules",
        "Continuous standby or power-adapter loads across sockets",
        "Nameplate or preset wattage differing from real operating draw"
      );
    } else {
      possibleFactors.push(
        "Unrecorded outdoor, cleaning, tank-overflow or guest water uses",
        "Tap/shower flow rates higher than assumed L/min (use Flow Calibration Calculator)",
        "Higher daily usage frequency or longer shower durations",
        "Possible slow dripping taps or cistern seepage (consider running the Leak Detection check)"
      );
    }
  } else {
    explanation = `Your modeled inventory (${estimatedUnits.toFixed(2)} ${unitLabel}) is higher than actual meter consumption (${actualUnits.toFixed(2)} ${unitLabel}) by ${absoluteDifference.toFixed(2)} ${unitLabel}.`;
    if (utilityType === "electricity") {
      possibleFactors.push(
        "Inverter appliances (AC, fridge) running below rated nameplate watts",
        "Appliances used fewer hours or days per week than scheduled",
        "Duty cycle may be lower than modeled"
      );
    } else {
      possibleFactors.push(
        "Household members away on some days during the billing cycle",
        "Actual tap/shower flow rates or flush volumes lower than preset estimates"
      );
    }
  }

  return {
    utilityType,
    periodStart,
    periodEnd,
    actualUnits,
    estimatedUnits,
    unexplainedUnits,
    absoluteDifference,
    coveragePercent,
    variancePercent,
    confidence,
    status,
    explanation,
    possibleFactors
  };
}
