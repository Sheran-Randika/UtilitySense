import { createWorker } from "tesseract.js";
import { UtilityType } from "@/types/models";

export interface ExtractedBillFields {
  detectedProvider?: "CEB" | "LECO" | "NWSDB";
  detectedUtility?: UtilityType;
  accountNumber?: string;
  billingStartDate?: string;
  billingEndDate?: string;
  dueDate?: string;
  previousReading?: number;
  currentReading?: number;
  consumedUnits?: number;
  energyOrUsageCharge?: number;
  fixedOrServiceCharge?: number;
  taxesAndLevies?: number;
  previousOutstandingBalance?: number;
  currentPeriodTotal?: number;
  totalPayable?: number;
}

export interface BillExtractionResult {
  rawText: string;
  fields: ExtractedBillFields;
  extractedCount: number;
  warnings: string[];
}

export interface MeterExtractionResult {
  rawText: string;
  candidates: number[];
  bestCandidate?: number;
}

function parseNumericMatch(raw?: string): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/,/g, "").trim();
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
}

function normalizeDateToIso(rawDate: string): string | undefined {
  const s = rawDate.trim();
  // YYYY-MM-DD or YYYY/MM/DD
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m) {
    const [, y, mo, d] = m;
    return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) {
    const [, d, mo, y] = m;
    if (
      Number(mo) >= 1 &&
      Number(mo) <= 12 &&
      Number(d) >= 1 &&
      Number(d) <= 31
    ) {
      return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
    }
  }
  // DD MMM YYYY (e.g., 15 Nov 2026)
  m = s.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/);
  if (m) {
    const parsed = new Date(`${m[2]} ${m[1]}, ${m[3]} UTC`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return undefined;
}

function matchFirstNumber(
  text: string,
  patterns: RegExp[],
): number | undefined {
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const val = parseNumericMatch(m[1]);
      if (val !== undefined) return val;
    }
  }
  return undefined;
}

function matchFirstString(
  text: string,
  patterns: RegExp[],
): string | undefined {
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) return m[1].trim();
  }
  return undefined;
}

/**
 * Pure parser extracting real fields from Sri Lankan (CEB / LECO / NWSDB) or generic utility bill text.
 * Never fabricates missing fields; leaves unrecognized fields undefined for manual user review.
 */
