import {
  TariffBlock,
  TariffScheduleBand,
  TariffVersion
} from "@/types/models";
import { addDaysIso, diffDays } from "@/utils/dates";
import { roundCurrency } from "@/utils/formatters";

export interface BlockChargeDetail {
  label: string;
  proratedFrom: number;
  proratedTo: number | null;
  unitsInBlock: number;
  ratePerUnit: number;
  charge: number;
}

export interface TariffSegmentDetail {
  tariffVersionId: string;
  versionLabel: string;
  startDate: string;
  endDate: string;
  days: number;
  allocatedUnits: number;
  energyCharge: number;
  fixedCharge: number;
  subtotal: number;
  taxesAndLevies: number;
  totalBill: number;
  selectedBandName: string;
  blocks: BlockChargeDetail[];
}

export interface ElectricityBillCalculationResult {
  units: number;
  billingDays: number;
  energyCharge: number;
  fixedCharge: number;
  subtotalBeforeTax: number;
  taxesAndLevies: number;
  taxBreakdown: Array<{ name: string; ratePercent: number; amount: number }>;
  totalBill: number;
  effectiveRatePerKwh: number;
  marginalRatePerKwh: number;
  selectedBandName: string;
  blocks: BlockChargeDetail[];
  segments: TariffSegmentDetail[];
  crossedTariffRevision: boolean;
  tariffVersionId: string;
  tariffVersionLabel: string;
  verificationStatus: TariffVersion["verificationStatus"];
  sourceCitation?: string;
}

export interface TouUnitsBreakdown {
  peakUnits: number;
  dayUnits: number;
  offPeakUnits: number;
}

export function prorateBoundary(
  boundary: number,
  billingDays: number,
  standardBillingDays: number,
  mode: TariffVersion["prorationMode"]
): number {
  if (mode === "none" || billingDays === standardBillingDays) {
    return boundary;
  }
  const scaled = (boundary * billingDays) / standardBillingDays;
  return mode === "floor_30_day" ? Math.floor(scaled) : scaled;
}

export function selectTariffVersionForDate(
  versions: TariffVersion[],
  tariffPlanId: string,
  targetDate: string
): TariffVersion | undefined {
  const planVersions = versions
    .filter((v) => v.tariffPlanId === tariffPlanId)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));

  if (planVersions.length === 0) return undefined;

  const exact = planVersions.find(
    (v) =>
      v.effectiveDate <= targetDate &&
      (!v.expiryDate || v.expiryDate >= targetDate)
  );
  if (exact) return exact;

  // Fallback to most recent version if date precedes earliest record
  return planVersions[planVersions.length - 1];
}

function selectScheduleBand(
  version: TariffVersion,
  units: number,
  billingDays: number
): TariffScheduleBand {
  const stdDays = version.standardBillingDays || 30;
  for (let i = 0; i < version.scheduleBands.length; i++) {
    const band = version.scheduleBands[i];
    const proratedMax =
      band.maxTotalUnits === null
        ? null
        : prorateBoundary(band.maxTotalUnits, billingDays, stdDays, version.prorationMode);

    if (proratedMax === null || units <= proratedMax) {
      return band;
    }
  }
  return version.scheduleBands[version.scheduleBands.length - 1];
}

