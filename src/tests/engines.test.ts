import { describe, expect, it } from "vitest";
import { DEFAULT_TARIFF_VERSIONS } from "@/config/tariffs";
import {
  calculateApplianceConsumption,
  calculateInventoryConsumptionSummary,
  buildElectricitySnapshot
} from "@/engines/electricityConsumption";
import {
  calculateElectricityBill,
  calculateElectricitySavingsDelta
} from "@/engines/electricityTariff";
import {
  calculateWaterActivityConsumption,
  calculateWaterFlowRateLpm
} from "@/engines/waterConsumption";
import { calculateWaterBill } from "@/engines/waterTariff";
import {
  analyzeMeterReadings,
  validateMeterReadingProgression
} from "@/engines/meterReadings";
import { reconcileConsumption } from "@/engines/reconciliation";
import { evaluateUtilityBudget, solveUnitLimitFromCostBudget } from "@/engines/budget";
import { calculateApplianceReplacementPayback } from "@/engines/simulation";
import { evaluateWaterLeakTest } from "@/engines/leakDetection";
import { generateSmartInsights } from "@/engines/insights";
import { DexieStorageRepository } from "@/repositories/storageAdapter";
import { UtilitySenseDB } from "@/database/db";
import { parseBillText, parseMeterReadingText } from "@/services/billOcrParser";
import { canAddRealHousehold, getEntitlementLimits, hasProFeatureAccess } from "@/services/entitlements";
import { Appliance, Bill, Household, MeterReading, MeterReplacementEvent, WaterActivity } from "@/types/models";

const TS = "2026-12-01T00:00:00.000Z";

function makeAppliance(overrides: Partial<Appliance>): Appliance {
  return {
    id: "app_test",
    householdId: "hh_1",
    name: "Test Appliance",
    category: "other",
    quantity: 1,
    calculationMode: "rated_hours",
    ratedWatts: 100,
    standbyWatts: 0,
    schedule: {
      operatingDaysPerWeek: 7,
      dailyOperatingHours: 1,
      dutyCycle: 1,
      standbyMode: "none"
    },
    condition: "good",
    isActive: true,
    effectiveFrom: "2026-01-01",
    createdAt: TS,
    updatedAt: TS,
    ...overrides
  };
}

function makeWaterActivity(overrides: Partial<WaterActivity>): WaterActivity {
  return {
    id: "wa_test",
    householdId: "hh_1",
    name: "Test Water Activity",
    category: "custom",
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
    ...overrides
  };
}

