import { describe, expect, it } from "vitest";
import { DEFAULT_TARIFF_VERSIONS } from "@/config/tariffs";
import {
  calculateApplianceEnergyDetailed,
  calculateHouseholdElectricity,
  identifyPeakBand,
  resolveApplianceStateOn,
} from "@/engines/applianceEnergy";
import {
  resolveScheduleForDate,
  weeklyScheduledHours,
} from "@/engines/schedule";
import {
  calculateHouseholdWater,
  litresPerUseFlow,
  litresToWaterUnits,
} from "@/engines/waterUsage";
import { calculateWaterFlowRateLpm } from "@/engines/waterConsumption";
import { calculateApplianceConsumption } from "@/engines/electricityConsumption";
import { reconcileConsumption } from "@/engines/reconciliation";
import {
  investigateElectricityBill,
  investigateWaterBill,
} from "@/engines/billInvestigation";
import { analyzeBillChange } from "@/engines/rootCause";
import { planConsumptionTarget } from "@/engines/targets";
import {
  applyMeasurementToAppliance,
  averageWattsFromEnergy,
} from "@/engines/measurement";
import {
  assessApplianceInputs,
  summarizeSourceQuality,
} from "@/engines/dataQuality";
import { calculateElectricityBill } from "@/engines/electricityTariff";
import {
  Appliance,
  ApplianceHistory,
  ApplianceMeasurement,
  ApplianceUsageLog,
  Bill,
  WaterActivity,
  WaterActivityLog,
} from "@/types/models";

const TS = "2026-12-01T00:00:00.000Z";

function app(o: Partial<Appliance>): Appliance {
  return {
    id: "a1",
    householdId: "hh",
    name: "Appliance",
    category: "other",
    quantity: 1,
    calculationMode: "rated_hours",
    ratedWatts: 100,
    standbyWatts: 0,
    schedule: {
      operatingDaysPerWeek: 7,
      dailyOperatingHours: 1,
      dutyCycle: 1,
      standbyMode: "none",
    },
    condition: "good",
    isActive: true,
    effectiveFrom: "2026-01-01",
    createdAt: TS,
    updatedAt: TS,
    ...o,
  };
}

function water(o: Partial<WaterActivity>): WaterActivity {
  return {
    id: "w1",
    householdId: "hh",
    name: "Shower",
    category: "showering",
    calculationMode: "flow_based",
    applicableQuantity: 1,
    frequencyScope: "household_total",
    flowRateLpm: 8,
    minutesPerUse: 10,
    usesPerDay: 1,
    litresPerUse: 0,
    operatingDaysPerWeek: 7,
    isActive: true,
    effectiveFrom: "2026-01-01",
    createdAt: TS,
    updatedAt: TS,
    ...o,
  };
}

function bill(o: Partial<Bill>): Bill {
  return {
    id: "b",
    householdId: "hh",
    utilityAccountId: "acc",
    utilityType: "electricity",
    providerId: "p",
    providerName: "CEB",
    tariffCategory: "Domestic",
    origin: "official_bill",
    billingStartDate: "2026-06-01",
    billingEndDate: "2026-07-01",
    billingDays: 30,
    consumedUnits: 250,
    energyOrUsageCharge: 0,
    fixedOrServiceCharge: 0,
    sewerageCharge: 0,
    taxesAndLevies: 0,
    previousOutstandingBalance: 0,
    additionalCharges: 0,
    adjustmentsAndDiscounts: 0,
    currentPeriodTotal: 0,
    totalPayable: 0,
    issueDate: "2026-07-02",
    dueDate: "2026-07-16",
    paymentStatus: "unpaid",
    paidAmount: 0,
    attachmentIds: [],
    isOfficialManualEntry: true,
    createdAt: TS,
    updatedAt: TS,
    ...o,
  };
}

const JUNE = { periodStart: "2026-06-01", periodEnd: "2026-07-01" }; // 30 days, 1 June 2026 is a Monday