function computeSingleSegment(
  unitsInput: number,
  billingDaysInput: number,
  version: TariffVersion,
  includeTaxes: boolean,
  touBreakdown?: TouUnitsBreakdown,
  overrideFixedCharge?: number
): Omit<TariffSegmentDetail, "startDate" | "endDate"> & { marginalRate: number } {
  if (!Number.isFinite(unitsInput) || unitsInput < 0) {
    throw new Error("Consumed electricity units cannot be negative.");
  }
  if (!Number.isFinite(billingDaysInput) || billingDaysInput <= 0) {
    throw new Error("Billing days must be greater than zero.");
  }

  const units = unitsInput;
  const billingDays = billingDaysInput;
  const stdDays = version.standardBillingDays || 30;

  // Handle Time-of-Use (D-ToU)
  if (version.touRates) {
    const peak = touBreakdown ? Math.max(0, touBreakdown.peakUnits) : units * 0.2;
    const day = touBreakdown ? Math.max(0, touBreakdown.dayUnits) : units * 0.58;
    const offPeak = touBreakdown ? Math.max(0, touBreakdown.offPeakUnits) : units * 0.22;

    const peakCharge = peak * version.touRates.peakRate;
    const dayCharge = day * version.touRates.dayRate;
    const offPeakCharge = offPeak * version.touRates.offPeakRate;
    const energyCharge = peakCharge + dayCharge + offPeakCharge;

    let fixedCharge = overrideFixedCharge ?? version.touRates.fixedCharge;
    if (overrideFixedCharge === undefined && version.prorateFixedCharge) {
      fixedCharge = (fixedCharge * billingDays) / stdDays;
    }

    const subtotal = energyCharge + fixedCharge;
    const taxAmount = includeTaxes
      ? version.taxRules
          .filter((r) => r.enabledByDefault)
          .reduce((sum, rule) => {
            const base = rule.appliesTo === "energy_only" ? energyCharge : subtotal;
            return sum + (base * rule.ratePercent) / 100;
          }, 0)
      : 0;

    return {
      tariffVersionId: version.id,
      versionLabel: version.versionLabel,
      days: billingDays,
      allocatedUnits: units,
      energyCharge,
      fixedCharge,
      subtotal,
      taxesAndLevies: taxAmount,
      totalBill: subtotal + taxAmount,
      selectedBandName: "Domestic Time of Use (D-ToU)",
      marginalRate: version.touRates.peakRate,
      blocks: [
        {
          label: "Peak (18:30–22:30)",
          proratedFrom: 0,
          proratedTo: null,
          unitsInBlock: peak,
          ratePerUnit: version.touRates.peakRate,
          charge: peakCharge
        },
        {
          label: "Day (05:30–18:30)",
          proratedFrom: 0,
          proratedTo: null,
          unitsInBlock: day,
          ratePerUnit: version.touRates.dayRate,
          charge: dayCharge
        },
        {
          label: "Off-Peak (22:30–05:30)",
          proratedFrom: 0,
          proratedTo: null,
          unitsInBlock: offPeak,
          ratePerUnit: version.touRates.offPeakRate,
          charge: offPeakCharge
        }
      ]
    };
  }

  // Standard block tariff schedule
  const band = selectScheduleBand(version, units, billingDays);
  const blocksDetail: BlockChargeDetail[] = [];
  let energyCharge = 0;
  let fixedChargeFromBlocks = band.blocks[0]?.fixedCharge ?? 0;
  let marginalRate = band.blocks[0]?.ratePerUnit ?? 0;

  let prevUpperProrated = 0;
  for (let i = 0; i < band.blocks.length; i++) {
    const blk: TariffBlock = band.blocks[i];
    const proratedFrom = prevUpperProrated;
    const proratedTo =
      blk.toUnit === null
        ? null
        : prorateBoundary(blk.toUnit, billingDays, stdDays, version.prorationMode);

    let unitsInBlock = 0;
    if (units > proratedFrom) {
      if (proratedTo === null) {
        unitsInBlock = units - proratedFrom;
      } else {
        unitsInBlock = Math.max(0, Math.min(units, proratedTo) - proratedFrom);
      }
    }

    const charge = unitsInBlock * blk.ratePerUnit;
    energyCharge += charge;

    // Determine fixed charge from highest block reached (or block 0 when units == 0)
    if (i === 0 || units > proratedFrom) {
      fixedChargeFromBlocks = blk.fixedCharge;
      marginalRate = blk.ratePerUnit;
    }

    if (unitsInBlock > 0 || i === 0) {
      blocksDetail.push({
        label: blk.label,
        proratedFrom,
        proratedTo,
        unitsInBlock,
        ratePerUnit: blk.ratePerUnit,
        charge
      });
    }

    if (proratedTo !== null) {
      prevUpperProrated = proratedTo;
    }
  }

  let fixedCharge = overrideFixedCharge ?? fixedChargeFromBlocks;
  if (overrideFixedCharge === undefined && version.prorateFixedCharge) {
    fixedCharge = (fixedCharge * billingDays) / stdDays;
  }

  const subtotal = energyCharge + fixedCharge;
  const taxAmount = includeTaxes
    ? version.taxRules
        .filter((r) => r.enabledByDefault)
        .reduce((sum, rule) => {
          const base = rule.appliesTo === "energy_only" ? energyCharge : subtotal;
          return sum + (base * rule.ratePercent) / 100;
        }, 0)
    : 0;

  return {
    tariffVersionId: version.id,
    versionLabel: version.versionLabel,
    days: billingDays,
    allocatedUnits: units,
    energyCharge,
    fixedCharge,
    subtotal,
    taxesAndLevies: taxAmount,
    totalBill: subtotal + taxAmount,
    selectedBandName: band.name,
    marginalRate,
    blocks: blocksDetail
  };
}

