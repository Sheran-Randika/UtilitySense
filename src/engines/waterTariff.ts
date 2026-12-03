import { TariffBlock, TariffVersion } from "@/types/models";
import { selectTariffVersionForDate } from "@/engines/electricityTariff";
import { diffDays } from "@/utils/dates";
import { roundCurrency } from "@/utils/formatters";

export interface WaterBlockChargeDetail {
  label: string;
  proratedFrom: number;
  proratedTo: number | null;
  unitsInBlock: number;
  ratePerUnit: number;
  charge: number;
}

export interface WaterBillCalculationResult {
  unitsM3: number;
  litres: number;
  billingDays: number;
  usageCharge: number;
  serviceCharge: number;
  sewerageCharge: number;
  subtotalBeforeTax: number;
  vatAmount: number;
  totalBill: number;
  promptPaymentDiscountPreview: number; // 1.5% NWSDB prompt payment within 14 days
  lateSurchargePreview: number; // 2.5% monthly surcharge after 30 days
  effectiveRatePerM3: number;
  marginalRatePerM3: number;
  blocks: WaterBlockChargeDetail[];
  tariffVersionId: string;
  tariffVersionLabel: string;
  verificationStatus: TariffVersion["verificationStatus"];
  sourceCitation?: string;
}

/**
 * Dedicated NWSDB-compliant water tariff engine.
 * Independent from electricity tariff rules:
 * - Scales progressive block widths AND monthly service charge proportionally to billingDays / 30.
 * - Exempt from SSCL; applies VAT (18% default) on (usage + service + sewerage).
 */
