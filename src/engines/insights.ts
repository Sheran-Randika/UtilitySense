import {
  Appliance,
  Bill,
  ConsumptionEvent,
  InsightItem,
  TariffVersion,
  WaterActivity,
} from "@/types/models";
import { calculateInventoryConsumptionSummary } from "@/engines/electricityConsumption";
import { calculateElectricityBill } from "@/engines/electricityTariff";
import { calculateWaterInventorySummary } from "@/engines/waterConsumption";
import { reconcileConsumption } from "@/engines/reconciliation";
import { generateId, roundCurrency } from "@/utils/formatters";
import { nowIso } from "@/utils/dates";

export function generateSmartInsights(params: {
  householdId: string;
  electricityBills: Bill[];
  waterBills: Bill[];
  appliances: Appliance[];
  waterActivities: WaterActivity[];
  events: ConsumptionEvent[];
  electricityTariffVersions: TariffVersion[];
  electricityTariffPlanId: string;
  waterTariffVersions: TariffVersion[];
  waterTariffPlanId: string;
  occupantsCount: number;
}): InsightItem[] {
  const {
    householdId,
    electricityBills,
    waterBills,
    appliances,
    waterActivities,
    events,
    electricityTariffVersions,
    electricityTariffPlanId,
    occupantsCount,
  } = params;

  const insights: InsightItem[] = [];
  const ts = nowIso();

  const sortedElec = [...electricityBills].sort((a, b) =>
    b.billingEndDate.localeCompare(a.billingEndDate),
  );
  const sortedWater = [...waterBills].sort((a, b) =>
    b.billingEndDate.localeCompare(a.billingEndDate),
  );

  // 1. Overdue or Unpaid previous balance warnings
  for (const bill of [...sortedElec, ...sortedWater]) {
    if (bill.paymentStatus === "overdue") {
      const remaining = Math.max(0, bill.totalPayable - bill.paidAmount);
      insights.push({
        id: generateId("ins"),
        householdId,
        utilityType: bill.utilityType,
        title: `Overdue ${bill.utilityType} bill (${bill.providerName})`,
        severity: "critical",
        statusLabel: "confirmed",
        confidence: "high",
        supportingData: `Due ${bill.dueDate}; outstanding ${roundCurrency(remaining).toFixed(2)} LKR.`,
        reasoning:
          "Recorded bill due date has passed with unpaid balance remaining.",
        possibleCause:
          "Unsettled balance may accrue late surcharges and carry over into next month's payable amount.",
        financialImpactLkr: roundCurrency(remaining),
        recommendedAction:
          "Record or settle the outstanding balance on the Payments page.",
        relatedEntityType: "bill",
        relatedEntityId: bill.id,
        generatedAt: ts,
        createdAt: ts,
        updatedAt: ts,
      });
    }
    if (bill.previousOutstandingBalance > 0) {
      insights.push({
        id: generateId("ins"),
        householdId,
        utilityType: bill.utilityType,
        title: `Previous arrears included in ${bill.utilityType} payable total`,
        severity: "warning",
        statusLabel: "confirmed",
        confidence: "high",
        supportingData: `Current period charges: Rs. ${bill.currentPeriodTotal.toFixed(2)}; Prior arrears: Rs. ${bill.previousOutstandingBalance.toFixed(2)}.`,
        reasoning:
          "Total payable exceeds current-period energy/water charges because an unpaid previous balance was brought forward.",
        possibleCause: "Carried-forward balance from prior cycle.",
        financialImpactLkr: bill.previousOutstandingBalance,
        recommendedAction:
          "Track current-period utility cost separately from arrears in Bill History.",
        relatedEntityType: "bill",
        relatedEntityId: bill.id,
        generatedAt: ts,
        createdAt: ts,
        updatedAt: ts,
      });
      break;
    }
  }

  // 2. Electricity Period-over-Period Normalized Comparison + Decomposition
  if (sortedElec.length >= 2) {
    const curr = sortedElec[0];
    const prev = sortedElec[1];
    const currDaily = curr.consumedUnits / Math.max(1, curr.billingDays);
    const prevDaily = prev.consumedUnits / Math.max(1, prev.billingDays);
    const dailyPctChange =
      prevDaily > 0 ? ((currDaily - prevDaily) / prevDaily) * 100 : 0;
    const billCostDelta = curr.currentPeriodTotal - prev.currentPeriodTotal;

    // Separate billing length effect & tariff threshold / rate effect
    const prevAtCurrentTariff = calculateElectricityBill({
      units: prev.consumedUnits,
      billingDays: curr.billingDays,
      startDate: curr.billingStartDate,
      endDate: curr.billingEndDate,
      versions: electricityTariffVersions,
      tariffPlanId: electricityTariffPlanId,
    });
    const rateOrLengthDelta =
      prevAtCurrentTariff.totalBill - prev.currentPeriodTotal;
    const volumeImpact =
      curr.currentPeriodTotal - prevAtCurrentTariff.totalBill;

    if (dailyPctChange >= 10 || billCostDelta >= 500) {
      const crossed180 = curr.consumedUnits > 180 && prev.consumedUnits <= 180;
      const crossed60 = curr.consumedUnits > 60 && prev.consumedUnits <= 60;

      const elecSummary = calculateInventoryConsumptionSummary(
        appliances.filter((a) => a.isActive),
        [],
        curr.billingStartDate,
        curr.billingEndDate,
        curr.energyOrUsageCharge,
      );
      const topAppliance = elecSummary.items[0];
      const coincidingEvent = events.find(
        (e) =>
          (e.utilityType === "electricity" || e.utilityType === "both") &&
          e.startDate >= curr.billingStartDate &&
          e.startDate <= curr.billingEndDate,
      );

      const causes: string[] = [];
      if (dailyPctChange >= 10) {
        causes.push(
          `Daily usage rose ${dailyPctChange.toFixed(1)}% (${prevDaily.toFixed(2)} → ${currDaily.toFixed(2)} kWh/day)`,
        );
      }
      if (curr.billingDays > prev.billingDays + 2) {
        causes.push(
          `Longer billing cycle (${prev.billingDays} → ${curr.billingDays} days)`,
        );
      }
      if (crossed180) {
        causes.push(
          "Crossing 180 kWh/month shifted the entire 0–180 block to Rs. 32.50/kWh plus Rs. 100/kWh above 180 and Rs. 2,500 fixed charge",
        );
      } else if (crossed60) {
        causes.push(
          "Crossing 60 kWh/month shifted the low-user slab (Rs. 5–9/kWh) to normal domestic slabs (Rs. 14+/kWh)",
        );
      }
      if (coincidingEvent) {
        causes.push(
          `Coincided with logged event "${coincidingEvent.title}" (${coincidingEvent.startDate}) - note: coincidence does not prove causation`,
        );
      }

      insights.push({
        id: generateId("ins"),
        householdId,
        utilityType: "electricity",
        title:
          crossed180 || crossed60
            ? `Electricity bill jumped after crossing ${crossed180 ? "180 kWh" : "60 kWh"} threshold`
            : `Daily electricity usage increased by ${dailyPctChange.toFixed(1)}%`,
        severity: crossed180 || dailyPctChange >= 20 ? "critical" : "warning",
        statusLabel: topAppliance ? "estimated" : "confirmed",
        confidence: topAppliance ? "medium" : "high",
        supportingData: `Current: ${curr.consumedUnits.toFixed(1)} kWh (${curr.billingDays}d, ${currDaily.toFixed(2)} kWh/day, Rs. ${curr.currentPeriodTotal.toFixed(2)}) vs Previous: ${prev.consumedUnits.toFixed(1)} kWh (${prev.billingDays}d, ${prevDaily.toFixed(2)} kWh/day, Rs. ${prev.currentPeriodTotal.toFixed(2)}).`,
        reasoning: `Normalized daily consumption changed by ${dailyPctChange.toFixed(1)}%. Estimated volume effect: Rs. ${volumeImpact.toFixed(0)}; cycle length/rate/fixed-charge difference: Rs. ${rateOrLengthDelta.toFixed(0)}.`,
        possibleCause:
          causes.join(". ") +
          (topAppliance
            ? `. Top modeled consumer is "${topAppliance.name}" (${topAppliance.sharePercent.toFixed(1)}% share, ${topAppliance.totalPeriodKwh.toFixed(1)} kWh).`
            : "."),
        financialImpactLkr:
          billCostDelta > 0 ? roundCurrency(billCostDelta) : undefined,
        recommendedAction: crossed180
          ? "Reducing monthly usage back to ≤180 kWh avoids the Rs. 100/kWh surcharge and drops the fixed charge from Rs. 2,500 to Rs. 1,500."
          : topAppliance
            ? `Review "${topAppliance.name}" daily operating hours in the What-If Simulator.`
            : "Review active appliances and daily operating schedules.",
        relatedEntityType: topAppliance ? "appliance" : "bill",
        relatedEntityId: topAppliance?.applianceId ?? curr.id,
        generatedAt: ts,
        createdAt: ts,
        updatedAt: ts,
      });
    }
  }

  // 3. Water Period-over-Period Normalized Comparison
  if (sortedWater.length >= 2) {
    const curr = sortedWater[0];
    const prev = sortedWater[1];
    const currDailyL =
      (curr.consumedUnits * 1000) / Math.max(1, curr.billingDays);
    const prevDailyL =
      (prev.consumedUnits * 1000) / Math.max(1, prev.billingDays);
    const pct =
      prevDailyL > 0 ? ((currDailyL - prevDailyL) / prevDailyL) * 100 : 0;

    if (pct >= 15) {
      const waterSummary = calculateWaterInventorySummary(
        waterActivities.filter((a) => a.isActive),
        [],
        occupantsCount,
        curr.billingStartDate,
        curr.billingEndDate,
        curr.energyOrUsageCharge,
      );
      const topWater = waterSummary.items[0];
      insights.push({
        id: generateId("ins"),
        householdId,
        utilityType: "water",
        title: `Daily water consumption rose ${pct.toFixed(1)}%`,
        severity: pct >= 30 ? "critical" : "warning",
        statusLabel: "confirmed",
        confidence: "high",
        supportingData: `${currDailyL.toFixed(0)} L/day (${curr.consumedUnits.toFixed(2)} m³ in ${curr.billingDays}d) vs ${prevDailyL.toFixed(0)} L/day previously.`,
        reasoning:
          "Day-normalized water volume increased significantly compared with the prior billing cycle.",
        possibleCause: topWater
          ? `Highest modeled activity is "${topWater.name}" (${topWater.sharePercent.toFixed(1)}% of modeled use). Increases can also come from guests, gardening, tank overflows, or slow undetected seepage.`
          : "Increased outdoor/laundry use, additional household guests, or unrecorded dripping fixtures.",
        financialImpactLkr:
          curr.currentPeriodTotal > prev.currentPeriodTotal
            ? roundCurrency(curr.currentPeriodTotal - prev.currentPeriodTotal)
            : undefined,
        recommendedAction:
          "Run a 1–2 hour zero-use Meter Leak Check in the Water Leak Detection Assistant to rule out hidden plumbing seepage.",
        relatedEntityType: "bill",
        relatedEntityId: curr.id,
        generatedAt: ts,
        createdAt: ts,
        updatedAt: ts,
      });
    }
  }

  // 4. Standby & High-Impact Appliance Check + Reconciliation Check
  if (appliances.length > 0 && sortedElec.length > 0) {
    const latest = sortedElec[0];
    const elecSum = calculateInventoryConsumptionSummary(
      appliances.filter((a) => a.isActive),
      [],
      latest.billingStartDate,
      latest.billingEndDate,
      latest.energyOrUsageCharge,
    );

    if (elecSum.totalStandbyKwh >= 5) {
      insights.push({
        id: generateId("ins"),
        householdId,
        utilityType: "electricity",
        title: `Continuous standby loads use ~${elecSum.totalStandbyKwh.toFixed(1)} kWh/month`,
        severity: "info",
        statusLabel: "estimated",
        confidence: "medium",
        supportingData: `Modeled non-operating standby energy across plugged-in electronics totals ${elecSum.totalStandbyKwh.toFixed(2)} kWh over ${latest.billingDays} days.`,
        reasoning:
          "Standby power is computed separately during off-hours when devices remain connected.",
        possibleCause:
          "TVs, AC standby boards, desktop PCs, microwave clocks, and chargers left switched on at wall outlets.",
        recommendedAction:
          "Switch off standby devices at the wall socket or simulate zero-standby savings in the What-If Simulator.",
        generatedAt: ts,
        createdAt: ts,
        updatedAt: ts,
      });
    }

    const elecRecon = reconcileConsumption({
      utilityType: "electricity",
      periodStart: latest.billingStartDate,
      periodEnd: latest.billingEndDate,
      actualUnits: latest.consumedUnits,
      estimatedUnits: elecSum.totalPeriodKwh,
      hasOfficialActual: true,
    });

    if (elecRecon.status === "unexplained_surplus") {
      insights.push({
        id: generateId("ins"),
        householdId,
        utilityType: "electricity",
        title: `${elecRecon.unexplainedUnits.toFixed(1)} kWh of electricity is not yet explained by inventory`,
        severity: "warning",
        statusLabel: "possible",
        confidence: elecRecon.confidence,
        supportingData: `Billed: ${latest.consumedUnits.toFixed(1)} kWh vs Modeled inventory: ${elecSum.totalPeriodKwh.toFixed(1)} kWh (${elecRecon.coveragePercent.toFixed(1)}% coverage).`,
        reasoning:
          "Actual consumption exceeds modeled appliance consumption over the exact same billing window.",
        possibleCause:
          "Likely stems from unrecorded devices (e.g., water pump, iron, kettle, outdoor lights), longer actual daily hours, or nameplate wattage variance.",
        recommendedAction:
          "Review missing devices or calibrate operating hours in Electrical Appliances.",
        generatedAt: ts,
        createdAt: ts,
        updatedAt: ts,
      });
    }
  }

  // 5. Water Reconciliation Check
  if (waterActivities.length > 0 && sortedWater.length > 0) {
    const latestW = sortedWater[0];
    const wSum = calculateWaterInventorySummary(
      waterActivities.filter((a) => a.isActive),
      [],
      occupantsCount,
      latestW.billingStartDate,
      latestW.billingEndDate,
      latestW.energyOrUsageCharge,
    );
    const wRecon = reconcileConsumption({
      utilityType: "water",
      periodStart: latestW.billingStartDate,
      periodEnd: latestW.billingEndDate,
      actualUnits: latestW.consumedUnits,
      estimatedUnits: wSum.totalCubicMetres,
      hasOfficialActual: true,
    });

    if (wRecon.status === "unexplained_surplus") {
      insights.push({
        id: generateId("ins"),
        householdId,
        utilityType: "water",
        title: `${wRecon.unexplainedUnits.toFixed(2)} m³ (${(wRecon.unexplainedUnits * 1000).toFixed(0)} L) unexplained water variance`,
        severity: wRecon.variancePercent > 25 ? "warning" : "info",
        statusLabel: "possible",
        confidence: wRecon.confidence,
        supportingData: `Actual: ${latestW.consumedUnits.toFixed(2)} m³ vs Modeled activities: ${wSum.totalCubicMetres.toFixed(2)} m³ (${wRecon.coveragePercent.toFixed(1)}% explained).`,
        reasoning: "Metered water usage exceeds modeled household activities.",
        possibleCause:
          "May indicate unrecorded gardening/cleaning/tank overflow, higher tap flow rates, or a potential slow leak that warrants checking.",
        recommendedAction:
          "Calibrate tap/shower flow rates or run a guided Leak Detection meter test.",
        generatedAt: ts,
        createdAt: ts,
        updatedAt: ts,
      });
    }
  }

  // 6. Inefficient legacy lighting check
  const incandescentOrCfl = appliances.filter(
    (a) =>
      a.isActive &&
      (a.category === "incandescent_bulb" || a.category === "cfl_bulb"),
  );
  if (incandescentOrCfl.length > 0) {
    const target = incandescentOrCfl[0];
    insights.push({
      id: generateId("ins"),
      householdId,
      utilityType: "electricity",
      title: `Legacy lighting (${target.name}) can be upgraded to LED`,
      severity: "info",
      statusLabel: "estimated",
      confidence: "medium",
      supportingData: `${target.quantity} × ${target.ratedWatts}W ${target.category.replace("_", " ")} running ${target.schedule.dailyOperatingHours}h/day.`,
      reasoning:
        "Equivalent 9W LED bulbs deliver similar illumination at substantially lower wattage.",
      possibleCause:
        "Legacy incandescent or CFL fixtures draw 2x–6x more power than modern LEDs.",
      recommendedAction:
        "Simulate upgrading to 9W LEDs in the What-If Simulator or Appliance Replacement Planner.",
      relatedEntityType: "appliance",
      relatedEntityId: target.id,
      generatedAt: ts,
      createdAt: ts,
      updatedAt: ts,
    });
  }

  return insights;
}