export function calculateElectricityBill(params: {
  units: number;
  billingDays?: number;
  startDate?: string;
  endDate?: string;
  versions: TariffVersion[];
  tariffPlanId: string;
  includeTaxes?: boolean;
  touBreakdown?: TouUnitsBreakdown;
  overrideFixedCharge?: number;
  intermediateCutoffUnits?: number;
}): ElectricityBillCalculationResult {
  const {
    units,
    startDate,
    endDate,
    versions,
    tariffPlanId,
    includeTaxes = true,
    touBreakdown,
    overrideFixedCharge,
    intermediateCutoffUnits
  } = params;

  if (!Number.isFinite(units) || units < 0) {
    throw new Error("Invalid negative consumption units.");
  }

  const billingDays =
    params.billingDays ??
    (startDate && endDate ? Math.max(1, diffDays(startDate, endDate)) : 30);

  const planVersions = versions
    .filter((v) => v.tariffPlanId === tariffPlanId)
    .sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));

  if (planVersions.length === 0) {
    throw new Error(`No tariff versions configured for plan ${tariffPlanId}.`);
  }

  // Check if billing period crosses one or more tariff revision effective dates
  if (startDate && endDate && billingDays > 1) {
    const cutoffs = planVersions.filter(
      (v) => v.effectiveDate > startDate && v.effectiveDate < endDate
    );

    if (cutoffs.length > 0) {
      // Split across revision dates cleanly
      const boundaries = [startDate, ...cutoffs.map((c) => c.effectiveDate), endDate];
      const segments: TariffSegmentDetail[] = [];

      for (let i = 0; i < boundaries.length - 1; i++) {
        const segStart = boundaries[i];
        const segEnd = boundaries[i + 1];
        const segDays = Math.max(1, diffDays(segStart, segEnd));
        const segVersion =
          selectTariffVersionForDate(versions, tariffPlanId, segStart) ?? planVersions[0];

        let segUnits = (units * segDays) / billingDays;
        if (
          boundaries.length === 3 &&
          intermediateCutoffUnits !== undefined &&
          intermediateCutoffUnits >= 0 &&
          intermediateCutoffUnits <= units
        ) {
          segUnits = i === 0 ? intermediateCutoffUnits : units - intermediateCutoffUnits;
        }

        const segRaw = computeSingleSegment(
          segUnits,
          segDays,
          segVersion,
          includeTaxes,
          touBreakdown,
          overrideFixedCharge !== undefined
            ? (overrideFixedCharge * segDays) / billingDays
            : undefined
        );

        // If tariff fixed charge wasn't prorated inside single segment, prorate fixed charge by sub-period share
        const segFixedProrated = segVersion.prorateFixedCharge
          ? segRaw.fixedCharge
          : (segRaw.fixedCharge * segDays) / billingDays;
        const segSubtotal = segRaw.energyCharge + segFixedProrated;
        const segTax = includeTaxes
          ? segVersion.taxRules
              .filter((r) => r.enabledByDefault)
              .reduce(
                (s, r) =>
                  s + ((r.appliesTo === "energy_only" ? segRaw.energyCharge : segSubtotal) * r.ratePercent) / 100,
                0
              )
          : 0;

        segments.push({
          ...segRaw,
          startDate: segStart,
          endDate: i < boundaries.length - 2 ? addDaysIso(segEnd, -1) : segEnd,
          fixedCharge: segFixedProrated,
          subtotal: segSubtotal,
          taxesAndLevies: segTax,
          totalBill: segSubtotal + segTax
        });
      }

      const energyCharge = roundCurrency(segments.reduce((s, seg) => s + seg.energyCharge, 0));
      const fixedCharge = roundCurrency(segments.reduce((s, seg) => s + seg.fixedCharge, 0));
      const subtotalBeforeTax = roundCurrency(energyCharge + fixedCharge);
      const taxesAndLevies = roundCurrency(segments.reduce((s, seg) => s + seg.taxesAndLevies, 0));
      const totalBill = roundCurrency(subtotalBeforeTax + taxesAndLevies);
      const latestSeg = segments[segments.length - 1];
      const latestVer =
        selectTariffVersionForDate(versions, tariffPlanId, endDate) ?? planVersions[planVersions.length - 1];

      return {
        units,
        billingDays,
        energyCharge,
        fixedCharge,
        subtotalBeforeTax,
        taxesAndLevies,
        taxBreakdown: includeTaxes
          ? latestVer.taxRules
              .filter((r) => r.enabledByDefault)
              .map((r) => ({
                name: r.name,
                ratePercent: r.ratePercent,
                amount: taxesAndLevies
              }))
          : [],
        totalBill,
        effectiveRatePerKwh: units > 0 ? totalBill / units : 0,
        marginalRatePerKwh:
          latestSeg.blocks[latestSeg.blocks.length - 1]?.ratePerUnit ?? 0,
        selectedBandName: `${segments.map((s) => s.selectedBandName).join(" + ")} (Cross-Revision Prorated)`,
        blocks: segments.flatMap((s) => s.blocks),
        segments,
        crossedTariffRevision: true,
        tariffVersionId: latestVer.id,
        tariffVersionLabel: latestVer.versionLabel,
        verificationStatus: latestVer.verificationStatus,
        sourceCitation: latestVer.sourceCitation
      };
    }
  }

  // Single tariff version calculation
  const targetDate = endDate ?? startDate ?? "2026-12-01";
  const activeVersion =
    selectTariffVersionForDate(versions, tariffPlanId, targetDate) ??
    planVersions[planVersions.length - 1];

  const single = computeSingleSegment(
    units,
    billingDays,
    activeVersion,
    includeTaxes,
    touBreakdown,
    overrideFixedCharge
  );

  const energyCharge = roundCurrency(single.energyCharge);
  const fixedCharge = roundCurrency(single.fixedCharge);
  const subtotalBeforeTax = roundCurrency(energyCharge + fixedCharge);
  const taxBreakdown = includeTaxes
    ? activeVersion.taxRules
        .filter((r) => r.enabledByDefault)
        .map((rule) => {
          const base = rule.appliesTo === "energy_only" ? energyCharge : subtotalBeforeTax;
          return {
            name: rule.name,
            ratePercent: rule.ratePercent,
            amount: roundCurrency((base * rule.ratePercent) / 100)
          };
        })
    : [];
  const taxesAndLevies = roundCurrency(taxBreakdown.reduce((s, t) => s + t.amount, 0));
  const totalBill = roundCurrency(subtotalBeforeTax + taxesAndLevies);

  return {
    units,
    billingDays,
    energyCharge,
    fixedCharge,
    subtotalBeforeTax,
    taxesAndLevies,
    taxBreakdown,
    totalBill,
    effectiveRatePerKwh: units > 0 ? totalBill / units : 0,
    marginalRatePerKwh: single.marginalRate,
    selectedBandName: single.selectedBandName,
    blocks: single.blocks.map((b) => ({ ...b, charge: roundCurrency(b.charge) })),
    segments: [
      {
        ...single,
        startDate: startDate ?? targetDate,
        endDate: endDate ?? targetDate
      }
    ],
    crossedTariffRevision: false,
    tariffVersionId: activeVersion.id,
    tariffVersionLabel: activeVersion.versionLabel,
    verificationStatus: activeVersion.verificationStatus,
    sourceCitation: activeVersion.sourceCitation
  };
}