export function calculateWaterBill(params: {
  unitsM3: number;
  billingDays?: number;
  startDate?: string;
  endDate?: string;
  versions: TariffVersion[];
  tariffPlanId: string;
  includeVat?: boolean;
  seweragePercent?: number;
  overrideServiceCharge?: number;
}): WaterBillCalculationResult {
  const {
    unitsM3,
    startDate,
    endDate,
    versions,
    tariffPlanId,
    includeVat = true,
    seweragePercent = 0,
    overrideServiceCharge
  } = params;

  if (!Number.isFinite(unitsM3) || unitsM3 < 0) {
    throw new Error("Consumed water cubic metres cannot be negative.");
  }

  const billingDays =
    params.billingDays ??
    (startDate && endDate ? Math.max(1, diffDays(startDate, endDate)) : 30);
  if (!Number.isFinite(billingDays) || billingDays <= 0) {
    throw new Error("Billing days must be greater than zero.");
  }

  const targetDate = endDate ?? startDate ?? "2026-12-01";
  const version = selectTariffVersionForDate(versions, tariffPlanId, targetDate);
  if (!version) {
    throw new Error(`No water tariff version found for plan ${tariffPlanId}.`);
  }

  const stdDays = version.standardBillingDays || 30;
  const ratio = version.prorationMode === "none" ? 1 : billingDays / stdDays;
  const band = version.scheduleBands[0];
  if (!band || band.blocks.length === 0) {
    throw new Error(`Tariff version ${version.versionLabel} has no water blocks.`);
  }

  let usageChargeRaw = 0;
  let baseServiceCharge = band.blocks[0].fixedCharge;
  let marginalRate = band.blocks[0].ratePerUnit;
  const blocksDetail: WaterBlockChargeDetail[] = [];

  let prevUpper = 0;
  for (let i = 0; i < band.blocks.length; i++) {
    const blk: TariffBlock = band.blocks[i];
    const proratedFrom = prevUpper;
    const proratedTo = blk.toUnit === null ? null : blk.toUnit * ratio;

    let unitsInBlock = 0;
    if (unitsM3 > proratedFrom) {
      if (proratedTo === null) {
        unitsInBlock = unitsM3 - proratedFrom;
      } else {
        unitsInBlock = Math.max(0, Math.min(unitsM3, proratedTo) - proratedFrom);
      }
    }

    const charge = unitsInBlock * blk.ratePerUnit;
    usageChargeRaw += charge;

    if (i === 0 || unitsM3 > proratedFrom) {
      baseServiceCharge = blk.fixedCharge;
      marginalRate = blk.ratePerUnit;
    }

    if (unitsInBlock > 0 || i === 0) {
      blocksDetail.push({
        label: blk.label,
        proratedFrom,
        proratedTo,
        unitsInBlock,
        ratePerUnit: blk.ratePerUnit,
        charge: roundCurrency(charge)
      });
    }

    if (proratedTo !== null) {
      prevUpper = proratedTo;
    }
  }

  const usageCharge = roundCurrency(usageChargeRaw);
  const serviceCharge = roundCurrency(
    overrideServiceCharge !== undefined
      ? overrideServiceCharge
      : version.prorateFixedCharge
        ? baseServiceCharge * ratio
        : baseServiceCharge
  );
  const sewerageCharge = roundCurrency(
    seweragePercent > 0 ? (usageChargeRaw * seweragePercent) / 100 : 0
  );
  const subtotalBeforeTax = roundCurrency(usageCharge + serviceCharge + sewerageCharge);

  const vatAmount = includeVat
    ? roundCurrency(
        version.taxRules
          .filter((r) => r.enabledByDefault)
          .reduce((sum, rule) => sum + (subtotalBeforeTax * rule.ratePercent) / 100, 0)
      )
    : 0;

  const totalBill = roundCurrency(subtotalBeforeTax + vatAmount);

  return {
    unitsM3,
    litres: unitsM3 * 1000,
    billingDays,
    usageCharge,
    serviceCharge,
    sewerageCharge,
    subtotalBeforeTax,
    vatAmount,
    totalBill,
    promptPaymentDiscountPreview: roundCurrency(totalBill * 0.015),
    lateSurchargePreview: roundCurrency(totalBill * 0.025),
    effectiveRatePerM3: unitsM3 > 0 ? totalBill / unitsM3 : 0,
    marginalRatePerM3: marginalRate,
    blocks: blocksDetail,
    tariffVersionId: version.id,
    tariffVersionLabel: version.versionLabel,
    verificationStatus: version.verificationStatus,
    sourceCitation: version.sourceCitation
  };
}

export function calculateWaterSavingsDelta(params: {
  baselineUnitsM3: number;
  savedUnitsM3: number;
  billingDays?: number;
  startDate?: string;
  endDate?: string;
  versions: TariffVersion[];
  tariffPlanId: string;
  includeVat?: boolean;
  seweragePercent?: number;
}): {
  baselineBill: WaterBillCalculationResult;
  reducedBill: WaterBillCalculationResult;
  unitsSavedM3: number;
  billSavingsLkr: number;
} {
  const actualSaved = Math.max(0, Math.min(params.baselineUnitsM3, params.savedUnitsM3));
  const baselineBill = calculateWaterBill({
    unitsM3: params.baselineUnitsM3,
    billingDays: params.billingDays,
    startDate: params.startDate,
    endDate: params.endDate,
    versions: params.versions,
    tariffPlanId: params.tariffPlanId,
    includeVat: params.includeVat,
    seweragePercent: params.seweragePercent
  });
  const reducedBill = calculateWaterBill({
    unitsM3: Math.max(0, params.baselineUnitsM3 - actualSaved),
    billingDays: params.billingDays,
    startDate: params.startDate,
    endDate: params.endDate,
    versions: params.versions,
    tariffPlanId: params.tariffPlanId,
    includeVat: params.includeVat,
    seweragePercent: params.seweragePercent
  });

  return {
    baselineBill,
    reducedBill,
    unitsSavedM3: actualSaved,
    billSavingsLkr: roundCurrency(Math.max(0, baselineBill.totalBill - reducedBill.totalBill))
  };
}
