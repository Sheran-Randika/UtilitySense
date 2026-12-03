import { db } from "@/database/db";
import {
  DEFAULT_TARIFF_PLANS,
  DEFAULT_TARIFF_VERSIONS,
  DEFAULT_UTILITY_PROVIDERS
} from "@/config/tariffs";
import { calculateElectricityBill } from "@/engines/electricityTariff";
import { calculateWaterBill } from "@/engines/waterTariff";
import {
  Appliance,
  Bill,
  Budget,
  ConsumptionEvent,
  Household,
  HouseholdMember,
  Meter,
  MeterReading,
  Payment,
  Room,
  UserProfile,
  UserSettings,
  UtilityAccount,
  WaterActivity
} from "@/types/models";
import { addDaysIso, nowIso, todayIso } from "@/utils/dates";
import { roundCurrency } from "@/utils/formatters";

export async function ensureSystemSeeded(): Promise<void> {
  const [providerCount, planCount, versionCount, settingsCount] = await Promise.all([
    db.utilityProviders.count(),
    db.tariffPlans.count(),
    db.tariffVersions.count(),
    db.userSettings.count()
  ]);

  if (providerCount === 0) {
    await db.utilityProviders.bulkPut(DEFAULT_UTILITY_PROVIDERS);
  }
  if (planCount === 0) {
    await db.tariffPlans.bulkPut(DEFAULT_TARIFF_PLANS);
  }
  if (versionCount === 0) {
    await db.tariffVersions.bulkPut(DEFAULT_TARIFF_VERSIONS);
  }
  if (settingsCount === 0) {
    const ts = nowIso();
    const defaultSettings: UserSettings = {
      id: "settings_default",
      theme: "light",
      currency: "LKR",
      currencySymbol: "Rs.",
      language: "en",
      timezone: "Asia/Colombo",
      enableBrowserNotifications: false,
      includeElectricitySsclByDefault: true,
      includeWaterVatByDefault: true,
      defaultSeweragePercent: 0,
      supabaseSyncEnabled: false,
      createdAt: ts,
      updatedAt: ts
    };
    await db.userSettings.put(defaultSettings);
  }
}

export async function ensureUserProfile(onboardingCompleted = false): Promise<UserProfile> {
  const existing = await db.userProfiles.get("profile_default");
  if (existing) return existing;
  const ts = nowIso();
  const profile: UserProfile = {
    id: "profile_default",
    displayName: "Household Manager",
    preferredCurrency: "LKR",
    preferredLanguage: "en",
    timezone: "Asia/Colombo",
    onboardingCompleted,
    createdAt: ts,
    updatedAt: ts
  };
  await db.userProfiles.put(profile);
  return profile;
}

/**
 * Seeds a completely isolated, mathematically consistent Sri Lankan Demo Household (Section 31).
 * Every record carries `isDemo: true` and uses isolated IDs (`demo_*`) so real household data is never mixed.
 */