describe("Acceptance examples (calendar-accurate engine)", () => {
  it("Ten 9W bulbs for 6 h daily over 30 days = 16.2 kWh", () => {
    const r = calculateApplianceEnergyDetailed({
      appliance: app({
        quantity: 10,
        ratedWatts: 9,
        schedule: {
          operatingDaysPerWeek: 7,
          dailyOperatingHours: 6,
          dutyCycle: 1,
          standbyMode: "none",
        },
      }),
      ...JUNE,
    });
    expect(r.totalKwh).toBeCloseTo(16.2, 9);
    expect(r.dailyKwh).toBeCloseTo(0.54, 9);
    expect(r.hourlyKwh).toBeCloseTo(0.09, 9);
  });

  it("Three 60W fans for 8 h daily over 30 days = 43.2 kWh", () => {
    const r = calculateApplianceEnergyDetailed({
      appliance: app({
        quantity: 3,
        ratedWatts: 60,
        schedule: {
          operatingDaysPerWeek: 7,
          dailyOperatingHours: 8,
          dutyCycle: 1,
          standbyMode: "none",
        },
      }),
      ...JUNE,
    });
    expect(r.totalKwh).toBeCloseTo(43.2, 9);
  });

  it("150W refrigerator at 1/3 duty cycle over 30 days = 36 kWh, duty cycle applied once", () => {
    const fridge = app({
      category: "refrigerator",
      calculationMode: "rated_duty_cycle",
      ratedWatts: 150,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 24,
        dutyCycle: 1 / 3,
        standbyMode: "none",
      },
    });
    expect(
      calculateApplianceEnergyDetailed({ appliance: fridge, ...JUNE }).totalKwh,
    ).toBeCloseTo(36, 9);
    // measured_average must ignore dutyCycle (prevents double application)
    const measured = {
      ...fridge,
      calculationMode: "measured_average" as const,
      measuredAvgWatts: 50,
    };
    expect(
      calculateApplianceEnergyDetailed({ appliance: measured, ...JUNE })
        .totalKwh,
    ).toBeCloseTo(36, 9);
  });

  it("8 L/min shower for 10 minutes daily over 30 days = 2,400 litres", () => {
    const r = calculateHouseholdWater({
      activities: [water({})],
      rooms: [],
      occupantsCount: 1,
      ...JUNE,
    });
    expect(r.totalLitres).toBeCloseTo(2400, 9);
    expect(r.totalCubicMetres).toBeCloseTo(2.4, 9);
    expect(litresPerUseFlow(8, 10)).toBe(80);
    expect(litresToWaterUnits(2400)).toBeCloseTo(2.4, 9);
  });

  it("250 kWh actual vs 225 kWh estimated = 25 kWh unexplained, 90% coverage", () => {
    const r = reconcileConsumption({
      utilityType: "electricity",
      periodStart: "a",
      periodEnd: "b",
      actualUnits: 250,
      estimatedUnits: 225,
      hasOfficialActual: true,
    });
    expect(r.unexplainedUnits).toBeCloseTo(25, 9);
    expect(r.coveragePercent).toBeCloseTo(90, 9);
  });

  it("20,000 L actual vs 18,000 L estimated = 2,000 L unexplained", () => {
    const r = reconcileConsumption({
      utilityType: "water",
      periodStart: "a",
      periodEnd: "b",
      actualUnits: 20,
      estimatedUnits: 18,
      hasOfficialActual: true,
    });
    expect(r.unexplainedUnits * 1000).toBeCloseTo(2000, 6);
  });
});