export function parseBillText(
  rawText: string,
  _expectedUtility?: UtilityType,
): BillExtractionResult {
  const text = rawText.replace(/\r/g, "");
  const upper = text.toUpperCase();
  const fields: ExtractedBillFields = {};
  const warnings: string[] = [];

  if (!text.trim()) {
    return {
      rawText,
      fields,
      extractedCount: 0,
      warnings: ["No text was recognized or provided."],
    };
  }

  // Provider & utility detection
  if (
    upper.includes("NWSDB") ||
    upper.includes("WATER BOARD") ||
    upper.includes("WATER SUPPLY")
  ) {
    fields.detectedProvider = "NWSDB";
    fields.detectedUtility = "water";
  } else if (upper.includes("LECO") || upper.includes("LANKA ELECTRICITY")) {
    fields.detectedProvider = "LECO";
    fields.detectedUtility = "electricity";
  } else if (
    upper.includes("CEB") ||
    upper.includes("CEYLON ELECTRICITY") ||
    upper.includes("KWH")
  ) {
    fields.detectedProvider = "CEB";
    fields.detectedUtility = "electricity";
  }

  // Account number
  const acct = matchFirstString(text, [
    /(?:Account\s*(?:No|Number|#)\s*[:.#-]?|Account\s*[:#-]|A\/C\s*(?:No)?\s*[:.#-])\s*([A-Z0-9/-]{6,22})/i,
  ]);
  if (acct) fields.accountNumber = acct;

  // Readings
  fields.previousReading = matchFirstNumber(text, [
    /(?:Prev(?:ious)?|Last|Opening)\s*(?:Meter\s*)?Reading[:\s-]*([\d,]+(?:\.\d+)?)/i,
  ]);
  fields.currentReading = matchFirstNumber(text, [
    /(?:Curr(?:ent)?|Present|Closing)\s*(?:Meter\s*)?Reading[:\s-]*([\d,]+(?:\.\d+)?)/i,
  ]);

  // Consumed units
  fields.consumedUnits = matchFirstNumber(text, [
    /(?:Units?\s*Consumed|Consumed\s*Units?|Total\s*Units?|Consumption)[:\s-]*([\d,]+(?:\.\d+)?)\s*(?:kWh|m3|m³|Units?)?/i,
    /([\d,]+(?:\.\d+)?)\s*(?:kWh|m3|m³)\b/i,
  ]);

  if (
    fields.consumedUnits === undefined &&
    fields.currentReading !== undefined &&
    fields.previousReading !== undefined
  ) {
    if (fields.currentReading >= fields.previousReading) {
      fields.consumedUnits = Number(
        (fields.currentReading - fields.previousReading).toFixed(2),
      );
    } else {
      warnings.push(
        "Extracted current reading is less than previous reading - check meter digits.",
      );
    }
  }

  // Billing period dates
  const rangeMatch = text.match(
    /(?:Billing\s*Period|Period|From)[:\s-]*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})\s*(?:to|[-–])\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i,
  );
  if (rangeMatch) {
    fields.billingStartDate = normalizeDateToIso(rangeMatch[1]);
    fields.billingEndDate = normalizeDateToIso(rangeMatch[2]);
  } else {
    const startRaw = matchFirstString(text, [
      /(?:Start\s*Date|Prev(?:ious)?\s*(?:Read(?:ing)?)?\s*Date)[:\s-]*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})/i,
    ]);
    const endRaw = matchFirstString(text, [
      /(?:End\s*Date|Curr(?:ent)?\s*(?:Read(?:ing)?)?\s*Date|Bill\s*Date)[:\s-]*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4})/i,
    ]);
    if (startRaw) fields.billingStartDate = normalizeDateToIso(startRaw);
    if (endRaw) fields.billingEndDate = normalizeDateToIso(endRaw);
  }

  const dueRaw = matchFirstString(text, [
    /(?:Due\s*Date|Pay(?:ment)?\s*(?:Due|Before))[:\s-]*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i,
  ]);
  if (dueRaw) fields.dueDate = normalizeDateToIso(dueRaw);

  // Monetary line items
  fields.energyOrUsageCharge = matchFirstNumber(text, [
    /(?:Energy\s*Charge|Usage\s*Charge|Water\s*Charge|Consumption\s*Charge)[:\s-]*(?:Rs\.?|LKR)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ]);
  fields.fixedOrServiceCharge = matchFirstNumber(text, [
    /(?:Fixed\s*Charge|Monthly\s*Fixed|Service\s*Charge)[:\s-]*(?:Rs\.?|LKR)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ]);
  fields.taxesAndLevies = matchFirstNumber(text, [
    /(?:SSCL|VAT|Taxes?\s*(?:&|and)?\s*Levies|Tax)[:\s-]*(?:Rs\.?|LKR)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ]);
  fields.previousOutstandingBalance = matchFirstNumber(text, [
    /(?:Previous\s*(?:Balance|Outstanding|Arrears)|Balance\s*B\/F|Arrears)[:\s-]*(?:Rs\.?|LKR)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ]);
  fields.currentPeriodTotal = matchFirstNumber(text, [
    /(?:Current\s*(?:Period\s*)?(?:Total|Charges)|Monthly\s*Charge\s*Total)[:\s-]*(?:Rs\.?|LKR)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ]);
  fields.totalPayable = matchFirstNumber(text, [
    /(?:Total\s*(?:Amount\s*)?Payable|Net\s*Payable|Amount\s*Due|Total\s*Due|Grand\s*Total)[:\s-]*(?:Rs\.?|LKR)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  ]);

  const extractedCount = Object.values(fields).filter(
    (v) => v !== undefined,
  ).length;
  if (extractedCount === 0) {
    warnings.push(
      "Could not match standard bill labels from this text. Review and enter fields manually.",
    );
  }

  return {
    rawText,
    fields,
    extractedCount,
    warnings,
  };
}

/**
 * Extracts plausible meter dial numeric readings from OCR text.
 */
export function parseMeterReadingText(rawText: string): MeterExtractionResult {
  const matches = rawText.match(/\b\d{2,7}(?:\.\d{1,3})?\b/g) ?? [];
  const candidates = Array.from(
    new Set(
      matches.map((m) => Number(m)).filter((n) => Number.isFinite(n) && n >= 0),
    ),
  ).sort((a, b) => b - a);

  return {
    rawText,
    candidates,
    bestCandidate: candidates[0],
  };
}

/**
 * Runs client-side OCR locally in the browser using Tesseract.js WASM.
 * Images never leave the device.
 */
export async function runLocalImageOcr(
  imageInput: File | string,
  onProgress?: (percent: number) => void,
): Promise<string> {
  const worker = await createWorker("eng", 1, {
    logger: (m) => {
      if (
        m.status === "recognizing text" &&
        typeof m.progress === "number" &&
        onProgress
      ) {
        onProgress(Math.round(m.progress * 100));
      }
    },
  });

  try {
    const result = await worker.recognize(imageInput);
    return result.data.text ?? "";
  } finally {
    await worker.terminate();
  }
}