describe("Electricity Consumption Engine (Required Verification Cases)", () => {
  it("Ten 9W LED bulbs operating 6 hours daily for 30 days consume 16.2 kWh", () => {
    const bulbs = makeAppliance({
      name: "9W LED Bulbs",
      category: "led_bulb",
      quantity: 10,
      ratedWatts: 9,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 6, dutyCycle: 1, standbyMode: "none" }
    });
    const res = calculateApplianceConsumption(bulbs, "2026-06-01", "2026-07-01", 30);
    expect(res.totalPeriodKwh).toBeCloseTo(16.2, 6);
  });

  it("Three 60W ceiling fans operating 8 hours daily for 30 days consume 43.2 kWh", () => {
    const fans = makeAppliance({
      name: "Ceiling Fans",
      category: "ceiling_fan",
      quantity: 3,
      ratedWatts: 60,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 8, dutyCycle: 1, standbyMode: "none" }
    });
    const res = calculateApplianceConsumption(fans, "2026-06-01", "2026-07-01", 30);
    expect(res.totalPeriodKwh).toBeCloseTo(43.2, 6);
  });

  it("One 150W refrigerator operating over 24h with 1/3 duty cycle for 30 days consumes 36 kWh", () => {
    const fridge = makeAppliance({
      name: "Refrigerator",
      category: "refrigerator",
      quantity: 1,
      calculationMode: "rated_duty_cycle",
      ratedWatts: 150,
      standbyWatts: 0,
      schedule: {
        operatingDaysPerWeek: 7,
        dailyOperatingHours: 24,
        dutyCycle: 1 / 3,
        standbyMode: "none"
      }
    });
    const res = calculateApplianceConsumption(fridge, "2026-06-01", "2026-07-01", 30);
    expect(res.totalPeriodKwh).toBeCloseTo(36, 6);
  });

  it("1,200W air conditioner with 1 fewer effective full-power hour/day over 30 days saves 36 kWh", () => {
    const acBefore = makeAppliance({
      name: "Split AC",
      category: "air_conditioner",
      ratedWatts: 1200,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 5, dutyCycle: 1, standbyMode: "none" }
    });
    const acAfter = makeAppliance({
      name: "Split AC",
      category: "air_conditioner",
      ratedWatts: 1200,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 4, dutyCycle: 1, standbyMode: "none" }
    });
    const kwhBefore = calculateApplianceConsumption(acBefore, "2026-06-01", "2026-07-01", 30).totalPeriodKwh;
    const kwhAfter = calculateApplianceConsumption(acAfter, "2026-06-01", "2026-07-01", 30).totalPeriodKwh;
    expect(kwhBefore - kwhAfter).toBeCloseTo(36, 6);
  });

  it("Calculates standby power without double-counting running hours and handles annual label mode", () => {
    const tv = makeAppliance({
      ratedWatts: 100,
      standbyWatts: 2,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 4, dutyCycle: 1, standbyMode: "off_hours_only" }
    });
    const tvRes = calculateApplianceConsumption(tv, "2026-06-01", "2026-07-01", 30);
    expect(tvRes.runningKwh).toBeCloseTo(12, 6);
    expect(tvRes.standbyHoursInPeriod).toBeCloseTo(20 * 30, 6);
    expect(tvRes.standbyKwh).toBeCloseTo((2 * 600) / 1000, 6);

    const labeledFridge = makeAppliance({
      calculationMode: "annual_label",
      annualLabelKwh: 365
    });
    const labelRes = calculateApplianceConsumption(labeledFridge, "2026-06-01", "2026-07-01", 30);
    expect(labelRes.totalPeriodKwh).toBeCloseTo(30, 6);
  });

  it("Preserves historical consumption snapshots when current appliance schedules are edited", () => {
    const app = makeAppliance({ ratedWatts: 1000, schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 2, dutyCycle: 1, standbyMode: "none" } });
    const summaryJan = calculateInventoryConsumptionSummary([app], [], "2026-01-01", "2026-01-31", 0, 30);
    const snapshot = buildElectricitySnapshot("hh_1", summaryJan, "2026-01-01", "2026-01-31", 3000, "tv_ceb_2026_05", true);

    // Edit appliance today
    const edited = { ...app, schedule: { ...app.schedule, dailyOperatingHours: 5 } };
    const summaryDec = calculateInventoryConsumptionSummary([edited], [], "2026-12-01", "2026-12-31", 0, 30);

    expect(snapshot.estimatedUnits).toBeCloseTo(60, 6);
    expect(summaryDec.totalPeriodKwh).toBeCloseTo(150, 6);
  });
});

