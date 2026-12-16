import {
  Appliance,
  ApplianceCategory,
  ApplianceHistory,
  ApplianceUsageLog,
  Bill,
  ConsumptionEvent,
  HouseholdMember,
  MeterReading,
  Room,
  TariffVersion,
  WaterActivity,
  WaterActivityHistory,
  WaterActivityLog,
} from "@/types/models";
import {
  calculateHouseholdElectricity,
  HouseholdElectricityResult,
  identifyPeakBand,
} from "@/engines/applianceEnergy";
import {
  calculateHouseholdWater,
  HouseholdWaterResult,
} from "@/engines/waterUsage";
import {
  calculateElectricityBill,
  calculateElectricitySavingsDelta,
  selectTariffVersionForDate,
} from "@/engines/electricityTariff";
import { calculateWaterBill } from "@/engines/waterTariff";
import {
  reconcileConsumption,
  ReconciliationResult,
} from "@/engines/reconciliation";
import {
  assessApplianceInputs,
  assessWaterActivityInputs,
  QualityIssue,
  rankIssues,
  summarizeSourceQuality,
  UtilityQualitySummary,
} from "@/engines/dataQuality";
import {
  analyzeBillChange,
  PeriodItemEstimate,
  RootCauseResult,
} from "@/engines/rootCause";

/**
 * Typical monthly kWh for commonly missed appliances (illustrative Sri Lankan household figures,
 * used ONLY to suggest what might be missing - never added to any estimate).
 */
export const COMMONLY_MISSED_APPLIANCES: Array<{
  category: ApplianceCategory;
  label: string;
  typicalMonthlyKwh: number;
  hint: string;
}> = [
  {
    category: "refrigerator",
    label: "Refrigerator",
    typicalMonthlyKwh: 35,
    hint: "Runs 24 h a day; easy to forget because it is always on.",
  },
  {
    category: "water_pump",
    label: "Water pump",
    typicalMonthlyKwh: 15,
    hint: "Tank-filling pumps run in short bursts several times a day.",
  },
  {
    category: "water_heater",
    label: "Water heater / geyser",
    typicalMonthlyKwh: 40,
    hint: "Instant or storage heaters draw 2–4.5 kW.",
  },
  {
    category: "television",
    label: "Television",
    typicalMonthlyKwh: 12,
    hint: "Include set-top boxes and standby.",
  },
  {
    category: "rice_cooker",
    label: "Rice cooker",
    typicalMonthlyKwh: 12,
    hint: "Keep-warm mode adds energy after cooking.",
  },
  {
    category: "electric_kettle",
    label: "Electric kettle",
    typicalMonthlyKwh: 10,
    hint: "1.5–2.2 kW for a few minutes per boil.",
  },
  {
    category: "iron",
    label: "Clothes iron",
    typicalMonthlyKwh: 6,
    hint: "1–2 kW while heating.",
  },
  {
    category: "washing_machine",
    label: "Washing machine",
    typicalMonthlyKwh: 6,
    hint: "Higher with hot-water cycles.",
  },
  {
    category: "router",
    label: "Wi-Fi router / ONT",
    typicalMonthlyKwh: 5,
    hint: "Small but continuous 24 h load.",
  },
  {
    category: "cctv_system",
    label: "CCTV / DVR",
    typicalMonthlyKwh: 15,
    hint: "Continuous recorder and cameras.",
  },
  {
    category: "microwave_oven",
    label: "Microwave oven",
    typicalMonthlyKwh: 6,
    hint: "Plus clock standby.",
  },
  {
    category: "phone_charger",
    label: "Phone/laptop chargers",
    typicalMonthlyKwh: 2,
    hint: "Several chargers left plugged in.",
  },
];

const ELECTRICITY_THRESHOLDS = [60, 180];

export interface MissingApplianceSuggestion {
  category: ApplianceCategory;
  label: string;
  typicalPeriodKwh: number;
  hint: string;
  fitsUnexplained: boolean;
}

