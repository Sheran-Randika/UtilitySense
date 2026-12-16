import { Bill, ConsumptionEvent, DataSourceClass } from "@/types/models";
import { roundCurrency } from "@/utils/formatters";

export type EvidenceClass = "confirmed" | "estimated" | "possible";

/** Per-item estimate for one billing period (appliance or water activity). */
export interface PeriodItemEstimate {
  id: string;
  name: string;
  units: number; // kWh or m³ over the period
  days: number;
  primarySource: DataSourceClass;
  /** Fraction of days covered by actual logs/measurements (0..1) */
  measuredFraction: number;
  /** Fraction of days estimated from "assumed same as first record" backfill (0..1) */
  backfilledFraction: number;
  /** Not installed / inactive for the whole period */
  absent: boolean;
  installationDate?: string;
}

export interface ContributorFinding {
  id: string;
  kind:
    | "billing_duration"
    | "usage_change"
    | "new_item"
    | "removed_item"
    | "event"
    | "unexplained";
  label: string;
  units: number;
  classification: EvidenceClass;
  evidence: string;
  calculation: string;
  relatedId?: string;
}

export interface CostDriver {
  key:
    | "duration"
    | "consumption"
    | "tariff"
    | "taxes"
    | "arrears"
    | "adjustments"
    | "model_residual";
  label: string;
  amountLkr: number;
  classification: EvidenceClass;
  explanation: string;
}

export interface PricedBill {
  energyCharge: number;
  fixedCharge: number;
  totalBeforeTax: number;
}