describe("Usage schedules", () => {
  it("Weekday/weekend fan (Mon–Fri 8 h, Sat–Sun 12 h) follows the actual calendar of June 2026", () => {
    // June 2026: 22 weekdays + 8 weekend days  22×8 + 8×12 = 272 h × 60 W = 16.32 kWh
    const fan = app({
      ratedWatts: 60,
      schedule: {
        pattern: "weekday_weekend",
        weekdayHours: 8,
        weekendHours: 12,
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 8,
        dutyCycle: 1,
        standbyMode: "none",
      },
    });
    const r = calculateApplianceEnergyDetailed({ appliance: fan, ...JUNE });
    expect(r.operatingHours).toBeCloseTo(272, 9);
    expect(r.totalKwh).toBeCloseTo(16.32, 9);
    expect(weeklyScheduledHours(fan.schedule)).toBe(64);
    // the legacy date-based entry point honours the same schedule
    expect(
      calculateApplianceConsumption(fan, JUNE.periodStart, JUNE.periodEnd)
        .totalPeriodKwh,
    ).toBeCloseTo(16.32, 9);
  });

  it("Per-day schedule, seasonal rule and temporary change precedence", () => {
    const s = {
      pattern: "per_day" as const,
      perDayHours: [0, 1, 2, 3, 4, 5, 6],
      seasonalRules: [
        { id: "s", label: "Hot season", months: [4], dailyHours: 10 },
      ],
      temporaryChanges: [
        {
          id: "t",
          label: "Guests",
          startDate: "2026-04-10",
          endDate: "2026-04-12",
          dailyHours: 20,
        },
      ],
      operatingDaysPerWeek: 7,
      dailyOperatingHours: 0,
      dutyCycle: 1,
      standbyMode: "none" as const,
    };
    expect(resolveScheduleForDate(s, "2026-06-03").hoursOnActiveDay).toBe(3); // Wednesday
    expect(resolveScheduleForDate(s, "2026-06-07").activeFraction).toBe(0); // Sunday 0 h
    expect(resolveScheduleForDate(s, "2026-04-01").hoursOnActiveDay).toBe(10); // seasonal
    expect(resolveScheduleForDate(s, "2026-04-11").hoursOnActiveDay).toBe(20); // temporary wins
  });

  it("Actual usage logs replace the schedule on logged days without double counting", () => {
    const ac = app({
      id: "ac",
      ratedWatts: 1000,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 4,
        dutyCycle: 1,
        standbyMode: "none",
      },
    });
    const logs: ApplianceUsageLog[] = [
      {
        id: "l1",
        householdId: "hh",
        applianceId: "ac",
        date: "2026-06-01",
        hours: 10,
        source: "user_recorded",
        createdAt: TS,
        updatedAt: TS,
      },
      {
        id: "l2",
        householdId: "hh",
        applianceId: "ac",
        date: "2026-06-02",
        kwh: 2.5,
        source: "smart_plug",
        createdAt: TS,
        updatedAt: TS,
      },
      // duplicate log on the same day: latest wins, never summed
      {
        id: "l3",
        householdId: "hh",
        applianceId: "ac",
        date: "2026-06-01",
        hours: 6,
        source: "user_recorded",
        createdAt: TS,
        updatedAt: "2026-12-02T00:00:00.000Z",
      },
    ];
    const r = calculateApplianceEnergyDetailed({
      appliance: ac,
      ...JUNE,
      logs,
    });
    // 28 scheduled days × 4 kWh + 6 kWh (logged hours) + 2.5 kWh (measured)
    expect(r.totalKwh).toBeCloseTo(28 * 4 + 6 + 2.5, 9);
    expect(r.loggedDays).toBe(2);
    expect(r.sourceBreakdown.appliance_measurement).toBeCloseTo(2.5, 9);
    expect(r.sourceBreakdown.user_recorded_time).toBeCloseTo(6, 9);
  });

  it("Effective-dated history: usage change mid-period uses each version on its own dates", () => {
    const ac = app({
      id: "ac",
      ratedWatts: 1000,
      effectiveFrom: "2026-06-16",
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 6,
        dutyCycle: 1,
        standbyMode: "none",
      },
    });
    const {
      id: _i,
      createdAt: _c,
      updatedAt: _u,
      ...snap
    } = {
      ...ac,
      effectiveFrom: "2026-01-01",
      schedule: { ...ac.schedule, dailyOperatingHours: 4 },
    };
    const history: ApplianceHistory[] = [
      {
        id: "h1",
        householdId: "hh",
        applianceId: "ac",
        effectiveFrom: "2026-01-01",
        effectiveTo: "2026-06-16",
        snapshotState: snap,
        changeReason: "AC use up",
        createdAt: TS,
        updatedAt: TS,
      },
    ];
    const r = calculateApplianceEnergyDetailed({
      appliance: ac,
      ...JUNE,
      history,
    });
    expect(r.totalKwh).toBeCloseTo(15 * 4 + 15 * 6, 9);
    expect(resolveApplianceStateOn(ac, history, "2025-12-01").origin).toBe(
      "backfill",
    );
    expect(r.explanation.length).toBe(2);
  });

  it("Installation date excludes days before the appliance existed", () => {
    const r = calculateApplianceEnergyDetailed({
      appliance: app({ installationDate: "2026-06-21", ratedWatts: 1000 }),
      ...JUNE,
    });
    expect(r.notInstalledDays).toBe(20);
    expect(r.totalKwh).toBeCloseTo(10, 9);
  });

  it("Standby only on non-operating hours; zero quantity and inactive produce zero", () => {
    const tv = app({
      ratedWatts: 100,
      standbyWatts: 2,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 4,
        dutyCycle: 1,
        standbyMode: "off_hours_only",
      },
    });
    const r = calculateApplianceEnergyDetailed({ appliance: tv, ...JUNE });
    expect(r.runningKwh).toBeCloseTo(12, 9);
    expect(r.standbyKwh).toBeCloseTo((2 * 20 * 30) / 1000, 9);
    expect(
      calculateApplianceEnergyDetailed({
        appliance: app({ quantity: 0 }),
        ...JUNE,
      }).totalKwh,
    ).toBe(0);
    expect(
      calculateApplianceEnergyDetailed({
        appliance: app({ isActive: false }),
        ...JUNE,
      }).totalKwh,
    ).toBe(0);
    expect(
      calculateApplianceEnergyDetailed({
        appliance: app({}),
        periodStart: "2026-06-01",
        periodEnd: "2026-06-01",
      }).totalKwh,
    ).toBe(0);
  });

  it("Time-of-day bands sum to the total and identify the peak band", () => {
    const lights = app({
      id: "l",
      category: "led_bulb",
      quantity: 10,
      ratedWatts: 9,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 6,
        dutyCycle: 1,
        standbyMode: "none",
        timeOfDayHours: { evening: 4, night: 2 },
      },
    });
    const fridge = app({
      id: "f",
      category: "refrigerator",
      calculationMode: "annual_label",
      annualLabelKwh: 365,
    });
    const res = calculateHouseholdElectricity({
      appliances: [lights, fridge],
      rooms: [],
      ...JUNE,
    });
    const sumBands = Object.values(res.bands).reduce((s, v) => s + v, 0);
    expect(sumBands).toBeCloseTo(res.totalKwh, 9);
    expect(
      res.items.find((i) => i.applianceId === "l")!.bands.evening,
    ).toBeCloseTo(16.2 * (4 / 6), 9);
    expect(identifyPeakBand(res)!.band).toBe("evening");
  });
});