export interface ElectricityInvestigationReport {
  bill: Bill;
  periodStart: string;
  periodEnd: string;
  billingDays: number;
  actualUnits: number;
  actualSource: "meter_readings_on_bill" | "bill_units";
  meterCheck?: {
    previousReading: number;
    currentReading: number;
    difference: number;
    matchesBillUnits: boolean;
  };
  estimate: HouseholdElectricityResult;
  reconciliation: ReconciliationResult;
  unexplainedUnits: number;
  coveragePercent: number;
  overestimated: boolean;
  overestimationWarning?: string;
  standby: {
    kwh: number;
    sharePercent: number;
    top: Array<{ name: string; kwh: number }>;
  };
  missingAppliances: MissingApplianceSuggestion[];
  questionableAssumptions: QualityIssue[];
  quality: UtilityQualitySummary;
  peakBand: ReturnType<typeof identifyPeakBand>;
  modeledBillAtActual: number;
  modeledBillAtEstimate: number;
  investigationSteps: string[];
  rootCause?: RootCauseResult;
  previousBill?: Bill;
  disclaimer: string;
}

const DISCLAIMER =
  "Appliance figures are estimates from your inventory and schedules unless marked as measured. Only the utility meter reading is a direct measurement of household consumption.";

function itemsToPeriodEstimates(
  result: HouseholdElectricityResult,
  appliances: Appliance[],
): PeriodItemEstimate[] {
  const byId = new Map(appliances.map((a) => [a.id, a]));
  return result.items.map((i) => ({
    id: i.applianceId,
    name: i.name,
    units: i.totalKwh,
    days: Math.max(1, i.totalDays),
    primarySource: i.primarySource,
    measuredFraction: i.totalDays > 0 ? i.loggedDays / i.totalDays : 0,
    backfilledFraction: i.totalDays > 0 ? i.backfilledDays / i.totalDays : 0,
    absent: i.totalKwh <= 0,
    installationDate: byId.get(i.applianceId)?.installationDate,
  }));
}