export async function seedDemoHousehold(): Promise<string> {
  await ensureSystemSeeded();
  const ts = nowIso();
  const demoHouseholdId = "demo_hh_colombo";

  // Check if demo household already exists
  const existing = await db.households.get(demoHouseholdId);
  if (existing) {
    return demoHouseholdId;
  }

  const household: Household = {
    id: demoHouseholdId,
    name: "Perera Residence (Demo)",
    countryCode: "LK",
    currency: "LKR",
    currencySymbol: "Rs.",
    timezone: "Asia/Colombo",
    houseType: "house",
    roomCount: 6,
    occupantsCount: 4,
    billingCycleStartDay: 1,
    defaultElectricityProviderId: "prov_ceb",
    defaultWaterProviderId: "prov_nwsdb",
    notes: "Sample Sri Lankan residential household with 12 months of illustrative records.",
    isDemo: true,
    createdAt: ts,
    updatedAt: ts
  };

  const members: HouseholdMember[] = [
    { id: "demo_mem_1", householdId: demoHouseholdId, name: "Ruwan Perera", role: "admin", dailyHomeHours: 14, active: true, isDemo: true, createdAt: ts, updatedAt: ts },
    { id: "demo_mem_2", householdId: demoHouseholdId, name: "Amara Perera", role: "adult", dailyHomeHours: 18, active: true, isDemo: true, createdAt: ts, updatedAt: ts },
    { id: "demo_mem_3", householdId: demoHouseholdId, name: "Kavindi Perera", role: "adult", dailyHomeHours: 12, active: true, isDemo: true, createdAt: ts, updatedAt: ts },
    { id: "demo_mem_4", householdId: demoHouseholdId, name: "Shenal Perera", role: "child", dailyHomeHours: 15, active: true, isDemo: true, createdAt: ts, updatedAt: ts }
  ];

  const rooms: Room[] = [
    { id: "demo_rm_living", householdId: demoHouseholdId, name: "Living Room", category: "living_room", floor: "Ground", isDemo: true, createdAt: ts, updatedAt: ts },
    { id: "demo_rm_master", householdId: demoHouseholdId, name: "Master Bedroom", category: "bedroom", floor: "Upper", isDemo: true, createdAt: ts, updatedAt: ts },
    { id: "demo_rm_bed2", householdId: demoHouseholdId, name: "Study & Bedroom 2", category: "bedroom", floor: "Upper", isDemo: true, createdAt: ts, updatedAt: ts },
    { id: "demo_rm_kitchen", householdId: demoHouseholdId, name: "Kitchen", category: "kitchen", floor: "Ground", isDemo: true, createdAt: ts, updatedAt: ts },
    { id: "demo_rm_bath", householdId: demoHouseholdId, name: "Main Bathroom", category: "bathroom", floor: "Ground", isDemo: true, createdAt: ts, updatedAt: ts },
    { id: "demo_rm_garden", householdId: demoHouseholdId, name: "Garden & Pump Shed", category: "garden", floor: "Exterior", isDemo: true, createdAt: ts, updatedAt: ts }
  ];

  const elecAccount: UtilityAccount = {
    id: "demo_acc_elec",
    householdId: demoHouseholdId,
    utilityType: "electricity",
    providerId: "prov_ceb",
    providerName: "Ceylon Electricity Board (CEB / EDL)",
    accountNumber: "0123456789",
    accountLabel: "Main CEB Domestic Supply",
    tariffCategory: "Domestic",
    tariffPlanId: "plan_ceb_domestic",
    billingCycleStartDay: 1,
    isActive: true,
    isDemo: true,
    createdAt: ts,
    updatedAt: ts
  };

  const waterAccount: UtilityAccount = {
    id: "demo_acc_water",
    householdId: demoHouseholdId,
    utilityType: "water",
    providerId: "prov_nwsdb",
    providerName: "National Water Supply & Drainage Board (NWSDB)",
    accountNumber: "10/045/2281/0",
    accountLabel: "Main NWSDB Domestic Connection",
    tariffCategory: "Domestic",
    tariffPlanId: "plan_nwsdb_domestic",
    billingCycleStartDay: 1,
    hasSewerageConnection: false,
    isActive: true,
    isDemo: true,
    createdAt: ts,
    updatedAt: ts
  };

  // Generate 12 closed monthly bills up to previous month
  const refToday = todayIso();
  const refYear = Number(refToday.slice(0, 4));
  const refMonth = Number(refToday.slice(5, 7)); // 1..12

  const elecMonthlyUnits = [148, 155, 162, 174, 192, 178, 165, 158, 169, 175, 186, 214];
  const waterMonthlyUnits = [14, 15, 14, 16, 17, 15, 14, 15, 16, 17, 16, 19];

  const bills: Bill[] = [];
  const payments: Payment[] = [];
  const meterReadings: MeterReading[] = [];

  let elecMeterCursor = 12450;
  let waterMeterCursor = 840;

  const versions = DEFAULT_TARIFF_VERSIONS;

  for (let idx = 0; idx < 12; idx++) {
    const monthsAgo = 12 - idx;
    const startDateObj = new Date(Date.UTC(refYear, refMonth - 1 - monthsAgo, 1));
    const endDateObj = new Date(Date.UTC(refYear, refMonth - monthsAgo, 1));
    const startIso = startDateObj.toISOString().slice(0, 10);
    const endIso = endDateObj.toISOString().slice(0, 10);
    const days = Math.round((endDateObj.getTime() - startDateObj.getTime()) / 86400000);

    // Electricity bill
    const eUnits = elecMonthlyUnits[idx];
    const ePrev = elecMeterCursor;
    const eCurr = ePrev + eUnits;
    elecMeterCursor = eCurr;

    const eCalc = calculateElectricityBill({
      units: eUnits,
      billingDays: days,
      startDate: startIso,
      endDate: endIso,
      versions,
      tariffPlanId: "plan_ceb_domestic",
      includeTaxes: true
    });

    const eDue = addDaysIso(endIso, 14);
    const eBillId = `demo_bill_e_${idx + 1}`;
    const isLatestElec = idx === 11;
    const eStatus = isLatestElec ? "partial" : "paid";
    const ePaidAmount = isLatestElec ? roundCurrency(eCalc.totalBill * 0.5) : eCalc.totalBill;

    bills.push({
      id: eBillId,
      householdId: demoHouseholdId,
      utilityAccountId: elecAccount.id,
      meterId: "demo_meter_elec",
      utilityType: "electricity",
      providerId: "prov_ceb",
      providerName: "CEB",
      tariffCategory: "Domestic",
      tariffVersionId: eCalc.tariffVersionId,
      origin: "official_bill",
      billingStartDate: startIso,
      billingEndDate: endIso,
      billingDays: days,
      previousReading: ePrev,
      currentReading: eCurr,
      consumedUnits: eUnits,
      energyOrUsageCharge: eCalc.energyCharge,
      fixedOrServiceCharge: eCalc.fixedCharge,
      sewerageCharge: 0,
      taxesAndLevies: eCalc.taxesAndLevies,
      previousOutstandingBalance: 0,
      additionalCharges: 0,
      adjustmentsAndDiscounts: 0,
      currentPeriodTotal: eCalc.totalBill,
      totalPayable: eCalc.totalBill,
      issueDate: addDaysIso(endIso, 1),
      dueDate: eDue,
      paymentStatus: eStatus,
      paidAmount: ePaidAmount,
      lastPaymentDate: addDaysIso(endIso, 6),
      paymentReference: `CEB-DEMO-${1001 + idx}`,
      attachmentIds: [],
      isOfficialManualEntry: true,
      notes: isLatestElec
        ? "Crossed 180 kWh threshold due to warmer weather & extra AC hours."
        : "Demo historical official bill (illustrative).",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    });

    payments.push({
      id: `demo_pay_e_${idx + 1}`,
      householdId: demoHouseholdId,
      billId: eBillId,
      utilityType: "electricity",
      amount: ePaidAmount,
      paymentDate: addDaysIso(endIso, 6),
      method: "online_banking",
      referenceNumber: `CEB-DEMO-${1001 + idx}`,
      notes: isLatestElec ? "Partial settlement recorded" : "Full bill payment",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    });

    meterReadings.push({
      id: `demo_mr_e_${idx + 1}`,
      householdId: demoHouseholdId,
      meterId: "demo_meter_elec",
      utilityType: "electricity",
      readingDateTime: `${endIso}T09:00:00`,
      value: eCurr,
      unit: "kWh",
      source: "official_bill",
      notes: "Monthly meter read",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    });

    // Water bill
    const wUnits = waterMonthlyUnits[idx];
    const wPrev = waterMeterCursor;
    const wCurr = wPrev + wUnits;
    waterMeterCursor = wCurr;

    const wCalc = calculateWaterBill({
      unitsM3: wUnits,
      billingDays: days,
      startDate: startIso,
      endDate: endIso,
      versions,
      tariffPlanId: "plan_nwsdb_domestic",
      includeVat: true,
      seweragePercent: 0
    });

    const wDue = addDaysIso(endIso, 14);
    const wBillId = `demo_bill_w_${idx + 1}`;
    const isLatestWater = idx === 11;
    const wStatus = isLatestWater ? "unpaid" : "paid";
    const wPaid = isLatestWater ? 0 : wCalc.totalBill;

    bills.push({
      id: wBillId,
      householdId: demoHouseholdId,
      utilityAccountId: waterAccount.id,
      meterId: "demo_meter_water",
      utilityType: "water",
      providerId: "prov_nwsdb",
      providerName: "NWSDB",
      tariffCategory: "Domestic",
      tariffVersionId: wCalc.tariffVersionId,
      origin: "official_bill",
      billingStartDate: startIso,
      billingEndDate: endIso,
      billingDays: days,
      previousReading: wPrev,
      currentReading: wCurr,
      consumedUnits: wUnits,
      consumedLitres: wUnits * 1000,
      energyOrUsageCharge: wCalc.usageCharge,
      fixedOrServiceCharge: wCalc.serviceCharge,
      sewerageCharge: 0,
      taxesAndLevies: wCalc.vatAmount,
      previousOutstandingBalance: 0,
      additionalCharges: 0,
      adjustmentsAndDiscounts: 0,
      currentPeriodTotal: wCalc.totalBill,
      totalPayable: wCalc.totalBill,
      issueDate: addDaysIso(endIso, 2),
      dueDate: wDue,
      paymentStatus: wStatus,
      paidAmount: wPaid,
      lastPaymentDate: isLatestWater ? undefined : addDaysIso(endIso, 7),
      paymentReference: isLatestWater ? undefined : `NWSDB-DEMO-${2001 + idx}`,
      attachmentIds: [],
      isOfficialManualEntry: true,
      notes: isLatestWater ? "Unpaid latest sample water bill" : "Demo historical water bill",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    });

    if (!isLatestWater) {
      payments.push({
        id: `demo_pay_w_${idx + 1}`,
        householdId: demoHouseholdId,
        billId: wBillId,
        utilityType: "water",
        amount: wCalc.totalBill,
        paymentDate: addDaysIso(endIso, 7),
        method: "bank_transfer",
        referenceNumber: `NWSDB-DEMO-${2001 + idx}`,
        notes: "Paid within 14 days",
        isDemo: true,
        createdAt: ts,
        updatedAt: ts
      });
    }

    meterReadings.push({
      id: `demo_mr_w_${idx + 1}`,
      householdId: demoHouseholdId,
      meterId: "demo_meter_water",
      utilityType: "water",
      readingDateTime: `${endIso}T09:30:00`,
      value: wCurr,
      unit: "m3",
      source: "official_bill",
      notes: "Monthly water meter read",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    });
  }

  // Add current-month mid-cycle readings so meter-based forecast works realistically
  const currentCycleStart = `${refYear}-${String(refMonth).padStart(2, "0")}-01`;
  const daysSinceStart = Math.max(
    1,
    Math.round(
      (Date.UTC(refYear, refMonth - 1, Number(refToday.slice(8, 10))) -
        Date.UTC(refYear, refMonth - 1, 1)) /
        86400000
    )
  );
  const midDate = addDaysIso(currentCycleStart, 1);
  const elecIncrement = Number((daysSinceStart * 5.8).toFixed(1));
  const waterIncrement = Number((daysSinceStart * 0.54).toFixed(2));
  if (midDate <= refToday) {
    meterReadings.push({
      id: "demo_mr_e_mid",
      householdId: demoHouseholdId,
      meterId: "demo_meter_elec",
      utilityType: "electricity",
      readingDateTime: `${refToday}T08:00:00`,
      value: elecMeterCursor + elecIncrement,
      unit: "kWh",
      source: "manual",
      notes: "Current cycle manual check-in",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    });
    meterReadings.push({
      id: "demo_mr_w_mid",
      householdId: demoHouseholdId,
      meterId: "demo_meter_water",
      utilityType: "water",
      readingDateTime: `${refToday}T08:15:00`,
      value: Number((waterMeterCursor + waterIncrement).toFixed(2)),
      unit: "m3",
      source: "manual",
      notes: "Current cycle manual check-in",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    });
  }

  const meters: Meter[] = [
    {
      id: "demo_meter_elec",
      householdId: demoHouseholdId,
      utilityAccountId: elecAccount.id,
      utilityType: "electricity",
      meterNumber: "CEB-EL-98241",
      label: "Main Single-Phase Meter",
      unit: "kWh",
      initialReading: 12450,
      currentReading: midDate <= refToday ? elecMeterCursor + elecIncrement : elecMeterCursor,
      installedAt: "2022-03-15",
      isActive: true,
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_meter_water",
      householdId: demoHouseholdId,
      utilityAccountId: waterAccount.id,
      utilityType: "water",
      meterNumber: "NWSDB-W-44102",
      label: "Front Gate Water Meter",
      unit: "m3",
      initialReading: 840,
      currentReading:
        midDate <= refToday ? Number((waterMeterCursor + waterIncrement).toFixed(2)) : waterMeterCursor,
      installedAt: "2021-08-01",
      isActive: true,
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    }
  ];

  // Appliances matching Section 31 exactly
  const appliances: Appliance[] = [
    {
      id: "demo_app_led",
      householdId: demoHouseholdId,
      roomId: "demo_rm_living",
      name: "9W LED Bulbs (Whole House Group)",
      category: "led_bulb",
      brand: "Philips",
      quantity: 10,
      calculationMode: "rated_hours",
      ratedWatts: 9,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 6, dutyCycle: 1, standbyMode: "none" },
      energyEfficiencyRating: "5-Star LED",
      condition: "good",
      isActive: true,
      effectiveFrom: "2025-01-01",
      notes: "10 × 9W LED bulbs across living, kitchen, and bedrooms (16.2 kWh / 30 days).",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_app_fans",
      householdId: demoHouseholdId,
      roomId: "demo_rm_living",
      name: "60W Ceiling Fans (Living & Bedrooms)",
      category: "ceiling_fan",
      brand: "KDK",
      quantity: 3,
      calculationMode: "rated_hours",
      ratedWatts: 60,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 8, dutyCycle: 1, standbyMode: "none" },
      condition: "good",
      isActive: true,
      effectiveFrom: "2025-01-01",
      notes: "3 × 60W ceiling fans × 8h/day (43.2 kWh / 30 days).",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_app_fridge",
      householdId: demoHouseholdId,
      roomId: "demo_rm_kitchen",
      name: "Two-Door Refrigerator",
      category: "refrigerator",
      brand: "LG",
      model: "GL-B282",
      quantity: 1,
      calculationMode: "rated_duty_cycle",
      ratedWatts: 150,
      standbyWatts: 0,
      annualLabelKwh: 438,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 24, dutyCycle: 1 / 3, standbyMode: "none" },
      energyEfficiencyRating: "A+",
      condition: "good",
      isActive: true,
      effectiveFrom: "2025-01-01",
      notes: "150W × 24h × 1/3 compressor duty cycle = 36 kWh / 30 days.",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_app_ac",
      householdId: demoHouseholdId,
      roomId: "demo_rm_master",
      name: "Bedroom Split AC (12000 BTU)",
      category: "air_conditioner",
      brand: "Inverter Split",
      quantity: 1,
      calculationMode: "rated_hours",
      ratedWatts: 1000,
      standbyWatts: 2,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 2.5, dutyCycle: 1, standbyMode: "off_hours_only" },
      condition: "good",
      isActive: true,
      effectiveFrom: "2025-01-01",
      notes: "Effective full-power equivalent hours (~75 kWh/month + standby).",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_app_tv",
      householdId: demoHouseholdId,
      roomId: "demo_rm_living",
      name: "43-inch LED Television",
      category: "television",
      brand: "Samsung",
      quantity: 1,
      calculationMode: "rated_hours",
      ratedWatts: 85,
      standbyWatts: 2,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 4, dutyCycle: 1, standbyMode: "off_hours_only" },
      condition: "good",
      isActive: true,
      effectiveFrom: "2025-01-01",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_app_laptop",
      householdId: demoHouseholdId,
      roomId: "demo_rm_bed2",
      name: "Work Laptop",
      category: "laptop",
      quantity: 1,
      calculationMode: "rated_hours",
      ratedWatts: 50,
      standbyWatts: 1,
      schedule: { operatingDaysPerWeek: 6, dailyOperatingHours: 6, dutyCycle: 1, standbyMode: "off_hours_only" },
      condition: "excellent",
      isActive: true,
      effectiveFrom: "2025-01-01",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_app_washer",
      householdId: demoHouseholdId,
      roomId: "demo_rm_bath",
      name: "Front-Load Washing Machine",
      category: "washing_machine",
      quantity: 1,
      calculationMode: "per_cycle",
      ratedWatts: 500,
      standbyWatts: 1.5,
      kwhPerCycle: 0.45,
      schedule: { operatingDaysPerWeek: 4, cyclesPerWeek: 4, dailyOperatingHours: 1, dutyCycle: 1, standbyMode: "all_non_operating" },
      condition: "good",
      isActive: true,
      effectiveFrom: "2025-01-01",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_app_pump",
      householdId: demoHouseholdId,
      roomId: "demo_rm_garden",
      name: "Domestic Overhead Tank Pump (0.5 HP)",
      category: "water_pump",
      quantity: 1,
      calculationMode: "rated_hours",
      ratedWatts: 500,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 0.4, dutyCycle: 1, standbyMode: "none" },
      condition: "fair",
      isActive: true,
      effectiveFrom: "2025-01-01",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_app_rice",
      householdId: demoHouseholdId,
      roomId: "demo_rm_kitchen",
      name: "Electric Rice Cooker",
      category: "rice_cooker",
      quantity: 1,
      calculationMode: "rated_hours",
      ratedWatts: 700,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 0.5, dutyCycle: 1, standbyMode: "none" },
      condition: "good",
      isActive: true,
      effectiveFrom: "2025-01-01",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    }
  ];

  // Common household water activities (~17.6 m³/month across 4 occupants)
  const waterActivities: WaterActivity[] = [
    {
      id: "demo_wa_shower",
      householdId: demoHouseholdId,
      roomId: "demo_rm_bath",
      name: "Daily Showers (4 Occupants)",
      category: "showering",
      calculationMode: "flow_based",
      applicableQuantity: 4,
      frequencyScope: "per_quantity",
      flowRateLpm: 8,
      minutesPerUse: 7.5,
      usesPerDay: 1,
      litresPerUse: 60,
      operatingDaysPerWeek: 7,
      isActive: true,
      effectiveFrom: "2025-01-01",
      notes: "240 L/day across 4 members.",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_wa_toilet",
      householdId: demoHouseholdId,
      roomId: "demo_rm_bath",
      name: "Toilet Flushing",
      category: "toilet_flushing",
      calculationMode: "volume_based",
      applicableQuantity: 4,
      frequencyScope: "per_quantity",
      flowRateLpm: 0,
      minutesPerUse: 0,
      usesPerDay: 5,
      litresPerUse: 6,
      operatingDaysPerWeek: 7,
      isActive: true,
      effectiveFrom: "2025-01-01",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_wa_dishes",
      householdId: demoHouseholdId,
      roomId: "demo_rm_kitchen",
      name: "Dishwashing & Kitchen Sink",
      category: "washing_dishes",
      calculationMode: "volume_based",
      applicableQuantity: 1,
      frequencyScope: "household_total",
      flowRateLpm: 6,
      minutesPerUse: 8,
      usesPerDay: 2,
      litresPerUse: 40,
      operatingDaysPerWeek: 7,
      isActive: true,
      effectiveFrom: "2025-01-01",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_wa_laundry",
      householdId: demoHouseholdId,
      roomId: "demo_rm_bath",
      name: "Laundry Wash Cycles",
      category: "washing_clothes",
      calculationMode: "volume_based",
      applicableQuantity: 1,
      frequencyScope: "household_total",
      flowRateLpm: 0,
      minutesPerUse: 0,
      usesPerDay: 1,
      litresPerUse: 65,
      operatingDaysPerWeek: 4,
      isActive: true,
      effectiveFrom: "2025-01-01",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_wa_cooking",
      householdId: demoHouseholdId,
      roomId: "demo_rm_kitchen",
      name: "Cooking & Drinking",
      category: "cooking",
      calculationMode: "volume_based",
      applicableQuantity: 1,
      frequencyScope: "household_total",
      flowRateLpm: 0,
      minutesPerUse: 0,
      usesPerDay: 1,
      litresPerUse: 25,
      operatingDaysPerWeek: 7,
      isActive: true,
      effectiveFrom: "2025-01-01",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_wa_garden",
      householdId: demoHouseholdId,
      roomId: "demo_rm_garden",
      name: "Garden Watering",
      category: "gardening",
      calculationMode: "flow_based",
      applicableQuantity: 1,
      frequencyScope: "household_total",
      flowRateLpm: 10,
      minutesPerUse: 8,
      usesPerDay: 1,
      litresPerUse: 80,
      operatingDaysPerWeek: 4,
      isActive: true,
      effectiveFrom: "2025-01-01",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    }
  ];

  const budget: Budget = {
    id: "demo_budget_default",
    householdId: demoHouseholdId,
    monthKey: "default",
    electricityUnitTarget: 175,
    electricityCostBudget: 7500,
    waterUnitTarget: 16,
    waterCostBudget: 2500,
    combinedCostBudget: 10000,
    monthlySavingsTarget: 1500,
    alertThresholds: [50, 75, 90, 100],
    isRecurringDefault: true,
    isDemo: true,
    createdAt: ts,
    updatedAt: ts
  };

  const events: ConsumptionEvent[] = [
    {
      id: "demo_ev_1",
      householdId: demoHouseholdId,
      utilityType: "electricity",
      eventType: "increased_ac_usage",
      title: "Warmer nights — extra bedroom AC usage",
      startDate: bills[bills.length - 2]?.billingStartDate ?? addDaysIso(refToday, -35),
      endDate: bills[bills.length - 2]?.billingEndDate ?? addDaysIso(refToday, -5),
      relatedApplianceId: "demo_app_ac",
      expectedDirection: "increase",
      notes: "AC ran ~1.5 extra hours per night during warm weather.",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_ev_2",
      householdId: demoHouseholdId,
      utilityType: "both",
      eventType: "guests_visited",
      title: "Relatives visited for weekend family gathering",
      startDate: addDaysIso(refToday, -22),
      endDate: addDaysIso(refToday, -19),
      expectedDirection: "increase",
      notes: "2 additional guests stayed for 3 days.",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "demo_ev_3",
      householdId: demoHouseholdId,
      utilityType: "electricity",
      eventType: "tariff_changed",
      title: "PUCSL May 2026 Tariff Revision Effective",
      startDate: "2026-05-11",
      expectedDirection: "increase",
      notes: "Updated >180 kWh domestic slab rules (0–180 at Rs. 32.50, >180 at Rs. 100.00).",
      isDemo: true,
      createdAt: ts,
      updatedAt: ts
    }
  ];

  await db.transaction(
    "rw",
    [
      db.households,
      db.householdMembers,
      db.rooms,
      db.utilityAccounts,
      db.meters,
      db.meterReadings,
      db.bills,
      db.payments,
      db.appliances,
      db.waterActivities,
      db.budgets,
      db.consumptionEvents
    ],
    async () => {
      await db.households.put(household);
      await db.householdMembers.bulkPut(members);
      await db.rooms.bulkPut(rooms);
      await db.utilityAccounts.bulkPut([elecAccount, waterAccount]);
      await db.meters.bulkPut(meters);
      await db.meterReadings.bulkPut(meterReadings);
      await db.bills.bulkPut(bills);
      await db.payments.bulkPut(payments);
      await db.appliances.bulkPut(appliances);
      await db.waterActivities.bulkPut(waterActivities);
      await db.budgets.put(budget);
      await db.consumptionEvents.bulkPut(events);
    }
  );

  const profile = await ensureUserProfile(true);
  await db.userProfiles.update(profile.id, { onboardingCompleted: true, updatedAt: nowIso() });

  return demoHouseholdId;
}