describe("Electricity Tariff Engine (PUCSL Verified Schedules & Rules)", () => {
  it("Handles zero consumption cleanly", () => {
    const res = calculateElectricityBill({
      units: 0,
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: false
    });
    expect(res.energyCharge).toBe(0);
    expect(res.fixedCharge).toBe(80);
    expect(res.totalBill).toBe(80);
  });

  it("Rejects invalid negative units", () => {
    expect(() =>
      calculateElectricityBill({
        units: -10,
        billingDays: 30,
        versions: DEFAULT_TARIFF_VERSIONS,
        tariffPlanId: "plan_ceb_domestic"
      })
    ).toThrow();
  });

  it("Matches PUCSL May 2026 calculator across all threshold boundaries (30, 60, 61, 180, 181)", () => {
    // 60 kWh low user: 30*5 + 30*9 + 210 fixed = 150 + 270 + 210 = 630
    const b60 = calculateElectricityBill({
      units: 60,
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: false
    });
    expect(b60.energyCharge).toBe(420);
    expect(b60.fixedCharge).toBe(210);
    expect(b60.totalBill).toBe(630);

    // 61 kWh crosses 60 boundary: 60*14 + 1*20 + 400 fixed = 840 + 20 + 400 = 1260
    const b61 = calculateElectricityBill({
      units: 61,
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: false
    });
    expect(b61.energyCharge).toBe(860);
    expect(b61.fixedCharge).toBe(400);
    expect(b61.totalBill).toBe(1260);

    // 180 kWh: 60*14 + 30*20 + 30*28 + 60*44 + 1500 = 840 + 600 + 840 + 2640 + 1500 = 6420
    const b180 = calculateElectricityBill({
      units: 180,
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: false
    });
    expect(b180.energyCharge).toBe(4920);
    expect(b180.fixedCharge).toBe(1500);
    expect(b180.totalBill).toBe(6420);

    // 181 kWh crosses 180 boundary under May 2026 rule: 180*32.50 + 1*100 + 2500 = 5850 + 100 + 2500 = 8450
    const b181 = calculateElectricityBill({
      units: 181,
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: false
    });
    expect(b181.energyCharge).toBe(5950);
    expect(b181.fixedCharge).toBe(2500);
    expect(b181.totalBill).toBe(8450);
  });

  it("Applies proration for billing periods shorter and longer than 30 days", () => {
    // 35 days, 70 kWh -> block60 prorates to floor(60 * 35 / 30) = 70!
    // So 70 kWh over 35 days stays in Low User (0-60) band: 35*5 + 35*9 + 210 fixed = 175 + 315 + 210 = 700!
    const b35 = calculateElectricityBill({
      units: 70,
      billingDays: 35,
      startDate: "2026-06-01",
      endDate: "2026-07-06",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: false
    });
    expect(b35.energyCharge).toBe(490);
    expect(b35.fixedCharge).toBe(210);
    expect(b35.totalBill).toBe(700);

    // 25 days, 55 kWh -> block60 prorates to floor(60 * 25 / 30) = 50 -> crosses into 61-180 band!
    const b25 = calculateElectricityBill({
      units: 55,
      billingDays: 25,
      startDate: "2026-06-01",
      endDate: "2026-06-26",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: false
    });
    expect(b25.fixedCharge).toBe(400);
  });

  it("Selects historical tariff version and handles billing period crossing tariff revision date", () => {
    // Pure Jan 2025 historical tariff (0-60: 4.00/6.00 + 200 fixed)
    const jan2025 = calculateElectricityBill({
      units: 50,
      billingDays: 30,
      startDate: "2025-02-01",
      endDate: "2025-03-03",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: false
    });
    expect(jan2025.tariffVersionId).toBe("tv_ceb_2025_01");
    expect(jan2025.energyCharge).toBe(30 * 4 + 20 * 6);
    expect(jan2025.fixedCharge).toBe(200);

    // Billing cycle 2026-05-01 to 2026-05-31 crosses 2026-05-11 tariff revision
    const cross = calculateElectricityBill({
      units: 200,
      startDate: "2026-05-01",
      endDate: "2026-05-31",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: false
    });
    expect(cross.crossedTariffRevision).toBe(true);
    expect(cross.segments.length).toBe(2);
    expect(cross.segments[0].tariffVersionId).toBe("tv_ceb_2026_04");
    expect(cross.segments[1].tariffVersionId).toBe("tv_ceb_2026_05");
  });

  it("Computes true marginal tariff bill savings when dropping below a block threshold", () => {
    const delta = calculateElectricitySavingsDelta({
      baselineUnits: 190,
      savedUnits: 20, // drops from 190 to 170 kWh!
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: false
    });
    expect(delta.baselineBill.totalBill).toBe(180 * 32.5 + 10 * 100 + 2500); // 9350
    expect(delta.billSavingsLkr).toBeGreaterThan(2000);
  });
});