describe("Water engine", () => {
  it("Household-total vs per-person scope never double-counts members", () => {
    const perPerson = water({
      frequencyScope: "per_quantity",
      applicableQuantity: 4,
    });
    const household = water({
      id: "w2",
      frequencyScope: "household_total",
      applicableQuantity: 4,
    });
    expect(
      calculateHouseholdWater({
        activities: [perPerson],
        rooms: [],
        occupantsCount: 4,
        ...JUNE,
      }).totalLitres,
    ).toBeCloseTo(9600, 9);
    expect(
      calculateHouseholdWater({
        activities: [household],
        rooms: [],
        occupantsCount: 4,
        ...JUNE,
      }).totalLitres,
    ).toBeCloseTo(2400, 9);
  });

  it("Tank filling that supplies modeled activities is excluded (no double counting)", () => {
    const tank = water({
      id: "tank",
      name: "Tank fill",
      category: "water_tank_filling",
      calculationMode: "volume_based",
      litresPerUse: 500,
      usesPerDay: 1,
    });
    const res = calculateHouseholdWater({
      activities: [water({}), tank],
      rooms: [],
      occupantsCount: 1,
      ...JUNE,
    });
    expect(res.totalLitres).toBeCloseTo(2400, 9);
    expect(res.supplyOnlyLitres).toBeCloseTo(15000, 9);
    const independent = calculateHouseholdWater({
      activities: [{ ...tank, tankFillRole: "independent_use" }],
      rooms: [],
      occupantsCount: 1,
      ...JUNE,
    });
    expect(independent.totalLitres).toBeCloseTo(15000, 9);
  });

  it("Water logs replace the estimate on logged days", () => {
    const logs: WaterActivityLog[] = [
      {
        id: "x",
        householdId: "hh",
        activityId: "w1",
        date: "2026-06-05",
        litres: 200,
        createdAt: TS,
        updatedAt: TS,
      },
    ];
    const res = calculateHouseholdWater({
      activities: [water({})],
      rooms: [],
      occupantsCount: 1,
      ...JUNE,
      logs,
    });
    expect(res.totalLitres).toBeCloseTo(29 * 80 + 200, 9);
  });

  it("Flow measurement: 10 L in 75 s = 8 L/min; rejects zero time", () => {
    expect(calculateWaterFlowRateLpm(10, 75)).toBeCloseTo(8, 9);
    expect(() => calculateWaterFlowRateLpm(10, 0)).toThrow();
    expect(() => litresPerUseFlow(-1, 5)).toThrow();
  });
});