/** Electricity bill investigation for the exact billing period of a recorded bill. */
export function investigateElectricityBill(params: {
  bill: Bill;
  previousBill?: Bill;
  appliances: Appliance[];
  history: ApplianceHistory[];
  logs: ApplianceUsageLog[];
  rooms: Room[];
  events: ConsumptionEvent[];
  tariffVersions: TariffVersion[];
  tariffPlanId: string;
  includeTaxes: boolean;
}): ElectricityInvestigationReport {
  const {
    bill,
    previousBill,
    appliances,
    history,
    logs,
    rooms,
    events,
    tariffVersions,
    tariffPlanId,
    includeTaxes,
  } = params;
  const start = bill.billingStartDate;
  const end = bill.billingEndDate;
  const days = Math.max(1, bill.billingDays);

  let actualUnits = bill.consumedUnits;
  let actualSource: ElectricityInvestigationReport["actualSource"] =
    "bill_units";
  let meterCheck: ElectricityInvestigationReport["meterCheck"];
  if (
    bill.previousReading !== undefined &&
    bill.currentReading !== undefined &&
    !bill.readingGapReplaced
  ) {
    const diff = bill.currentReading - bill.previousReading;
    if (diff >= 0) {
      meterCheck = {
        previousReading: bill.previousReading,
        currentReading: bill.currentReading,
        difference: diff,
        matchesBillUnits: Math.abs(diff - bill.consumedUnits) < 0.5,
      };
      actualUnits = diff;
      actualSource = "meter_readings_on_bill";
    }
  }

  const priceOpts = {
    billingDays: days,
    startDate: start,
    endDate: end,
    versions: tariffVersions,
    tariffPlanId,
    includeTaxes,
  };
  const pre = calculateHouseholdElectricity({
    appliances,
    rooms,
    periodStart: start,
    periodEnd: end,
    history,
    logs,
  });
  const estimate = calculateHouseholdElectricity({
    appliances,
    rooms,
    periodStart: start,
    periodEnd: end,
    history,
    logs,
    energyChargeToAllocate: bill.energyOrUsageCharge,
    // Marginal saving is computed on the ACTUAL metered consumption, which is what the bill is based on.
    marginalSavingsFn: (_baseline, saved) =>
      calculateElectricitySavingsDelta({
        baselineUnits: Math.max(actualUnits, pre.totalKwh),
        savedUnits: saved,
        ...priceOpts,
      }).billSavingsLkr,
  });

  const measuredKwh =
    (estimate.sourceBreakdown.appliance_measurement ?? 0) +
    (estimate.sourceBreakdown.energy_label ?? 0);
  const reconciliation = reconcileConsumption({
    utilityType: "electricity",
    periodStart: start,
    periodEnd: end,
    actualUnits,
    estimatedUnits: estimate.totalKwh,
    hasOfficialActual: true,
    measuredItemShare:
      estimate.totalKwh > 0 ? measuredKwh / estimate.totalKwh : 0,
  });
  const unexplainedUnits = actualUnits - estimate.totalKwh;
  const overestimated = reconciliation.status === "overestimated";

  const activeCats = new Set(
    estimate.items.filter((i) => i.totalKwh > 0).map((i) => i.category),
  );
  const missingAppliances: MissingApplianceSuggestion[] =
    unexplainedUnits > Math.max(2, actualUnits * 0.05)
      ? COMMONLY_MISSED_APPLIANCES.filter((m) => !activeCats.has(m.category))
          .map((m) => {
            const typicalPeriodKwh = (m.typicalMonthlyKwh * days) / 30;
            return {
              ...m,
              typicalPeriodKwh,
              fitsUnexplained: typicalPeriodKwh <= unexplainedUnits * 1.2,
            };
          })
          .sort(
            (a, b) =>
              Number(b.fitsUnexplained) - Number(a.fitsUnexplained) ||
              b.typicalPeriodKwh - a.typicalPeriodKwh,
          )
      : [];

  const issues = rankIssues(appliances.flatMap(assessApplianceInputs));
  const highIssueIds = new Set(
    issues.filter((i) => i.severity === "high").map((i) => i.entityId),
  );
  const quality = summarizeSourceQuality(
    estimate.sourceBreakdown,
    appliances.filter((a) => a.isActive).length,
    appliances.filter((a) => a.isActive && highIssueIds.has(a.id)).length,
  );

  const standbyTop = [...estimate.items]
    .filter((i) => i.standbyKwh > 0)
    .sort((a, b) => b.standbyKwh - a.standbyKwh)
    .slice(0, 5)
    .map((i) => ({ name: i.name, kwh: i.standbyKwh }));

  const modeledBillAtActual = calculateElectricityBill({
    units: actualUnits,
    ...priceOpts,
  }).totalBill;
  const modeledBillAtEstimate = calculateElectricityBill({
    units: estimate.totalKwh,
    ...priceOpts,
  }).totalBill;

  const steps: string[] = [];
  if (estimate.items.length === 0) {
    steps.push(
      "Register your electrical appliances so consumption can be attributed.",
    );
  }
  if (unexplainedUnits > Math.max(2, actualUnits * 0.1)) {
    steps.push(
      `About ${unexplainedUnits.toFixed(1)} kWh is not explained by your inventory. Walk room by room and check for unregistered appliances (see suggestions).`,
    );
    steps.push(
      "Check whether actual operating hours are longer than your schedules, especially for air conditioners, water heaters and pumps.",
    );
    steps.push(
      "Turn everything off and watch the meter for 10–15 minutes. Any movement points to a hidden continuous load (pump, outdoor lights, faulty wiring). Ask a licensed electrician to inspect fixed wiring.",
    );
  }
  if (overestimated) {
    steps.push(
      `Your inventory estimate is ${Math.abs(unexplainedUnits).toFixed(1)} kWh higher than the meter. Review appliances modeled at full rated power and reduce over-stated hours or duty cycles.`,
    );
  }
  if (issues.some((i) => i.severity === "high")) {
    steps.push(
      "Fix the high-priority input gaps listed under questionable assumptions.",
    );
  }
  const top = estimate.items[0];
  if (
    top &&
    top.totalKwh > 0 &&
    top.primarySource !== "appliance_measurement"
  ) {
    steps.push(
      `Measure "${top.name}" with a plug-in energy monitor (if plug-connected) to confirm the largest estimate.`,
    );
  }
  if (meterCheck && !meterCheck.matchesBillUnits) {
    steps.push(
      `The bill's meter readings (${meterCheck.previousReading}  ${meterCheck.currentReading} = ${meterCheck.difference} kWh) do not match the billed units (${bill.consumedUnits} kWh). Check for an estimated reading or a data entry error.`,
    );
  }
  if (steps.length === 0) {
    steps.push(
      "Your inventory explains this bill well. Use the simulator to test reductions on the largest consumers.",
    );
  }

  let rootCause: RootCauseResult | undefined;
  if (previousBill) {
    const prevEstimate = calculateHouseholdElectricity({
      appliances,
      rooms,
      periodStart: previousBill.billingStartDate,
      periodEnd: previousBill.billingEndDate,
      history,
      logs,
    });
    const prevVersion = selectTariffVersionForDate(
      tariffVersions,
      tariffPlanId,
      previousBill.billingStartDate,
    );
    rootCause = analyzeBillChange({
      previousBill,
      currentBill: { ...bill, consumedUnits: actualUnits },
      previousItems: itemsToPeriodEstimates(prevEstimate, appliances),
      currentItems: itemsToPeriodEstimates(estimate, appliances),
      events,
      thresholds: ELECTRICITY_THRESHOLDS,
      price: (units, d, tariff) => {
        const res =
          tariff === "previous" && prevVersion
            ? calculateElectricityBill({
                units,
                billingDays: d,
                versions: [prevVersion],
                tariffPlanId,
                includeTaxes: false,
              })
            : calculateElectricityBill({
                units,
                billingDays: d,
                startDate: start,
                endDate: end,
                versions: tariffVersions,
                tariffPlanId,
                includeTaxes: false,
              });
        return {
          energyCharge: res.energyCharge,
          fixedCharge: res.fixedCharge,
          totalBeforeTax: res.subtotalBeforeTax,
        };
      },
    });
  }

  return {
    bill,
    periodStart: start,
    periodEnd: end,
    billingDays: days,
    actualUnits,
    actualSource,
    meterCheck,
    estimate,
    reconciliation,
    unexplainedUnits,
    coveragePercent: reconciliation.coveragePercent,
    overestimated,
    overestimationWarning: overestimated
      ? `Estimated appliance consumption (${estimate.totalKwh.toFixed(1)} kWh) is higher than the metered ${actualUnits.toFixed(1)} kWh by ${Math.abs(unexplainedUnits).toFixed(1)} kWh. Some schedules, wattages or duty cycles are probably overstated.`
      : undefined,
    standby: {
      kwh: estimate.standbyKwh,
      sharePercent:
        estimate.totalKwh > 0
          ? (estimate.standbyKwh / estimate.totalKwh) * 100
          : 0,
      top: standbyTop,
    },
    missingAppliances,
    questionableAssumptions: issues,
    quality,
    peakBand: identifyPeakBand(estimate),
    modeledBillAtActual,
    modeledBillAtEstimate,
    investigationSteps: steps,
    rootCause,
    previousBill,
    disclaimer: DISCLAIMER,
  };
}