describe("Water Consumption & Tariff Engine", () => {
  it("8 L/min for 10 min once daily for 30 days consumes 2.4 cubic metres", () => {
    const shower = makeWaterActivity({
      calculationMode: "flow_based",
      flowRateLpm: 8,
      minutesPerUse: 10,
      usesPerDay: 1,
      applicableQuantity: 1,
      frequencyScope: "household_total"
    });
    const res = calculateWaterActivityConsumption(shower, "2026-06-01", "2026-07-01", 30);
    expect(res.totalLitres).toBeCloseTo(2400, 6);
    expect(res.totalCubicMetres).toBeCloseTo(2.4, 6);
  });

  it("225 L/day for 30 days consumes 6.75 cubic metres", () => {
    const householdDaily = makeWaterActivity({
      calculationMode: "measured_daily",
      measuredDailyLitres: 225,
      frequencyScope: "household_total"
    });
    const res = calculateWaterActivityConsumption(householdDaily, "2026-06-01", "2026-07-01", 30);
    expect(res.totalCubicMetres).toBeCloseTo(6.75, 6);
  });

  it("Calculates container flow calibration rate accurately", () => {
    // 10L bucket filled in 60s = 10 L/min; 5L filled in 30s = 10 L/min
    expect(calculateWaterFlowRateLpm(10, 60)).toBeCloseTo(10, 6);
    expect(calculateWaterFlowRateLpm(5, 30)).toBeCloseTo(10, 6);
  });

  it("Computes NWSDB 2024 Gazette 2398/19 water bill + 18% VAT and handles proration & zero use", () => {
    const zeroW = calculateWaterBill({
      unitsM3: 0,
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_nwsdb_domestic",
      includeVat: true
    });
    expect(zeroW.usageCharge).toBe(0);
    expect(zeroW.serviceCharge).toBe(300);
    expect(zeroW.vatAmount).toBe(54);
    expect(zeroW.totalBill).toBe(354);

    // 12 m3 over 30d: 5*50 + 5*70 + 2*90 = 250 + 350 + 180 = 780; service = 300; VAT 18% on 1080 = 194.40; total = 1274.40
    const w12 = calculateWaterBill({
      unitsM3: 12,
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      versions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_nwsdb_domestic",
      includeVat: true
    });
    expect(w12.usageCharge).toBe(780);
    expect(w12.serviceCharge).toBe(300);
    expect(w12.vatAmount).toBeCloseTo(194.4, 2);
    expect(w12.totalBill).toBeCloseTo(1274.4, 2);
  });
});