describe("Bill investigation & root cause", () => {
  const plan = "plan_ceb_domestic";

  it("Builds an investigation report and flags overestimation instead of hiding it", () => {
    const ac = app({
      id: "ac",
      category: "air_conditioner",
      ratedWatts: 1000,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 12,
        dutyCycle: 1,
        standbyMode: "none",
      },
    });
    const report = investigateElectricityBill({
      bill: bill({
        consumedUnits: 250,
        previousReading: 1000,
        currentReading: 1250,
      }),
      appliances: [ac],
      history: [],
      logs: [],
      rooms: [],
      events: [],
      tariffVersions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: plan,
      includeTaxes: true,
    });
    expect(report.actualSource).toBe("meter_readings_on_bill");
    expect(report.estimate.totalKwh).toBeCloseTo(360, 9);
    expect(report.overestimated).toBe(true);
    expect(report.overestimationWarning).toBeDefined();
    expect(report.unexplainedUnits).toBeCloseTo(-110, 9);
    expect(
      report.questionableAssumptions.some(
        (i) => i.entityId === "ac" && i.severity === "high",
      ),
    ).toBe(true);
  });

  it("Suggests missing appliances only when there is unexplained consumption", () => {
    const lights = app({
      id: "l",
      category: "led_bulb",
      quantity: 10,
      ratedWatts: 9,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 6,
        dutyCycle: 1,
        standbyMode: "none",
      },
    });
    const r = investigateElectricityBill({
      bill: bill({ consumedUnits: 100 }),
      appliances: [lights],
      history: [],
      logs: [],
      rooms: [],
      events: [],
      tariffVersions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: plan,
      includeTaxes: true,
    });
    expect(r.unexplainedUnits).toBeCloseTo(100 - 16.2, 9);
    expect(r.missingAppliances.some((m) => m.category === "refrigerator")).toBe(
      true,
    );
    // allocated cost ≠ marginal savings: marginal is computed from the full bill difference
    const item = r.estimate.items[0];
    const full = calculateElectricityBill({
      units: 100,
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: plan,
      includeTaxes: true,
    }).totalBill;
    const less = calculateElectricityBill({
      units: 100 - 16.2,
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: plan,
      includeTaxes: true,
    }).totalBill;
    expect(item.marginalSavingsIfRemoved).toBeCloseTo(full - less, 1);
  });

  it("Root cause: 70 kWh increase split into AC usage, new appliance and unexplained (sums exactly)", () => {
    const prevStart = "2026-05-02";
    const currStart = "2026-06-01";
    const ac = app({
      id: "ac",
      name: "AC",
      category: "air_conditioner",
      ratedWatts: 1200,
      effectiveFrom: currStart,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 5,
        dutyCycle: 1,
        standbyMode: "none",
      },
    });
    const {
      id: _i,
      createdAt: _c,
      updatedAt: _u,
      ...snap
    } = {
      ...ac,
      effectiveFrom: "2026-01-01",
      schedule: { ...ac.schedule, dailyOperatingHours: 4 },
    };
    const history: ApplianceHistory[] = [
      {
        id: "h",
        householdId: "hh",
        applianceId: "ac",
        effectiveFrom: "2026-01-01",
        effectiveTo: currStart,
        snapshotState: snap,
        changeReason: "x",
        createdAt: TS,
        updatedAt: TS,
      },
    ];
    const kettle = app({
      id: "k",
      name: "New Kettle",
      ratedWatts: 500,
      installationDate: currStart,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 1,
        dutyCycle: 1,
        standbyMode: "none",
      },
    });
    const lights = app({
      id: "l",
      name: "Lights",
      ratedWatts: 100,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 5,
        dutyCycle: 1,
        standbyMode: "none",
      },
    });

    const prev = bill({
      id: "p",
      billingStartDate: prevStart,
      billingEndDate: currStart,
      billingDays: 30,
      consumedUnits: 180,
      previousOutstandingBalance: 0,
      taxesAndLevies: 100,
    });
    const curr = bill({
      id: "c",
      consumedUnits: 250,
      previousOutstandingBalance: 1500,
      taxesAndLevies: 300,
    });
    const r = investigateElectricityBill({
      bill: curr,
      previousBill: prev,
      appliances: [ac, kettle, lights],
      history,
      logs: [],
      rooms: [],
      events: [
        {
          id: "e",
          householdId: "hh",
          utilityType: "electricity",
          eventType: "guests_visited",
          title: "Guests",
          startDate: "2026-06-10",
          createdAt: TS,
          updatedAt: TS,
        },
      ],
      tariffVersions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: plan,
      includeTaxes: true,
    });
    const rc = r.rootCause!;
    expect(rc.unitsDelta).toBeCloseTo(70, 9);
    const acC = rc.contributors.find((c) => c.relatedId === "ac")!;
    expect(acC.units).toBeCloseTo(36, 9);
    expect(acC.classification).toBe("estimated");
    const newC = rc.contributors.find((c) => c.relatedId === "k")!;
    expect(newC.kind).toBe("new_item");
    expect(newC.units).toBeCloseTo(15, 9);
    expect(rc.contributors.find((c) => c.relatedId === "l")).toBeUndefined(); // unchanged  not invented
    expect(rc.unexplainedUnits).toBeCloseTo(19, 9);
    const quantified = rc.contributors
      .filter((c) => c.kind !== "event")
      .reduce((s, c) => s + c.units, 0);
    expect(quantified).toBeCloseTo(70, 9);
    expect(
      rc.contributors.find((c) => c.kind === "event")!.classification,
    ).toBe("possible");
    expect(rc.thresholdCrossings.some((t) => t.includes("180"))).toBe(true);
    expect(rc.costDrivers.find((d) => d.key === "arrears")!.amountLkr).toBe(
      1500,
    );
    expect(rc.costDrivers.find((d) => d.key === "taxes")!.amountLkr).toBe(200);
    // Previous period (from 2 May) used the April 2026 PUCSL schedule; current uses the 11 May 2026 revision.
    const tariffEffect = rc.costDrivers.find(
      (d) => d.key === "tariff",
    )!.amountLkr;
    expect(Math.abs(tariffEffect)).toBeGreaterThan(0);
    // Duration + consumption + tariff + residual reconcile exactly to the recorded energy+fixed change (0 here)
    const pricedSum = rc.costDrivers
      .filter((d) =>
        ["duration", "consumption", "tariff", "model_residual"].includes(d.key),
      )
      .reduce((s, d) => s + d.amountLkr, 0);
    expect(pricedSum).toBeCloseTo(0, 1);
  });

  it("Normalizes by billing days: longer period with same daily use is a duration effect only", () => {
    const prev = bill({
      billingStartDate: "2026-05-01",
      billingEndDate: "2026-05-31",
      billingDays: 30,
      consumedUnits: 150,
    });
    const curr = bill({
      billingStartDate: "2026-05-31",
      billingEndDate: "2026-07-05",
      billingDays: 35,
      consumedUnits: 175,
    });
    const rc = analyzeBillChange({
      previousBill: prev,
      currentBill: curr,
      previousItems: [],
      currentItems: [],
      events: [],
      price: (u, d) => ({
        energyCharge: u * 10,
        fixedCharge: 0,
        totalBeforeTax: u * 10,
      }),
    });
    expect(rc.durationEffectUnits).toBeCloseTo(25, 9);
    expect(rc.intensityEffectUnits).toBeCloseTo(0, 9);
    expect(rc.dailyPctChange).toBeCloseTo(0, 9);
    expect(rc.unexplainedUnits).toBeCloseTo(0, 9);
    expect(rc.dataGaps.length).toBeGreaterThan(0);
  });

  it("Water bill investigation: 20 m³ actual vs 18 m³ estimated = 2,000 L unexplained, never a confirmed leak", () => {
    const shower = water({
      frequencyScope: "per_quantity",
      applicableQuantity: 1,
      flowRateLpm: 10,
      minutesPerUse: 60,
      usesPerDay: 1,
    }); // 600 L/day × 30 = 18,000 L
    const r = investigateWaterBill({
      bill: bill({ utilityType: "water", consumedUnits: 20 }),
      activities: [shower],
      history: [],
      logs: [],
      rooms: [],
      members: [],
      occupantsCount: 4,
      events: [],
      tariffVersions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_nwsdb_domestic",
      includeVat: true,
      seweragePercent: 0,
    });
    expect(r.estimatedLitres).toBeCloseTo(18000, 6);
    expect(r.unexplainedLitres).toBeCloseTo(2000, 6);
    expect(r.disclaimer).toMatch(/not a confirmed leak/);
    expect(r.savingsOpportunities[0].billSavingsLkr).toBeGreaterThan(0);
  });
});

