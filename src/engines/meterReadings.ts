import { MeterReading, MeterReplacementEvent } from "@/types/models";
import { diffDays } from "@/utils/dates";

export interface MeterInterval {
  fromReadingId: string;
  toReadingId: string;
  fromDate: string;
  toDate: string;
  days: number;
  startValue: number;
  endValue: number;
  consumedUnits: number;
  averageDailyUnits: number;
  crossedReplacement: boolean;
  isEstimatedInterpolation: boolean;
}

export interface MeterAnalysisResult {
  intervals: MeterInterval[];
  totalObservedUnits: number;
  totalObservedDays: number;
  overallAverageDailyUnits: number;
  highestDailyInterval?: MeterInterval;
  latestReading?: MeterReading;
  observationCount: number;
  trendDirection: "up" | "down" | "flat" | "insufficient_data";
  percentChangeFromPreviousInterval?: number;
}

/**
 * Validate whether a new reading is valid relative to the prior reading.
 * Prevents invalid negative consumption unless a replacement/reset/rollover event is explicitly marked.
 */
export function validateMeterReadingProgression(
  previousValue: number | undefined,
  newValue: number,
  allowResetOrReplacement = false
): { valid: boolean; consumedUnits: number; error?: string } {
  if (!Number.isFinite(newValue) || newValue < 0) {
    return { valid: false, consumedUnits: 0, error: "Meter reading must be a non-negative number." };
  }
  if (previousValue === undefined) {
    return { valid: true, consumedUnits: 0 };
  }
  const diff = newValue - previousValue;
  if (diff < 0 && !allowResetOrReplacement) {
    return {
      valid: false,
      consumedUnits: 0,
      error: `New reading (${newValue}) is lower than previous reading (${previousValue}). Record a meter replacement, reset, or rollover event if the meter was changed.`
    };
  }
  return { valid: true, consumedUnits: Math.max(0, diff) };
}

/**
 * Computes reading intervals chronologically while seamlessly preserving continuity across
 * meter replacement / reset / rollover events without fabricating daily points between sparse readings.
 */
export function analyzeMeterReadings(
  readings: MeterReading[],
  replacements: MeterReplacementEvent[] = [],
  periodStart?: string,
  periodEnd?: string
): MeterAnalysisResult {
  const sorted = [...readings].sort((a, b) =>
    a.readingDateTime.localeCompare(b.readingDateTime)
  );

  const filtered = sorted.filter((r) => {
    const d = r.readingDateTime.slice(0, 10);
    if (periodStart && d < periodStart) return false;
    if (periodEnd && d > periodEnd) return false;
    return true;
  });

  const targetList = filtered.length >= 2 ? filtered : sorted;

  if (targetList.length === 0) {
    return {
      intervals: [],
      totalObservedUnits: 0,
      totalObservedDays: 0,
      overallAverageDailyUnits: 0,
      observationCount: 0,
      trendDirection: "insufficient_data"
    };
  }

  if (targetList.length === 1) {
    return {
      intervals: [],
      totalObservedUnits: 0,
      totalObservedDays: 0,
      overallAverageDailyUnits: 0,
      latestReading: targetList[0],
      observationCount: 1,
      trendDirection: "insufficient_data"
    };
  }

  const intervals: MeterInterval[] = [];
  for (let i = 1; i < targetList.length; i++) {
    const prev = targetList[i - 1];
    const curr = targetList[i];
    const fromDate = prev.readingDateTime.slice(0, 10);
    const toDate = curr.readingDateTime.slice(0, 10);
    const rawDays = diffDays(fromDate, toDate);
    const days = Math.max(1, rawDays);

    // Check if there is a meter replacement event between prev and curr
    const crossingRep = replacements.find((rep) => {
      const repDate = rep.replacementDate.slice(0, 10);
      return (
        rep.meterId === curr.meterId &&
        repDate >= fromDate &&
        repDate <= toDate &&
        curr.value < prev.value
      );
    });

    let consumedUnits = 0;
    let crossedReplacement = false;

    if (crossingRep) {
      crossedReplacement = true;
      const oldSpan = Math.max(0, crossingRep.finalOldReading - prev.value);
      const newSpan = Math.max(0, curr.value - crossingRep.initialNewReading);
      consumedUnits = oldSpan + newSpan;
    } else if (
      curr.source === "meter_replacement_initial" ||
      prev.source === "meter_replacement_final"
    ) {
      crossedReplacement = true;
      consumedUnits = 0;
    } else {
      consumedUnits = Math.max(0, curr.value - prev.value);
    }

    intervals.push({
      fromReadingId: prev.id,
      toReadingId: curr.id,
      fromDate,
      toDate,
      days,
      startValue: prev.value,
      endValue: curr.value,
      consumedUnits,
      averageDailyUnits: consumedUnits / days,
      crossedReplacement,
      isEstimatedInterpolation: false
    });
  }

  const meaningfulIntervals = intervals.filter(
    (iv) => !(iv.crossedReplacement && iv.consumedUnits === 0)
  );
  const totalObservedUnits = meaningfulIntervals.reduce((s, iv) => s + iv.consumedUnits, 0);
  const totalObservedDays = meaningfulIntervals.reduce((s, iv) => s + iv.days, 0);
  const overallAverageDailyUnits =
    totalObservedDays > 0 ? totalObservedUnits / totalObservedDays : 0;

  const highestDailyInterval =
    meaningfulIntervals.length > 0
      ? [...meaningfulIntervals].sort((a, b) => b.averageDailyUnits - a.averageDailyUnits)[0]
      : undefined;

  let trendDirection: MeterAnalysisResult["trendDirection"] = "insufficient_data";
  let percentChangeFromPreviousInterval: number | undefined;
  if (meaningfulIntervals.length >= 2) {
    const prevIv = meaningfulIntervals[meaningfulIntervals.length - 2];
    const currIv = meaningfulIntervals[meaningfulIntervals.length - 1];
    if (prevIv.averageDailyUnits > 0) {
      percentChangeFromPreviousInterval =
        ((currIv.averageDailyUnits - prevIv.averageDailyUnits) / prevIv.averageDailyUnits) * 100;
      if (percentChangeFromPreviousInterval > 3) trendDirection = "up";
      else if (percentChangeFromPreviousInterval < -3) trendDirection = "down";
      else trendDirection = "flat";
    }
  }

  return {
    intervals: meaningfulIntervals,
    totalObservedUnits,
    totalObservedDays,
    overallAverageDailyUnits,
    highestDailyInterval,
    latestReading: targetList[targetList.length - 1],
    observationCount: targetList.length,
    trendDirection,
    percentChangeFromPreviousInterval
  };
}