describe("Meter Readings, Reconciliation, Budgets, Leak Detection & Insights", () => {
  it("Meter moving from 1000 to 1180 kWh reports 180 kWh and prevents negative readings without replacement", () => {
    const valid = validateMeterReadingProgression(1000, 1180, false);
    expect(valid.valid).toBe(true);
    expect(valid.consumedUnits).toBe(180);

    const invalid = validateMeterReadingProgression(1180, 50, false);
    expect(invalid.valid).toBe(false);

    const readings: MeterReading[] = [
      {
        id: "r1",
        householdId: "hh1",
        meterId: "m1",
        utilityType: "electricity",
        readingDateTime: "2026-06-01T08:00:00",
        value: 1000,
        unit: "kWh",
        source: "manual",
        createdAt: TS,
        updatedAt: TS
      },
      {
        id: "r2",
        householdId: "hh1",
        meterId: "m1",
        utilityType: "electricity",
        readingDateTime: "2026-07-01T08:00:00",
        value: 1180,
        unit: "kWh",
        source: "manual",
        createdAt: TS,
        updatedAt: TS
      }
    ];
    const analysis = analyzeMeterReadings(readings);
    expect(analysis.totalObservedUnits).toBe(180);
    expect(analysis.overallAverageDailyUnits).toBeCloseTo(6, 6);
  });

  it("Maintains continuity across meter replacement events", () => {
    const readings: MeterReading[] = [
      {
        id: "r1",
        householdId: "hh1",
        meterId: "m1",
        utilityType: "electricity",
        readingDateTime: "2026-06-01T08:00:00",
        value: 9900,
        unit: "kWh",
        source: "manual",
        createdAt: TS,
        updatedAt: TS
      },
      {
        id: "r2",
        householdId: "hh1",
        meterId: "m1",
        utilityType: "electricity",
        readingDateTime: "2026-07-01T08:00:00",
        value: 120,
        unit: "kWh",
        source: "manual",
        createdAt: TS,
        updatedAt: TS
      }
    ];
    const replacements: MeterReplacementEvent[] = [
      {
        id: "rep1",
        householdId: "hh1",
        meterId: "m1",
        utilityType: "electricity",
        replacementDate: "2026-06-15",
        eventType: "replacement",
        finalOldReading: 9960,
        initialNewReading: 0,
        reason: "Meter replaced",
        createdAt: TS,
        updatedAt: TS
      }
    ];
    const analysis = analyzeMeterReadings(readings, replacements);
    // Old meter span: 9960 - 9900 = 60; New meter span: 120 - 0 = 120 -> Total 180 kWh
    expect(analysis.totalObservedUnits).toBe(180);
  });

  it("Reconciles 220 kWh actual vs 180 kWh estimated to produce 40 kWh difference without labeling theft/leak", () => {
    const rec = reconcileConsumption({
      utilityType: "electricity",
      periodStart: "2026-06-01",
      periodEnd: "2026-07-01",
      actualUnits: 220,
      estimatedUnits: 180,
      hasOfficialActual: true
    });
    expect(rec.unexplainedUnits).toBe(40);
    expect(rec.coveragePercent).toBeCloseTo((180 / 220) * 100, 4);
    expect(rec.explanation.toLowerCase()).not.toContain("theft");
    expect(rec.explanation.toLowerCase()).not.toContain("confirmed leak");

    const zeroRec = reconcileConsumption({
      utilityType: "water",
      periodStart: "2026-06-01",
      periodEnd: "2026-07-01",
      actualUnits: 0,
      estimatedUnits: 0,
      hasOfficialActual: true
    });
    expect(zeroRec.unexplainedUnits).toBe(0);
    expect(zeroRec.coveragePercent).toBe(100);
  });

  it("Computes budget remaining daily target and solves cost budget equivalent units", () => {
    const evalRes = evaluateUtilityBudget({
      utilityType: "electricity",
      budget: {
        id: "b1",
        householdId: "hh1",
        monthKey: "default",
        electricityUnitTarget: 150,
        alertThresholds: [50, 75, 90, 100],
        isRecurringDefault: true,
        createdAt: TS,
        updatedAt: TS
      },
      consumedUnitsToDate: 110,
      projectedFinalUnits: 165,
      estimatedCostToDate: 3000,
      projectedFinalCost: 5000,
      remainingDays: 10,
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      tariffVersions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic"
    });
    expect(evalRes.remainingUnitsToTarget).toBe(40);
    expect(evalRes.recommendedDailyUnitsRemaining).toBeCloseTo(4, 6);
    expect(evalRes.triggeredThresholds).toEqual([50]);

    const maxUnitsFor6500 = solveUnitLimitFromCostBudget({
      utilityType: "electricity",
      costBudget: 6500,
      billingDays: 30,
      startDate: "2026-06-01",
      endDate: "2026-07-01",
      tariffVersions: DEFAULT_TARIFF_VERSIONS,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: false
    });
    expect(maxUnitsFor6500).toBeGreaterThanOrEqual(179);
    expect(maxUnitsFor6500).toBeLessThanOrEqual(180.5);
  });

  it("Evaluates water leak test and appliance replacement payback including zero/negative savings", () => {
    const leak = evaluateWaterLeakTest({
      startReadingM3: 100.0,
      endReadingM3: 100.03,
      durationHours: 2,
      confirmedNoIntentionalUse: true,
      waterTariffVersions: DEFAULT_TARIFF_VERSIONS,
      waterTariffPlanId: "plan_nwsdb_domestic"
    });
    expect(leak.litresPerHour).toBeCloseTo(15, 6);
    expect(leak.status).toBe("suspected_leak");

    const oldFridge = makeAppliance({ ratedWatts: 180, schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 24, dutyCycle: 1 / 3, standbyMode: "none" } });
    const zeroPayback = calculateApplianceReplacementPayback({
      existingAppliance: oldFridge,
      allHouseholdAppliances: [oldFridge],
      replacementWatts: 220, // worse wattage!
      purchasePriceLkr: 150000,
      periodStart: "2026-06-01",
      endDate: "2026-07-01",
      periodEnd: "2026-07-01",
      electricityTariffVersions: DEFAULT_TARIFF_VERSIONS,
      electricityTariffPlanId: "plan_ceb_domestic"
    } as Parameters<typeof calculateApplianceReplacementPayback>[0]);
    expect(zeroPayback.simplePaybackMonths).toBeNull();
    expect(zeroPayback.status).toBe("higher_consumption");
  });

  it("Generates explainable bill insights without inventing causes", () => {
    const b1: Bill = {
      id: "b1",
      householdId: "hh1",
      utilityAccountId: "acc1",
      utilityType: "electricity",
      providerId: "prov_ceb",
      providerName: "CEB",
      tariffCategory: "Domestic",
      origin: "official_bill",
      billingStartDate: "2026-06-01",
      billingEndDate: "2026-07-01",
      billingDays: 30,
      consumedUnits: 205,
      energyOrUsageCharge: 9100,
      fixedOrServiceCharge: 2500,
      sewerageCharge: 0,
      taxesAndLevies: 290,
      previousOutstandingBalance: 0,
      additionalCharges: 0,
      adjustmentsAndDiscounts: 0,
      currentPeriodTotal: 11890,
      totalPayable: 11890,
      issueDate: "2026-07-02",
      dueDate: "2026-07-16",
      paymentStatus: "unpaid",
      paidAmount: 0,
      attachmentIds: [],
      isOfficialManualEntry: true,
      createdAt: TS,
      updatedAt: TS
    };
    const b0: Bill = {
      ...b1,
      id: "b0",
      billingStartDate: "2026-05-02",
      billingEndDate: "2026-06-01",
      consumedUnits: 150,
      currentPeriodTotal: 5227.5,
      totalPayable: 5227.5,
      paymentStatus: "paid",
      paidAmount: 5227.5
    };

    const insights = generateSmartInsights({
      householdId: "hh1",
      electricityBills: [b1, b0],
      waterBills: [],
      appliances: [],
      waterActivities: [],
      events: [],
      electricityTariffVersions: DEFAULT_TARIFF_VERSIONS,
      electricityTariffPlanId: "plan_ceb_domestic",
      waterTariffVersions: DEFAULT_TARIFF_VERSIONS,
      waterTariffPlanId: "plan_nwsdb_domestic",
      occupantsCount: 4
    });

    expect(insights.some((i) => i.title.includes("180 kWh"))).toBe(true);
  });

  it("Persists offline IndexedDB data and exports/restores full backup bundles", async () => {
    const testDb = new UtilitySenseDB(`TestDB_${Date.now()}`);
    const repo = new DexieStorageRepository(testDb);
    await testDb.households.put({
      id: "hh_persist",
      name: "Kandy Home",
      countryCode: "LK",
      currency: "LKR",
      currencySymbol: "Rs.",
      timezone: "Asia/Colombo",
      houseType: "house",
      roomCount: 5,
      occupantsCount: 3,
      billingCycleStartDay: 1,
      createdAt: TS,
      updatedAt: TS
    });
    await testDb.bills.put({
      id: "bill_partial",
      householdId: "hh_persist",
      utilityAccountId: "acc_e",
      utilityType: "electricity",
      providerId: "prov_ceb",
      providerName: "CEB",
      tariffCategory: "Domestic",
      origin: "official_bill",
      billingStartDate: "2026-10-01",
      billingEndDate: "2026-10-31",
      billingDays: 30,
      consumedUnits: 100,
      energyOrUsageCharge: 1720,
      fixedOrServiceCharge: 1000,
      sewerageCharge: 0,
      taxesAndLevies: 68,
      previousOutstandingBalance: 0,
      additionalCharges: 0,
      adjustmentsAndDiscounts: 0,
      currentPeriodTotal: 2788,
      totalPayable: 2788,
      issueDate: "2026-11-01",
      dueDate: "2026-11-15",
      paymentStatus: "partial",
      paidAmount: 1000,
      attachmentIds: [],
      isOfficialManualEntry: true,
      createdAt: TS,
      updatedAt: TS
    });

    const bundle = await repo.exportFullBundle();
    expect(bundle.data.households).toHaveLength(1);
    expect(bundle.data.bills[0].totalPayable - bundle.data.bills[0].paidAmount).toBe(1788);

    await repo.clearAllHouseholdData();
    expect(await testDb.households.count()).toBe(0);

    await repo.importBundle(bundle, "replace");
    expect(await testDb.households.count()).toBe(1);
    expect((await testDb.bills.get("bill_partial"))?.paidAmount).toBe(1000);

    await testDb.delete();
  });
});