describe("Targets, measurement & data quality", () => {
  it("150 kWh target with 110 used and 10 days left recommends 4 kWh/day", () => {
    const plan = planConsumptionTarget({
      targetUnits: 150,
      consumedUnits: 110,
      remainingDays: 10,
      currentDailyUnits: 6,
      unit: "kWh",
      items: [
        {
          id: "ac",
          name: "AC",
          dailyUnits: 6,
          unitsPerHour: 1.2,
          flexible: true,
        },
        { id: "f", name: "Fridge", dailyUnits: 1.2, flexible: false },
      ],
    });
    expect(plan.recommendedDailyUnits).toBeCloseTo(4, 9);
    expect(plan.status).toBe("at_risk");
    expect(plan.requiredDailyReduction).toBeCloseTo(2, 9);
    expect(plan.adjustments[0].id).toBe("ac");
    expect(plan.adjustments.some((a) => a.id === "f")).toBe(false);
    expect(plan.adjustments[0].reduceUnitsPerDay).toBeCloseTo(1.8, 9); // capped at 30%
    expect(plan.uncoveredDailyReduction).toBeCloseTo(0.2, 9);
    expect(
      planConsumptionTarget({
        targetUnits: 100,
        consumedUnits: 120,
        remainingDays: 5,
        currentDailyUnits: 4,
        unit: "kWh",
        items: [],
      }).status,
    ).toBe("exceeded");
  });

  it("Smart-plug measurement converts kWh over duration to measured average watts", () => {
    expect(averageWattsFromEnergy(1.2, 24)).toBeCloseTo(50, 9);
    expect(() => averageWattsFromEnergy(1, 0)).toThrow();
    expect(() => averageWattsFromEnergy(-1, 2)).toThrow();
    const fridge = app({
      category: "refrigerator",
      calculationMode: "rated_hours",
      ratedWatts: 150,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 24,
        dutyCycle: 1,
        standbyMode: "none",
      },
    });
    const m: ApplianceMeasurement = {
      id: "m",
      householdId: "hh",
      applianceId: fridge.id,
      method: "smart_plug",
      measuredAt: "2026-06-01",
      measuredKwh: 1.2,
      durationHours: 24,
      appliedToEstimate: true,
      createdAt: TS,
      updatedAt: TS,
    };
    const res = applyMeasurementToAppliance(fridge, m);
    const updated = { ...fridge, ...res.updates } as Appliance;
    expect(updated.calculationMode).toBe("measured_average");
    expect(
      calculateApplianceEnergyDetailed({ appliance: updated, ...JUNE })
        .totalKwh,
    ).toBeCloseTo(36, 9);
    expect(
      calculateApplianceEnergyDetailed({ appliance: updated, ...JUNE })
        .primarySource,
    ).toBe("appliance_measurement");
  });

  it("Data-quality rules flag full-power fridges and preset wattages; reliability is source-weighted", () => {
    const fridge = app({
      category: "refrigerator",
      ratedWatts: 150,
      isPresetDefault: true,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 24,
        dutyCycle: 1,
        standbyMode: "none",
      },
    });
    const issues = assessApplianceInputs(fridge);
    expect(issues.some((i) => i.severity === "high")).toBe(true);
    expect(issues.some((i) => i.issue.includes("preset"))).toBe(true);
    const q = summarizeSourceQuality(
      { appliance_measurement: 50, default_assumption: 50 },
      2,
      0,
    );
    expect(q.reliabilityPercent).toBeCloseTo(57.5, 9);
  });
});