export interface WaterInvestigationReport {
  bill: Bill;
  periodStart: string;
  periodEnd: string;
  billingDays: number;
  actualLitres: number;
  estimatedLitres: number;
  unexplainedLitres: number;
  coveragePercent: number;
  overestimated: boolean;
  estimate: HouseholdWaterResult;
  reconciliation: ReconciliationResult;
  perPersonLitresPerDay: number;
  quality: UtilityQualitySummary;
  questionableAssumptions: QualityIssue[];
  savingsOpportunities: Array<{
    label: string;
    litresSaved: number;
    billSavingsLkr: number;
    explanation: string;
  }>;
  potentialReasons: string[];
  investigationSteps: string[];
  chargeBreakdown: {
    usage: number;
    service: number;
    sewerage: number;
    taxes: number;
    outstanding: number;
    adjustments: number;
  };
  rootCause?: RootCauseResult;
  previousBill?: Bill;
  disclaimer: string;
}

export function investigateWaterBill(params: {
  bill: Bill;
  previousBill?: Bill;
  activities: WaterActivity[];
  history: WaterActivityHistory[];
  logs: WaterActivityLog[];
  rooms: Room[];
  members: HouseholdMember[];
  occupantsCount: number;
  events: ConsumptionEvent[];
  tariffVersions: TariffVersion[];
  tariffPlanId: string;
  includeVat: boolean;
  seweragePercent: number;
  readings?: MeterReading[];
}): WaterInvestigationReport {
  const {
    bill,
    previousBill,
    activities,
    history,
    logs,
    rooms,
    members,
    occupantsCount,
    events,
    tariffVersions,
    tariffPlanId,
    includeVat,
    seweragePercent,
  } = params;
  const start = bill.billingStartDate;
  const end = bill.billingEndDate;
  const days = Math.max(1, bill.billingDays);
  const actualM3 =
    bill.previousReading !== undefined &&
    bill.currentReading !== undefined &&
    !bill.readingGapReplaced &&
    bill.currentReading >= bill.previousReading
      ? bill.currentReading - bill.previousReading
      : bill.consumedUnits;
  const actualLitres = actualM3 * 1000;

  const estimate = calculateHouseholdWater({
    activities,
    rooms,
    members,
    occupantsCount,
    periodStart: start,
    periodEnd: end,
    history,
    logs,
    usageChargeToAllocate: bill.energyOrUsageCharge,
  });
  const reconciliation = reconcileConsumption({
    utilityType: "water",
    periodStart: start,
    periodEnd: end,
    actualUnits: actualM3,
    estimatedUnits: estimate.totalCubicMetres,
    hasOfficialActual: true,
    measuredItemShare:
      estimate.totalLitres > 0
        ? (estimate.sourceBreakdown.appliance_measurement ?? 0) /
          estimate.totalLitres
        : 0,
  });
  const unexplainedLitres = actualLitres - estimate.totalLitres;

  const issues = rankIssues(activities.flatMap(assessWaterActivityInputs));
  const highIds = new Set(
    issues.filter((i) => i.severity === "high").map((i) => i.entityId),
  );
  const quality = summarizeSourceQuality(
    estimate.sourceBreakdown,
    activities.filter((a) => a.isActive).length,
    activities.filter((a) => a.isActive && highIds.has(a.id)).length,
  );

  const priceOpts = {
    billingDays: days,
    startDate: start,
    endDate: end,
    versions: tariffVersions,
    tariffPlanId,
    includeVat,
    seweragePercent,
  };
  const baseline = calculateWaterBill({
    unitsM3: actualM3,
    ...priceOpts,
  }).totalBill;
  const savingsOpportunities: WaterInvestigationReport["savingsOpportunities"] =
    [];
  for (const item of estimate.items
    .filter((i) => !i.supplyOnly && i.totalLitres > 0)
    .slice(0, 4)) {
    const act = activities.find((a) => a.id === item.activityId);
    if (!act) continue;
    let fraction = 0.2;
    let label = `Reduce ${item.name} by 20%`;
    if (act.calculationMode === "flow_based" && act.minutesPerUse >= 2) {
      fraction = Math.min(0.5, 2 / act.minutesPerUse);
      label = `Shorten ${item.name} by 2 minutes per use`;
    }
    const litresSaved = item.totalLitres * fraction;
    const reduced = calculateWaterBill({
      unitsM3: Math.max(0, actualM3 - litresSaved / 1000),
      ...priceOpts,
    }).totalBill;
    savingsOpportunities.push({
      label,
      litresSaved,
      billSavingsLkr: Math.max(0, baseline - reduced),
      explanation: `${item.totalLitres.toFixed(0)} L × ${(fraction * 100).toFixed(0)}% = ${litresSaved.toFixed(0)} L. Saving is the full bill difference with the NWSDB tariff.`,
    });
  }

  const potentialReasons: string[] = [];
  const steps: string[] = [];
  if (unexplainedLitres > Math.max(500, actualLitres * 0.1)) {
    potentialReasons.push(
      "Activities not yet recorded (car washing, garden watering, cleaning, guests)",
      "Actual flow rates higher than assumed: measure taps and showers with a bucket and timer",
      "Longer or more frequent showers than scheduled",
      "Water tank overflow or a float valve that does not close fully",
      "Possible leak (toilet cistern seepage, dripping tap, underground pipe). Not confirmed until tested.",
    );
    steps.push(
      "Run the no-use meter test (Leak Assistant) for 1–2 hours with every tap closed and automatic tank filling noted.",
    );
    steps.push("Measure the flow rate of the most-used showers and taps.");
    steps.push(
      "Check the tank overflow pipe and toilet cisterns (add food colouring to the cistern and see if it appears in the bowl).",
    );
  } else if (reconciliation.status === "overestimated") {
    potentialReasons.push(
      "Activity estimates are higher than the metered use. Durations, frequencies or occupants may be overstated.",
    );
    steps.push(
      "Review shower durations, people counts and uses per day. Make sure household-total activities are not multiplied by occupants.",
    );
  } else {
    steps.push(
      "Your activity model explains this bill well. Test reductions in the simulator.",
    );
  }
  if (estimate.supplyOnlyLitres > 0) {
    potentialReasons.push(
      `${(estimate.supplyOnlyLitres / 1000).toFixed(2)} m³ of tank filling was excluded from the estimate because the tank supplies activities that are already modeled (avoids double counting).`,
    );
  }

  let rootCause: RootCauseResult | undefined;
  if (previousBill) {
    const prevEst = calculateHouseholdWater({
      activities,
      rooms,
      members,
      occupantsCount,
      periodStart: previousBill.billingStartDate,
      periodEnd: previousBill.billingEndDate,
      history,
      logs,
    });
    const toItems = (r: HouseholdWaterResult): PeriodItemEstimate[] =>
      r.items
        .filter((i) => !i.supplyOnly)
        .map((i) => ({
          id: i.activityId,
          name: i.name,
          units: i.totalCubicMetres,
          days: Math.max(1, r.totalDays),
          primarySource: i.primarySource,
          measuredFraction: r.totalDays > 0 ? i.loggedDays / r.totalDays : 0,
          backfilledFraction:
            r.totalDays > 0 ? i.backfilledDays / r.totalDays : 0,
          absent: i.totalLitres <= 0,
        }));
    const prevVersion = selectTariffVersionForDate(
      tariffVersions,
      tariffPlanId,
      previousBill.billingStartDate,
    );
    rootCause = analyzeBillChange({
      previousBill,
      currentBill: { ...bill, consumedUnits: actualM3 },
      previousItems: toItems(prevEst),
      currentItems: toItems(estimate),
      events,
      price: (units, d, tariff) => {
        const res = calculateWaterBill({
          unitsM3: units,
          billingDays: d,
          ...(tariff === "previous" && prevVersion
            ? { versions: [prevVersion] }
            : { versions: tariffVersions, startDate: start, endDate: end }),
          tariffPlanId,
          includeVat: false,
          seweragePercent,
        });
        return {
          energyCharge: res.usageCharge,
          fixedCharge: res.serviceCharge,
          totalBeforeTax: res.subtotalBeforeTax,
        };
      },
    });
  }

  return {
    bill,
    periodStart: start,
    periodEnd: end,
    billingDays: days,
    actualLitres,
    estimatedLitres: estimate.totalLitres,
    unexplainedLitres,
    coveragePercent: reconciliation.coveragePercent,
    overestimated: reconciliation.status === "overestimated",
    estimate,
    reconciliation,
    perPersonLitresPerDay:
      occupantsCount > 0
        ? actualLitres / days / occupantsCount
        : actualLitres / days,
    quality,
    questionableAssumptions: issues,
    savingsOpportunities,
    potentialReasons,
    investigationSteps: steps,
    chargeBreakdown: {
      usage: bill.energyOrUsageCharge,
      service: bill.fixedOrServiceCharge,
      sewerage: bill.sewerageCharge,
      taxes: bill.taxesAndLevies,
      outstanding: bill.previousOutstandingBalance,
      adjustments: bill.additionalCharges - bill.adjustmentsAndDiscounts,
    },
    rootCause,
    previousBill,
    disclaimer:
      "Activity figures are estimates from your recorded fixtures and habits unless logged or measured. Unexplained water use is not a confirmed leak.",
  };
}
