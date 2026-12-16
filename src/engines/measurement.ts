import { Appliance, ApplianceMeasurement } from "@/types/models";

const CYCLING = new Set([
  "refrigerator",
  "freezer",
  "air_conditioner",
  "water_heater",
]);

/** Average power from a measured energy over a known duration: W = kWh × 1000 ÷ hours. */
export function averageWattsFromEnergy(kwh: number, hours: number): number {
  if (!Number.isFinite(kwh) || kwh < 0)
    throw new Error("Measured energy cannot be negative.");
  if (!Number.isFinite(hours) || hours <= 0)
    throw new Error("Measurement duration must be greater than zero.");
  return (kwh * 1000) / hours;
}

export interface MeasurementApplication {
  updates: Partial<Appliance>;
  summary: string;
  warnings: string[];
}

/**
 * Convert a measurement into updated appliance inputs. Measurements are per ONE unit; the
 * appliance quantity still multiplies the result.
 *
 * - smart_plug / submeter / meter_isolation (kWh over hours)  measured_average with the average
 *   watts while operating. Duty cycle is not applied again because the average already includes it.
 * - energy_label  annual_label mode.
 * - nameplate_label  replaces rated watts only (calculation mode unchanged).
 */
export function applyMeasurementToAppliance(
  appliance: Appliance,
  m: ApplianceMeasurement,
): MeasurementApplication {
  const warnings: string[] = [];
  switch (m.method) {
    case "smart_plug":
    case "submeter":
    case "meter_isolation": {
      if (m.measuredKwh === undefined || !m.durationHours) {
        throw new Error(
          "Energy (kWh) and duration are required for this measurement.",
        );
      }
      const avgW = averageWattsFromEnergy(m.measuredKwh, m.durationHours);
      if (CYCLING.has(appliance.category) && m.durationHours < 24) {
        warnings.push(
          "Thermostat/compressor appliances should be measured for at least 24 hours (ideally 7 days) to capture full on/off cycling.",
        );
      }
      if (m.method === "meter_isolation") {
        warnings.push(
          "Isolation tests include any other load still running in the house. Treat the result as an upper bound.",
        );
      }
      const isContinuous =
        CYCLING.has(appliance.category) ||
        appliance.schedule.dailyOperatingHours >= 23.5;
      return {
        updates: {
          calculationMode: "measured_average",
          measuredAvgWatts: Math.round(avgW * 100) / 100,
          wattageSource: "measured",
          schedule: isContinuous
            ? { ...appliance.schedule, dailyOperatingHours: 24, dutyCycle: 1 }
            : appliance.schedule,
        },
        summary: `${m.measuredKwh} kWh over ${m.durationHours} h = ${avgW.toFixed(1)} W average${isContinuous ? ", applied over 24 h/day" : ", applied over the scheduled hours"}.`,
        warnings,
      };
    }
    case "energy_label": {
      if (!m.annualLabelKwh || m.annualLabelKwh <= 0)
        throw new Error("Annual kWh from the label is required.");
      return {
        updates: {
          calculationMode: "annual_label",
          annualLabelKwh: m.annualLabelKwh,
          wattageSource: "energy_label",
        },
        summary: `Energy label ${m.annualLabelKwh} kWh/year ≈ ${(m.annualLabelKwh / 365).toFixed(2)} kWh/day.`,
        warnings: [
          "Label figures come from standard test conditions. Real use in warm climates can be higher.",
        ],
      };
    }
    case "nameplate_label": {
      if (!m.nameplateWatts || m.nameplateWatts <= 0)
        throw new Error("Rated watts from the label are required.");
      if (
        CYCLING.has(appliance.category) &&
        appliance.calculationMode === "rated_hours"
      ) {
        warnings.push(
          "Rated watts is maximum draw. For cycling appliances use a duty cycle or a measurement.",
        );
      }
      return {
        updates: {
          ratedWatts: m.nameplateWatts,
          wattageSource: "nameplate_label",
          isPresetDefault: false,
        },
        summary: `Rated power set to ${m.nameplateWatts} W from the appliance rating label.`,
        warnings,
      };
    }
  }
}