describe("Bill & Meter OCR Field Extraction Parser", () => {
  it("Extracts CEB electricity bill fields accurately from scanned/pasted text", () => {
    const sample = `
      CEYLON ELECTRICITY BOARD
      Account No: 0123456789
      Billing Period: 01/10/2026 - 31/10/2026
      Previous Reading: 12450
      Current Reading: 12630
      Energy Charge: Rs. 4,920.00
      Fixed Charge: Rs. 1,500.00
      SSCL: Rs. 160.50
      Due Date: 14/11/2026
      Total Payable: Rs. 6,580.50
    `;
    const res = parseBillText(sample, "electricity");
    expect(res.fields.detectedProvider).toBe("CEB");
    expect(res.fields.detectedUtility).toBe("electricity");
    expect(res.fields.accountNumber).toBe("0123456789");
    expect(res.fields.billingStartDate).toBe("2026-10-01");
    expect(res.fields.billingEndDate).toBe("2026-10-31");
    expect(res.fields.dueDate).toBe("2026-11-14");
    expect(res.fields.previousReading).toBe(12450);
    expect(res.fields.currentReading).toBe(12630);
    expect(res.fields.consumedUnits).toBe(180);
    expect(res.fields.energyOrUsageCharge).toBe(4920);
    expect(res.fields.fixedOrServiceCharge).toBe(1500);
    expect(res.fields.taxesAndLevies).toBe(160.5);
    expect(res.fields.totalPayable).toBe(6580.5);
  });

  it("Extracts NWSDB water bill fields and refuses to invent fields on empty text", () => {
    const sample = `
      NATIONAL WATER SUPPLY & DRAINAGE BOARD (NWSDB)
      A/C No: 10/045/2281/0
      Previous Reading: 840
      Current Reading: 855
      Usage Charge: Rs. 1,050.00
      Service Charge: Rs. 300.00
      VAT: Rs. 243.00
      Net Payable: Rs. 1,593.00
    `;
    const res = parseBillText(sample, "water");
    expect(res.fields.detectedProvider).toBe("NWSDB");
    expect(res.fields.detectedUtility).toBe("water");
    expect(res.fields.consumedUnits).toBe(15);
    expect(res.fields.energyOrUsageCharge).toBe(1050);
    expect(res.fields.fixedOrServiceCharge).toBe(300);
    expect(res.fields.taxesAndLevies).toBe(243);
    expect(res.fields.totalPayable).toBe(1593);

    const empty = parseBillText("unreadable smudge ???");
    expect(empty.extractedCount).toBe(0);

    const meter = parseMeterReadingText("CEB kWh 12642 05");
    expect(meter.bestCandidate).toBe(12642);
  });
});