export interface RootCauseResult {
  utilityType: Bill["utilityType"];
  unit: string;
  previous: {
    start: string;
    end: string;
    days: number;
    units: number;
    daily: number;
    currentPeriodTotal: number;
    totalPayable: number;
  };
  current: {
    start: string;
    end: string;
    days: number;
    units: number;
    daily: number;
    currentPeriodTotal: number;
    totalPayable: number;
  };
  unitsDelta: number;
  unitsPctChange: number;
  dailyDelta: number;
  dailyPctChange: number;
  durationEffectUnits: number;
  intensityEffectUnits: number;
  contributors: ContributorFinding[];
  attributedUnits: number;
  unexplainedUnits: number;
  costDrivers: CostDriver[];
  currentPeriodChargeDelta: number;
  totalPayableDelta: number;
  thresholdCrossings: string[];
  events: ConsumptionEvent[];
  dataGaps: string[];
  headline: string;
  direction: "increase" | "decrease" | "flat";
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Transparent, rule-based root-cause analysis of a change between two bills.
 *
 * Units:
 *   ΔUnits = DurationEffect + IntensityEffect
 *   DurationEffect  = PrevDaily × (CurrDays − PrevDays)
 *   IntensityEffect = (CurrDaily − PrevDaily) × CurrDays
 *   Item contribution = (CurrItemDaily − PrevItemDaily) × CurrDays   (only items whose estimate changed)
 *   Unexplained = IntensityEffect − Σ item contributions
 *
 * Cost (pre-tax energy + fixed), priced with the tariff engine:
 *   A = price(PrevUnits, PrevDays, previous tariff)
 *   B = price(PrevDaily × CurrDays, CurrDays, previous tariff)    duration effect = B − A
 *   C = price(CurrUnits, CurrDays, previous tariff)               consumption effect = C − B
 *   D = price(CurrUnits, CurrDays, current tariff)                tariff effect = D − C
 * Taxes, arrears (previous balance) and adjustments are taken from the recorded bills and kept separate.
 */
export function analyzeBillChange(params: {
  previousBill: Bill;
  currentBill: Bill;
  previousItems: PeriodItemEstimate[];
  currentItems: PeriodItemEstimate[];
  events: ConsumptionEvent[];
  price: (
    units: number,
    days: number,
    tariff: "previous" | "current",
  ) => PricedBill;
  /** Monthly (30-day) thresholds where the tariff structure changes, e.g. [60, 180] for CEB domestic */
  thresholds?: number[];
  minContributorUnits?: number;
}): RootCauseResult {
  const {
    previousBill: prev,
    currentBill: curr,
    previousItems,
    currentItems,
    events,
    price,
    thresholds = [],
  } = params;
  const unit = curr.utilityType === "electricity" ? "kWh" : "m³";
  const pDays = Math.max(1, prev.billingDays);
  const cDays = Math.max(1, curr.billingDays);
  const pDaily = prev.consumedUnits / pDays;
  const cDaily = curr.consumedUnits / cDays;
  const unitsDelta = curr.consumedUnits - prev.consumedUnits;
  const durationEffectUnits = pDaily * (cDays - pDays);
  const intensityEffectUnits = (cDaily - pDaily) * cDays;
  const minUnits =
    params.minContributorUnits ??
    Math.max(
      curr.utilityType === "electricity" ? 0.5 : 0.05,
      Math.abs(prev.consumedUnits) * 0.01,
    );

  const contributors: ContributorFinding[] = [];
  const dataGaps: string[] = [];

  if (Math.abs(durationEffectUnits) >= minUnits) {
    contributors.push({
      id: "duration",
      kind: "billing_duration",
      label:
        cDays > pDays
          ? `Longer billing period (+${cDays - pDays} days)`
          : `Shorter billing period (${cDays - pDays} days)`,
      units: durationEffectUnits,
      classification: "confirmed",
      evidence: `Previous bill covered ${pDays} days, current bill covers ${cDays} days (from the recorded bills).`,
      calculation: `${r2(pDaily)} ${unit}/day × (${cDays} − ${pDays}) days = ${r2(durationEffectUnits)} ${unit}`,
    });
  }

  // Item-level contributions from effective-dated estimates.
  const prevMap = new Map(previousItems.map((i) => [i.id, i]));
  const currMap = new Map(currentItems.map((i) => [i.id, i]));
  const ids = new Set([...prevMap.keys(), ...currMap.keys()]);
  let itemSum = 0;
  let allBackfilled = true;
  for (const id of ids) {
    const p = prevMap.get(id);
    const c = currMap.get(id);
    const pd = p && !p.absent ? p.units / Math.max(1, p.days) : 0;
    const cd = c && !c.absent ? c.units / Math.max(1, c.days) : 0;
    const contribution = (cd - pd) * cDays;
    if ((p && p.backfilledFraction < 1) || (c && c.backfilledFraction < 1))
      allBackfilled = false;
    if (Math.abs(contribution) < minUnits) continue;

    // If both periods are pure backfill, the only difference is calendar mix (weekday/weekend etc.).
    const calendarOnly =
      (p?.backfilledFraction ?? 1) >= 1 &&
      (c?.backfilledFraction ?? 1) >= 1 &&
      !p?.absent &&
      !c?.absent;
    const name = c?.name ?? p?.name ?? id;
    const measuredBoth =
      (p?.measuredFraction ?? 0) >= 0.8 && (c?.measuredFraction ?? 0) >= 0.8;
    let kind: ContributorFinding["kind"] = "usage_change";
    let label = `${contribution > 0 ? "Increased" : "Reduced"} ${name} usage`;
    let evidence: string;
    if ((!p || p.absent) && c && !c.absent) {
      kind = "new_item";
      label = `New: ${name}`;
      evidence = c.installationDate
        ? `Purchase/installation date ${c.installationDate} falls after the previous period.`
        : "Recorded as inactive or not present during the previous period.";
    } else if (p && !p.absent && (!c || c.absent)) {
      kind = "removed_item";
      label = `Removed or inactive: ${name}`;
      evidence =
        "Active in the previous period but not in the current period (appliance history).";
    } else if (calendarOnly) {
      evidence =
        "Same recorded schedule in both periods. The difference comes from the calendar mix of days (e.g., more weekend days).";
    } else if (measuredBoth) {
      evidence = "Measured/logged consumption in both periods.";
    } else {
      evidence =
        "Recorded schedule, specification or usage-log changes between the two periods (effective-dated history).";
    }
    contributors.push({
      id: `item_${id}`,
      kind,
      label,
      units: contribution,
      classification: measuredBoth ? "confirmed" : "estimated",
      evidence,
      calculation: `(${r2(cd)} − ${r2(pd)}) ${unit}/day × ${cDays} days = ${r2(contribution)} ${unit}`,
      relatedId: id,
    });
    itemSum += contribution;
  }

  if (ids.size === 0) {
    dataGaps.push(
      `No ${curr.utilityType === "electricity" ? "appliances" : "water activities"} are registered, so no item-level contributors can be estimated.`,
    );
  } else if (allBackfilled && itemSum === 0) {
    dataGaps.push(
      "No usage changes, new items or usage logs were recorded between these two periods. The change cannot be attributed to specific items. To make this possible, record schedule changes with an effective date or log actual usage.",
    );
  }

  // Events in the current period are only "possible" explanations (coincidence ≠ cause).
  const periodEvents = events.filter(
    (e) =>
      (e.utilityType === curr.utilityType || e.utilityType === "both") &&
      e.startDate < curr.billingEndDate &&
      (e.endDate ?? e.startDate) >= curr.billingStartDate,
  );
  for (const e of periodEvents) {
    contributors.push({
      id: `event_${e.id}`,
      kind: "event",
      label: e.title,
      units: 0,
      classification: "possible",
      evidence: `Logged event (${e.eventType.replace(/_/g, " ")}) on ${e.startDate}${e.endDate ? `–${e.endDate}` : ""}. Expected effect: ${e.expectedDirection ?? "not specified"}. Not quantified: no usage data is linked to it.`,
      calculation: "Not quantified",
      relatedId: e.id,
    });
  }

  const unexplainedUnits = intensityEffectUnits - itemSum;
  if (Math.abs(unexplainedUnits) >= minUnits) {
    contributors.push({
      id: "unexplained",
      kind: "unexplained",
      label:
        unexplainedUnits > 0
          ? "Unexplained difference"
          : "Estimated changes exceed the measured change",
      units: unexplainedUnits,
      classification: "possible",
      evidence:
        unexplainedUnits > 0
          ? "Part of the measured change is not matched by any recorded item change."
          : "Recorded item changes add up to more than the meter shows. Some assumptions may be overstated.",
      calculation: `${r2(intensityEffectUnits)} intensity effect − ${r2(itemSum)} attributed = ${r2(unexplainedUnits)} ${unit}`,
    });
  }

  // Cost decomposition.
  const A = price(prev.consumedUnits, pDays, "previous");
  const B = price(pDaily * cDays, cDays, "previous");
  const C = price(curr.consumedUnits, cDays, "previous");
  const D = price(curr.consumedUnits, cDays, "current");
  const actualEFDelta =
    curr.energyOrUsageCharge +
    curr.fixedOrServiceCharge +
    (curr.sewerageCharge ?? 0) -
    (prev.energyOrUsageCharge +
      prev.fixedOrServiceCharge +
      (prev.sewerageCharge ?? 0));
  const modeledEFDelta = D.totalBeforeTax - A.totalBeforeTax;
  const costDrivers: CostDriver[] = [
    {
      key: "duration",
      label: "Billing period length",
      amountLkr: roundCurrency(B.totalBeforeTax - A.totalBeforeTax),
      classification: "confirmed",
      explanation:
        cDays === pDays
          ? `Both bills cover ${cDays} days, so the length of the billing period did not change the amount.`
          : `Same daily usage (${r2(pDaily)} ${unit}/day) over ${cDays} instead of ${pDays} days, priced with the previous tariff.`,
    },
    {
      key: "consumption",
      label: "Change in daily consumption",
      amountLkr: roundCurrency(C.totalBeforeTax - B.totalBeforeTax),
      classification: "confirmed",
      explanation: `Daily usage ${r2(pDaily)}  ${r2(cDaily)} ${unit}/day, priced with the previous tariff (includes any block/threshold effects).`,
    },
    {
      key: "tariff",
      label: "Tariff revision",
      amountLkr: roundCurrency(D.totalBeforeTax - C.totalBeforeTax),
      classification: "confirmed",
      explanation:
        "Current consumption priced with the current tariff minus the same consumption priced with the previous tariff.",
    },
    {
      key: "taxes",
      label: "Taxes and levies",
      amountLkr: roundCurrency(curr.taxesAndLevies - prev.taxesAndLevies),
      classification: "confirmed",
      explanation: `Recorded taxes: Rs. ${prev.taxesAndLevies.toFixed(2)}  Rs. ${curr.taxesAndLevies.toFixed(2)}.`,
    },
    {
      key: "arrears",
      label: "Previous unpaid balance",
      amountLkr: roundCurrency(
        curr.previousOutstandingBalance - prev.previousOutstandingBalance,
      ),
      classification: "confirmed",
      explanation:
        "Carried-forward balance affects the amount payable, not your consumption.",
    },
    {
      key: "adjustments",
      label: "Adjustments, discounts and other charges",
      amountLkr: roundCurrency(
        curr.additionalCharges -
          curr.adjustmentsAndDiscounts -
          (prev.additionalCharges - prev.adjustmentsAndDiscounts),
      ),
      classification: "confirmed",
      explanation: "From the recorded bill fields.",
    },
  ];
  const residual = roundCurrency(actualEFDelta - modeledEFDelta);
  if (Math.abs(residual) >= 1) {
    costDrivers.push({
      key: "model_residual",
      label: "Difference between recorded charges and tariff model",
      amountLkr: residual,
      classification: "possible",
      explanation:
        "Recorded energy/fixed charges differ from the tariff engine's calculation. Possible causes: different tariff category, rounding, or charges entered differently.",
    });
  }

  const thresholdCrossings: string[] = [];
  const pNorm = (prev.consumedUnits * 30) / pDays;
  const cNorm = (curr.consumedUnits * 30) / cDays;
  for (const t of thresholds) {
    if (pNorm <= t && cNorm > t) {
      thresholdCrossings.push(
        `Crossed the ${t} ${unit} per 30 days threshold (${r2(pNorm)}  ${r2(cNorm)} ${unit}/30 days). Higher block rates and fixed charges now apply.`,
      );
    } else if (pNorm > t && cNorm <= t) {
      thresholdCrossings.push(
        `Dropped back below the ${t} ${unit} per 30 days threshold (${r2(pNorm)}  ${r2(cNorm)}).`,
      );
    }
  }

  const unitsPctChange =
    prev.consumedUnits > 0 ? (unitsDelta / prev.consumedUnits) * 100 : 0;
  const dailyPctChange = pDaily > 0 ? ((cDaily - pDaily) / pDaily) * 100 : 0;
  const direction =
    Math.abs(unitsDelta) < minUnits
      ? "flat"
      : unitsDelta > 0
        ? "increase"
        : "decrease";
  const label = curr.utilityType === "electricity" ? "electricity" : "water";
  const headline =
    direction === "flat"
      ? `Your ${label} consumption was about the same (${r2(prev.consumedUnits)}  ${r2(curr.consumedUnits)} ${unit}).`
      : `Your ${label} consumption ${direction === "increase" ? "increased" : "decreased"} by ${r2(Math.abs(unitsDelta))} ${unit} (${unitsPctChange >= 0 ? "+" : ""}${unitsPctChange.toFixed(1)}%). Daily use went from ${r2(pDaily)} to ${r2(cDaily)} ${unit}/day.`;

  return {
    utilityType: curr.utilityType,
    unit,
    previous: {
      start: prev.billingStartDate,
      end: prev.billingEndDate,
      days: pDays,
      units: prev.consumedUnits,
      daily: pDaily,
      currentPeriodTotal: prev.currentPeriodTotal,
      totalPayable: prev.totalPayable,
    },
    current: {
      start: curr.billingStartDate,
      end: curr.billingEndDate,
      days: cDays,
      units: curr.consumedUnits,
      daily: cDaily,
      currentPeriodTotal: curr.currentPeriodTotal,
      totalPayable: curr.totalPayable,
    },
    unitsDelta,
    unitsPctChange,
    dailyDelta: cDaily - pDaily,
    dailyPctChange,
    durationEffectUnits,
    intensityEffectUnits,
    contributors: contributors.sort((a, b) => {
      const order = (c: ContributorFinding) =>
        c.kind === "unexplained" ? 2 : c.kind === "event" ? 1 : 0;
      return order(a) - order(b) || Math.abs(b.units) - Math.abs(a.units);
    }),
    attributedUnits: itemSum,
    unexplainedUnits,
    costDrivers,
    currentPeriodChargeDelta: roundCurrency(
      curr.currentPeriodTotal - prev.currentPeriodTotal,
    ),
    totalPayableDelta: roundCurrency(curr.totalPayable - prev.totalPayable),
    thresholdCrossings,
    events: periodEvents,
    dataGaps,
    headline,
    direction,
  };
}