export function calculateElectricitySavingsDelta(params: {
  baselineUnits: number;
  savedUnits: number;
  billingDays?: number;
  startDate?: string;
  endDate?: string;
  versions: TariffVersion[];
  tariffPlanId: string;
  includeTaxes?: boolean;
}): {
  baselineBill: ElectricityBillCalculationResult;
  reducedBill: ElectricityBillCalculationResult;
  unitsSaved: number;
  billSavingsLkr: number;
} {
  const actualSaved = Math.max(0, Math.min(params.baselineUnits, params.savedUnits));
  const baselineBill = calculateElectricityBill({
    units: params.baselineUnits,
    billingDays: params.billingDays,
    startDate: params.startDate,
    endDate: params.endDate,
    versions: params.versions,
    tariffPlanId: params.tariffPlanId,
    includeTaxes: params.includeTaxes
  });
  const reducedBill = calculateElectricityBill({
    units: Math.max(0, params.baselineUnits - actualSaved),
    billingDays: params.billingDays,
    startDate: params.startDate,
    endDate: params.endDate,
    versions: params.versions,
    tariffPlanId: params.tariffPlanId,
    includeTaxes: params.includeTaxes
  });

  return {
    baselineBill,
    reducedBill,
    unitsSaved: actualSaved,
    billSavingsLkr: roundCurrency(Math.max(0, baselineBill.totalBill - reducedBill.totalBill))
  };
}