describe("Entitlements & Subscription Tier Logic", () => {
  it("Enforces Free 2-real-household limit while excluding Demo households, and unlocks unlimited on Pro", () => {
    const mkHh = (id: string, isDemo = false): Household => ({
      id,
      name: id,
      countryCode: "LK",
      currency: "LKR",
      currencySymbol: "Rs.",
      timezone: "Asia/Colombo",
      houseType: "house",
      roomCount: 4,
      occupantsCount: 4,
      billingCycleStartDay: 1,
      isDemo,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z"
    });

    const twoRealPlusDemo = [mkHh("demo_1", true), mkHh("hh_1", false), mkHh("hh_2", false)];
    const oneRealPlusDemo = [mkHh("demo_1", true), mkHh("hh_1", false)];

    expect(canAddRealHousehold(oneRealPlusDemo, "free").allowed).toBe(true);
    expect(canAddRealHousehold(twoRealPlusDemo, "free")).toEqual({
      allowed: false,
      realCount: 2,
      limit: 2
    });
    expect(canAddRealHousehold(twoRealPlusDemo, "pro").allowed).toBe(true);

    expect(getEntitlementLimits("free").canUseCloudSync).toBe(false);
    expect(hasProFeatureAccess("pro", "cloud_sync")).toBe(true);
    expect(hasProFeatureAccess("pro", "shared_members")).toBe(false);
    expect(hasProFeatureAccess("family_pro", "shared_members")).toBe(true);
  });
});