describe("Leak assistant overlooked sources", () => {
  it("Does not mark a possible leak until overlooked water uses are ruled out", async () => {
    const { evaluateWaterLeakTest, OVERLOOKED_WATER_SOURCES } =
      await import("@/engines/leakDetection");
    const base = {
      startReadingM3: 100,
      endReadingM3: 100.01,
      durationHours: 2,
      confirmedNoIntentionalUse: true,
      waterTariffVersions: DEFAULT_TARIFF_VERSIONS,
      waterTariffPlanId: "plan_nwsdb_domestic",
    };
    const partial = evaluateWaterLeakTest({
      ...base,
      ruledOutSources: ["taps"],
    });
    expect(partial.litresPerHour).toBeCloseTo(5, 9);
    expect(partial.estimatedDailyLossLitres).toBeCloseTo(120, 9);
    expect(partial.readyToFlagPossibleLeak).toBe(false);
    expect(partial.uncheckedSources.length).toBe(
      OVERLOOKED_WATER_SOURCES.length - 1,
    );
    const all = evaluateWaterLeakTest({
      ...base,
      ruledOutSources: OVERLOOKED_WATER_SOURCES.map((s) => s.key),
    });
    expect(all.readyToFlagPossibleLeak).toBe(true);
    expect(all.disclaimer).toMatch(/before assuming/);
  });
});
