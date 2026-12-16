import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Pool, neonConfig } from "@neondatabase/serverless";

if (typeof WebSocket !== "undefined" && !neonConfig.webSocketConstructor) {
  neonConfig.webSocketConstructor = WebSocket;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

function loadEnvFiles() {
  const existing = new Set(Object.keys(process.env));
  for (const name of [".env", ".env.local"]) {
    const p = path.join(ROOT_DIR, name);
    if (!fs.existsSync(p)) continue;
    for (const raw of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim();
      if (!existing.has(key)) process.env[key] = val;
    }
  }
}

loadEnvFiles();

const DEMO_EMAIL = "demo@utilitysense.lk";
// Passwords are never hard-coded: set them in .env.local (or the shell) before seeding.
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD?.trim() || "";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD?.trim() || "";
const DEMO_DISPLAY_NAME = "Kasun Perera (Demo)";
const DEMO_USER_ID = "usr_demo_utilitysense";

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function isoDateOffset(daysDelta) {
  const base = new Date();
  const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + daysDelta));
  return d.toISOString().slice(0, 10);
}

function monthCycleDates(monthsAgo) {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() - monthsAgo;
  const start = new Date(Date.UTC(y, m, 1));
  const end = new Date(Date.UTC(y, m + 1, 0));
  const issue = new Date(Date.UTC(y, m + 1, 2));
  const due = new Date(Date.UTC(y, m + 1, 16));
  const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
    issueDate: issue.toISOString().slice(0, 10),
    dueDate: due.toISOString().slice(0, 10),
    billingDays: days
  };
}

function monthKeyOffset(monthsAgo) {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, 1))
    .toISOString()
    .slice(0, 7);
}

function buildDefaultTariffCatalog(ts) {
  const utilityProviders = [
    {
      id: "prov_ceb",
      code: "CEB",
      name: "Ceylon Electricity Board (CEB / EDL)",
      shortName: "CEB",
      utilityType: "electricity",
      countryCode: "LK",
      websiteUrl: "https://www.pucsl.gov.lk/end-user-tariff-decisions/",
      isCustom: false,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "prov_leco",
      code: "LECO",
      name: "Lanka Electricity Company (LECO)",
      shortName: "LECO",
      utilityType: "electricity",
      countryCode: "LK",
      websiteUrl: "https://www.leco.lk/",
      isCustom: false,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "prov_nwsdb",
      code: "NWSDB",
      name: "National Water Supply & Drainage Board (NWSDB)",
      shortName: "NWSDB",
      utilityType: "water",
      countryCode: "LK",
      websiteUrl: "https://www.waterboard.lk/existing-customer/",
      isCustom: false,
      createdAt: ts,
      updatedAt: ts
    }
  ];

  const tariffPlans = [
    {
      id: "plan_ceb_domestic",
      providerId: "prov_ceb",
      providerName: "CEB (PUCSL Domestic D-1)",
      utilityType: "electricity",
      categoryCode: "Domestic",
      name: "CEB Domestic (PUCSL Uniform National Tariff)",
      currency: "LKR",
      isDefault: true,
      isCustom: false,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "plan_leco_domestic",
      providerId: "prov_leco",
      providerName: "LECO (PUCSL Domestic D-1)",
      utilityType: "electricity",
      categoryCode: "Domestic",
      name: "LECO Domestic (PUCSL Uniform National Tariff)",
      currency: "LKR",
      isDefault: false,
      isCustom: false,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "plan_ceb_tou",
      providerId: "prov_ceb",
      providerName: "CEB / LECO Domestic Time-of-Use",
      utilityType: "electricity",
      categoryCode: "Domestic-ToU",
      name: "Domestic Optional Time of Use (D-ToU)",
      currency: "LKR",
      isDefault: false,
      isCustom: false,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "plan_leco_prepaid",
      providerId: "prov_leco",
      providerName: "LECO Pre-paid Domestic",
      utilityType: "electricity",
      categoryCode: "LECO-Prepaid",
      name: "LECO Optional Pre-paid Domestic",
      currency: "LKR",
      isDefault: false,
      isCustom: false,
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "plan_nwsdb_domestic",
      providerId: "prov_nwsdb",
      providerName: "NWSDB",
      utilityType: "water",
      categoryCode: "Domestic",
      name: "NWSDB Domestic Water Tariff (Cat. 10)",
      currency: "LKR",
      isDefault: true,
      isCustom: false,
      createdAt: ts,
      updatedAt: ts
    }
  ];

  const ssclRule = [
    {
      id: "tax_sscl",
      name: "SSCL (2.5%)",
      ratePercent: 2.5,
      appliesTo: "energy_and_fixed",
      enabledByDefault: true
    }
  ];

  const may2026Bands = [
    {
      id: "band_0_60",
      name: "Domestic Low Users (0–60 kWh / 30 days)",
      minTotalUnits: 0,
      maxTotalUnits: 60,
      blocks: [
        { id: "b1", label: "Block 1 (0–30 kWh)", fromUnit: 0, toUnit: 30, ratePerUnit: 5.0, fixedCharge: 80 },
        { id: "b2", label: "Block 2 (31–60 kWh)", fromUnit: 30, toUnit: 60, ratePerUnit: 9.0, fixedCharge: 210 }
      ]
    },
    {
      id: "band_61_180",
      name: "Domestic Standard (61–180 kWh / 30 days)",
      minTotalUnits: 60,
      maxTotalUnits: 180,
      blocks: [
        { id: "b1", label: "Block 1 (0–60 kWh)", fromUnit: 0, toUnit: 60, ratePerUnit: 14.0, fixedCharge: 0 },
        { id: "b2", label: "Block 2 (61–90 kWh)", fromUnit: 60, toUnit: 90, ratePerUnit: 20.0, fixedCharge: 400 },
        { id: "b3", label: "Block 3 (91–120 kWh)", fromUnit: 90, toUnit: 120, ratePerUnit: 28.0, fixedCharge: 1000 },
        { id: "b4", label: "Block 4 (121–180 kWh)", fromUnit: 120, toUnit: 180, ratePerUnit: 44.0, fixedCharge: 1500 }
      ]
    },
    {
      id: "band_above_180",
      name: "Domestic High Consumption (>180 kWh / 30 days)",
      minTotalUnits: 180,
      maxTotalUnits: null,
      blocks: [
        { id: "b1", label: "Block 1 (0–180 kWh flat)", fromUnit: 0, toUnit: 180, ratePerUnit: 32.5, fixedCharge: 0 },
        { id: "b2", label: "Block 2 (>180 kWh)", fromUnit: 180, toUnit: null, ratePerUnit: 100.0, fixedCharge: 2500 }
      ]
    }
  ];

  const tariffVersions = [
    {
      id: "tv_ceb_2026_05",
      tariffPlanId: "plan_ceb_domestic",
      versionLabel: "PUCSL Domestic Tariff (May 11, 2026 - Confirmed unchanged Jul & Nov 2026)",
      effectiveDate: "2026-05-11",
      standardBillingDays: 30,
      prorationMode: "floor_30_day",
      prorateFixedCharge: false,
      scheduleBands: may2026Bands,
      taxRules: ssclRule,
      sourceUrl: "https://www.pucsl.gov.lk/calculator/",
      verificationStatus: "verified",
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "tv_leco_2026_05",
      tariffPlanId: "plan_leco_domestic",
      versionLabel: "LECO Domestic Uniform National Tariff (May 11, 2026 – Current)",
      effectiveDate: "2026-05-11",
      standardBillingDays: 30,
      prorationMode: "floor_30_day",
      prorateFixedCharge: false,
      scheduleBands: may2026Bands,
      taxRules: ssclRule,
      sourceUrl: "https://www.pucsl.gov.lk/wp-content/uploads/2026/05/Full-Final_Decision-on-Electricity-Tariffs-May-2026.pdf",
      verificationStatus: "verified",
      createdAt: ts,
      updatedAt: ts
    },
    {
      id: "tv_nwsdb_2024_08",
      tariffPlanId: "plan_nwsdb_domestic",
      versionLabel: "NWSDB Domestic - Gazette Extraordinary No. 2398/19 (Aug 21, 2024 – Current)",
      effectiveDate: "2024-08-21",
      standardBillingDays: 30,
      prorationMode: "exact_ratio",
      prorateFixedCharge: true,
      scheduleBands: [
        {
          id: "band_water_dom",
          name: "NWSDB Domestic (Table 02 - Non-Samurdhi)",
          minTotalUnits: 0,
          maxTotalUnits: null,
          blocks: [
            { id: "w1", label: "0–5 m³", fromUnit: 0, toUnit: 5, ratePerUnit: 50, fixedCharge: 300 },
            { id: "w2", label: "6–10 m³", fromUnit: 5, toUnit: 10, ratePerUnit: 70, fixedCharge: 300 },
            { id: "w3", label: "11–15 m³", fromUnit: 10, toUnit: 15, ratePerUnit: 90, fixedCharge: 300 },
            { id: "w4", label: "16–20 m³", fromUnit: 15, toUnit: 20, ratePerUnit: 100, fixedCharge: 400 },
            { id: "w5", label: "21–25 m³", fromUnit: 20, toUnit: 25, ratePerUnit: 120, fixedCharge: 500 },
            { id: "w6", label: "26–30 m³", fromUnit: 25, toUnit: 30, ratePerUnit: 150, fixedCharge: 600 },
            { id: "w7", label: "31–40 m³", fromUnit: 30, toUnit: 40, ratePerUnit: 170, fixedCharge: 1500 },
            { id: "w8", label: "41–50 m³", fromUnit: 40, toUnit: 50, ratePerUnit: 195, fixedCharge: 3000 },
            { id: "w9", label: "51–75 m³", fromUnit: 50, toUnit: 75, ratePerUnit: 225, fixedCharge: 3500 },
            { id: "w10", label: "76–100 m³", fromUnit: 75, toUnit: 100, ratePerUnit: 250, fixedCharge: 4000 },
            { id: "w11", label: ">100 m³", fromUnit: 100, toUnit: null, ratePerUnit: 280, fixedCharge: 4500 }
          ]
        }
      ],
      seweragePercentDefault: 0,
      taxRules: [
        {
          id: "tax_vat_18",
          name: "VAT (18%)",
          ratePercent: 18.0,
          appliesTo: "usage_and_service_and_sewerage",
          enabledByDefault: true
        }
      ],
      sourceUrl: "https://www.waterboard.lk/existing-customer/",
      verificationStatus: "verified",
      createdAt: ts,
      updatedAt: ts
    }
  ];

  return { utilityProviders, tariffPlans, tariffVersions };
}

function buildDemoBundle() {
  const now = new Date().toISOString();
  const { utilityProviders, tariffPlans, tariffVersions } = buildDefaultTariffCatalog(now);
  const hh1 = "hh_demo_colombo";
  const hh2 = "hh_demo_kandy";

  const userProfiles = [
    {
      id: "profile_default",
      displayName: DEMO_DISPLAY_NAME,
      email: DEMO_EMAIL,
      preferredCurrency: "LKR",
      preferredLanguage: "en",
      timezone: "Asia/Colombo",
      onboardingCompleted: true,
      createdAt: now,
      updatedAt: now
    }
  ];

  const userSettings = [
    {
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
      lastSyncedAt: now,
      createdAt: now,
      updatedAt: now
    }
  ];

  const households = [
    {
      id: hh1,
      name: "Colombo Residence (Nugegoda)",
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
      notes: "2-storey family home with split inverter AC in master bedroom and garden irrigation.",
      createdAt: now,
      updatedAt: now
    },
    {
      id: hh2,
      name: "Kandy Annex",
      countryCode: "LK",
      currency: "LKR",
      currencySymbol: "Rs.",
      timezone: "Asia/Colombo",
      houseType: "annex",
      roomCount: 3,
      occupantsCount: 2,
      billingCycleStartDay: 1,
      defaultElectricityProviderId: "prov_leco",
      defaultWaterProviderId: "prov_nwsdb",
      notes: "Secondary weekend & guest property monitored under the same account.",
      createdAt: now,
      updatedAt: now
    }
  ];

  const householdMembers = [
    { id: "mem_demo_1", householdId: hh1, name: "Kasun Perera", role: "admin", dailyHomeHours: 14, active: true, createdAt: now, updatedAt: now },
    { id: "mem_demo_2", householdId: hh1, name: "Dilani Perera", role: "adult", dailyHomeHours: 18, active: true, createdAt: now, updatedAt: now },
    { id: "mem_demo_3", householdId: hh1, name: "Kavindu Perera", role: "child", dailyHomeHours: 15, active: true, createdAt: now, updatedAt: now },
    { id: "mem_demo_4", householdId: hh1, name: "Somawathie Perera", role: "elder", dailyHomeHours: 23, active: true, createdAt: now, updatedAt: now },
    { id: "mem_demo_5", householdId: hh2, name: "Nimal Perera", role: "adult", dailyHomeHours: 16, active: true, createdAt: now, updatedAt: now },
    { id: "mem_demo_6", householdId: hh2, name: "Sanduni Perera", role: "adult", dailyHomeHours: 16, active: true, createdAt: now, updatedAt: now }
  ];

  const rooms = [
    { id: "rm_demo_living", householdId: hh1, name: "Living Room", category: "living_room", floor: "Ground", areaSqFt: 320, createdAt: now, updatedAt: now },
    { id: "rm_demo_master", householdId: hh1, name: "Master Bedroom", category: "bedroom", floor: "First", areaSqFt: 240, createdAt: now, updatedAt: now },
    { id: "rm_demo_study", householdId: hh1, name: "Kids Bedroom & Study", category: "office", floor: "First", areaSqFt: 180, createdAt: now, updatedAt: now },
    { id: "rm_demo_kitchen", householdId: hh1, name: "Kitchen & Pantry", category: "kitchen", floor: "Ground", areaSqFt: 160, createdAt: now, updatedAt: now },
    { id: "rm_demo_bath", householdId: hh1, name: "Main Bathroom", category: "bathroom", floor: "First", areaSqFt: 85, createdAt: now, updatedAt: now },
    { id: "rm_demo_garden", householdId: hh1, name: "Garden & Laundry", category: "garden", floor: "Ground", areaSqFt: 420, createdAt: now, updatedAt: now },
    { id: "rm_demo_k_living", householdId: hh2, name: "Annex Living & Study", category: "living_room", floor: "Ground", areaSqFt: 210, createdAt: now, updatedAt: now },
    { id: "rm_demo_k_bed", householdId: hh2, name: "Annex Bedroom", category: "bedroom", floor: "Ground", areaSqFt: 160, createdAt: now, updatedAt: now },
    { id: "rm_demo_k_bath", householdId: hh2, name: "Annex Bathroom", category: "bathroom", floor: "Ground", areaSqFt: 70, createdAt: now, updatedAt: now }
  ];

  const utilityAccounts = [
    {
      id: "acc_demo_c_elec",
      householdId: hh1,
      utilityType: "electricity",
      providerId: "prov_ceb",
      providerName: "Ceylon Electricity Board (CEB / EDL)",
      accountNumber: "1048293011",
      accountLabel: "Main 30A Domestic Supply",
      tariffCategory: "Domestic",
      tariffPlanId: "plan_ceb_domestic",
      billingCycleStartDay: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "acc_demo_c_water",
      householdId: hh1,
      utilityType: "water",
      providerId: "prov_nwsdb",
      providerName: "National Water Supply & Drainage Board (NWSDB)",
      accountNumber: "NWSDB-04-88219",
      accountLabel: "Municipal Pipe Supply",
      tariffCategory: "Domestic",
      tariffPlanId: "plan_nwsdb_domestic",
      billingCycleStartDay: 1,
      hasSewerageConnection: false,
      isActive: true,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "acc_demo_k_elec",
      householdId: hh2,
      utilityType: "electricity",
      providerId: "prov_leco",
      providerName: "Lanka Electricity Company (LECO)",
      accountNumber: "2284910455",
      accountLabel: "Annex Domestic Meter",
      tariffCategory: "Domestic",
      tariffPlanId: "plan_leco_domestic",
      billingCycleStartDay: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "acc_demo_k_water",
      householdId: hh2,
      utilityType: "water",
      providerId: "prov_nwsdb",
      providerName: "National Water Supply & Drainage Board (NWSDB)",
      accountNumber: "NWSDB-12-30491",
      accountLabel: "Annex Water Line",
      tariffCategory: "Domestic",
      tariffPlanId: "plan_nwsdb_domestic",
      billingCycleStartDay: 1,
      hasSewerageConnection: false,
      isActive: true,
      createdAt: now,
      updatedAt: now
    }
  ];

  const meters = [
    {
      id: "mtr_demo_c_elec",
      householdId: hh1,
      utilityAccountId: "acc_demo_c_elec",
      utilityType: "electricity",
      meterNumber: "CEB-E-774920",
      label: "Main CEB Digital Meter",
      unit: "kWh",
      initialReading: 13793,
      currentReading: 14842,
      installedAt: monthCycleDates(6).startDate,
      isActive: true,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "mtr_demo_c_water",
      householdId: hh1,
      utilityAccountId: "acc_demo_c_water",
      utilityType: "water",
      meterNumber: "NWSDB-W-19302",
      label: "Front Gate Water Meter",
      unit: "m3",
      initialReading: 539.5,
      currentReading: 642.5,
      installedAt: monthCycleDates(6).startDate,
      isActive: true,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "mtr_demo_k_elec",
      householdId: hh2,
      utilityAccountId: "acc_demo_k_elec",
      utilityType: "electricity",
      meterNumber: "LECO-K-41209",
      label: "Annex Electricity Meter",
      unit: "kWh",
      initialReading: 4120,
      currentReading: 4265,
      installedAt: monthCycleDates(2).startDate,
      isActive: true,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "mtr_demo_k_water",
      householdId: hh2,
      utilityAccountId: "acc_demo_k_water",
      utilityType: "water",
      meterNumber: "NWSDB-KW-0842",
      label: "Annex Water Meter",
      unit: "m3",
      initialReading: 118,
      currentReading: 136,
      installedAt: monthCycleDates(2).startDate,
      isActive: true,
      createdAt: now,
      updatedAt: now
    }
  ];

  // Build 6 monthly electricity cycles & 6 monthly water cycles for Colombo
  const colomboElecSpecs = [
    { monthsAgo: 6, prev: 13793, curr: 13933, units: 140, energy: 3160, fixed: 1500, tax: 116.5, status: "paid", paid: 4776.5 },
    { monthsAgo: 5, prev: 13933, curr: 14088, units: 155, energy: 3820, fixed: 1500, tax: 133.0, status: "paid", paid: 5453.0 },
    { monthsAgo: 4, prev: 14088, curr: 14256, units: 168, energy: 4392, fixed: 1500, tax: 147.3, status: "paid", paid: 6039.3 },
    { monthsAgo: 3, prev: 14256, curr: 14432, units: 176, energy: 4744, fixed: 1500, tax: 156.1, status: "paid", paid: 6400.1 },
    { monthsAgo: 2, prev: 14432, curr: 14627, units: 195, energy: 7350, fixed: 2500, tax: 246.25, status: "paid", paid: 10096.25 },
    { monthsAgo: 1, prev: 14627, curr: 14842, units: 215, energy: 9350, fixed: 2500, tax: 296.25, status: "partial", paid: 5000.0 }
  ];

  const colomboWaterSpecs = [
    { monthsAgo: 6, prev: 539.5, curr: 553.5, units: 14, usage: 960, service: 300, tax: 226.8, status: "paid", paid: 1486.8 },
    { monthsAgo: 5, prev: 553.5, curr: 569.5, units: 16, usage: 1150, service: 400, tax: 279.0, status: "paid", paid: 1829.0 },
    { monthsAgo: 4, prev: 569.5, curr: 587.5, units: 18, usage: 1350, service: 400, tax: 315.0, status: "paid", paid: 2065.0 },
    { monthsAgo: 3, prev: 587.5, curr: 606.5, units: 19, usage: 1450, service: 400, tax: 333.0, status: "paid", paid: 2183.0 },
    { monthsAgo: 2, prev: 606.5, curr: 627.5, units: 21, usage: 1670, service: 500, tax: 390.6, status: "paid", paid: 2560.6 },
    { monthsAgo: 1, prev: 627.5, curr: 642.5, units: 15, usage: 1050, service: 300, tax: 243.0, status: "unpaid", paid: 0 }
  ];

  const bills = [];
  const payments = [];
  const meterReadings = [];

  for (const spec of colomboElecSpecs) {
    const c = monthCycleDates(spec.monthsAgo);
    const total = Number((spec.energy + spec.fixed + spec.tax).toFixed(2));
    const billId = `bill_demo_ce_${spec.monthsAgo}`;
    const dueDate = spec.monthsAgo === 1 ? isoDateOffset(6) : c.dueDate;
    const payDate = spec.monthsAgo === 1 ? isoDateOffset(-2) : c.issueDate;

    bills.push({
      id: billId,
      householdId: hh1,
      utilityAccountId: "acc_demo_c_elec",
      meterId: "mtr_demo_c_elec",
      utilityType: "electricity",
      providerId: "prov_ceb",
      providerName: "CEB",
      tariffCategory: "Domestic",
      tariffVersionId: "tv_ceb_2026_05",
      origin: "official_bill",
      billingStartDate: c.startDate,
      billingEndDate: c.endDate,
      billingDays: c.billingDays,
      previousReading: spec.prev,
      currentReading: spec.curr,
      consumedUnits: spec.units,
      energyOrUsageCharge: spec.energy,
      fixedOrServiceCharge: spec.fixed,
      sewerageCharge: 0,
      taxesAndLevies: spec.tax,
      previousOutstandingBalance: 0,
      additionalCharges: 0,
      adjustmentsAndDiscounts: 0,
      currentPeriodTotal: total,
      totalPayable: total,
      issueDate: c.issueDate,
      dueDate,
      paymentStatus: spec.status,
      paidAmount: spec.paid,
      lastPaymentDate: spec.paid > 0 ? payDate : undefined,
      paymentReference: spec.paid > 0 ? `CEB-TXN-${202600 + spec.monthsAgo}` : undefined,
      attachmentIds: [],
      isOfficialManualEntry: true,
      notes: spec.units > 180 ? "Crossed 180 kWh cliff due to warm weather cooling load." : undefined,
      createdAt: now,
      updatedAt: now
    });

    meterReadings.push({
      id: `mr_demo_ce_${spec.monthsAgo}`,
      householdId: hh1,
      meterId: "mtr_demo_c_elec",
      utilityType: "electricity",
      readingDateTime: `${c.endDate}T09:00:00.000Z`,
      value: spec.curr,
      unit: "kWh",
      source: "official_bill",
      notes: `Cycle closing reading (${spec.units} kWh used)`,
      createdAt: now,
      updatedAt: now
    });

    if (spec.paid > 0) {
      payments.push({
        id: `pay_demo_ce_${spec.monthsAgo}`,
        householdId: hh1,
        billId,
        utilityType: "electricity",
        amount: spec.paid,
        paymentDate: payDate,
        method: spec.monthsAgo % 2 === 0 ? "online_banking" : "card",
        referenceNumber: `CEB-TXN-${202600 + spec.monthsAgo}`,
        notes: spec.status === "partial" ? "Partial online installment" : "Full monthly settlement",
        createdAt: now,
        updatedAt: now
      });
    }
  }

  for (const spec of colomboWaterSpecs) {
    const c = monthCycleDates(spec.monthsAgo);
    const total = Number((spec.usage + spec.service + spec.tax).toFixed(2));
    const billId = `bill_demo_cw_${spec.monthsAgo}`;
    const dueDate = spec.monthsAgo === 1 ? isoDateOffset(4) : c.dueDate;

    bills.push({
      id: billId,
      householdId: hh1,
      utilityAccountId: "acc_demo_c_water",
      meterId: "mtr_demo_c_water",
      utilityType: "water",
      providerId: "prov_nwsdb",
      providerName: "NWSDB",
      tariffCategory: "Domestic",
      tariffVersionId: "tv_nwsdb_2024_08",
      origin: "official_bill",
      billingStartDate: c.startDate,
      billingEndDate: c.endDate,
      billingDays: c.billingDays,
      previousReading: spec.prev,
      currentReading: spec.curr,
      consumedUnits: spec.units,
      consumedLitres: spec.units * 1000,
      energyOrUsageCharge: spec.usage,
      fixedOrServiceCharge: spec.service,
      sewerageCharge: 0,
      taxesAndLevies: spec.tax,
      previousOutstandingBalance: 0,
      additionalCharges: 0,
      adjustmentsAndDiscounts: 0,
      currentPeriodTotal: total,
      totalPayable: total,
      issueDate: c.issueDate,
      dueDate,
      paymentStatus: spec.status,
      paidAmount: spec.paid,
      lastPaymentDate: spec.paid > 0 ? c.issueDate : undefined,
      paymentReference: spec.paid > 0 ? `NWSDB-PAY-${302600 + spec.monthsAgo}` : undefined,
      attachmentIds: [],
      isOfficialManualEntry: true,
      notes: spec.monthsAgo === 2 ? "Elevated usage prior to toilet flush valve repair." : undefined,
      createdAt: now,
      updatedAt: now
    });

    meterReadings.push({
      id: `mr_demo_cw_${spec.monthsAgo}`,
      householdId: hh1,
      meterId: "mtr_demo_c_water",
      utilityType: "water",
      readingDateTime: `${c.endDate}T08:30:00.000Z`,
      value: spec.curr,
      unit: "m3",
      source: "official_bill",
      notes: `Cycle closing reading (${spec.units} m³)`,
      createdAt: now,
      updatedAt: now
    });

    if (spec.paid > 0) {
      payments.push({
        id: `pay_demo_cw_${spec.monthsAgo}`,
        householdId: hh1,
        billId,
        utilityType: "water",
        amount: spec.paid,
        paymentDate: c.issueDate,
        method: "mobile_wallet",
        referenceNumber: `NWSDB-PAY-${302600 + spec.monthsAgo}`,
        notes: "Settled via mobile banking",
        createdAt: now,
        updatedAt: now
      });
    }
  }

  // Add current-month mid-cycle meter readings for Colombo forecast confidence
  const currentCycle = monthCycleDates(0);
  const currentDay = Math.max(2, new Date().getUTCDate());
  const midDay1 = Math.max(1, Math.min(currentDay, 2));
  const midDate1 = `${currentCycle.startDate.slice(0, 8)}${String(midDay1).padStart(2, "0")}`;
  meterReadings.push(
    {
      id: "mr_demo_ce_live_1",
      householdId: hh1,
      meterId: "mtr_demo_c_elec",
      utilityType: "electricity",
      readingDateTime: `${currentCycle.startDate}T08:00:00.000Z`,
      value: 14842,
      unit: "kWh",
      source: "manual",
      notes: "Start of current billing cycle",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "mr_demo_ce_live_2",
      householdId: hh1,
      meterId: "mtr_demo_c_elec",
      utilityType: "electricity",
      readingDateTime: `${isoDateOffset(0)}T08:30:00.000Z`,
      value: Number((14842 + currentDay * 5.8).toFixed(1)),
      unit: "kWh",
      source: "manual",
      notes: "Latest manual meter check",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "mr_demo_cw_live_1",
      householdId: hh1,
      meterId: "mtr_demo_c_water",
      utilityType: "water",
      readingDateTime: `${midDate1}T08:15:00.000Z`,
      value: 642.5,
      unit: "m3",
      source: "manual",
      notes: "Start of current cycle",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "mr_demo_cw_live_2",
      householdId: hh1,
      meterId: "mtr_demo_c_water",
      utilityType: "water",
      readingDateTime: `${isoDateOffset(0)}T08:15:00.000Z`,
      value: Number((642.5 + currentDay * 0.48).toFixed(2)),
      unit: "m3",
      source: "manual",
      notes: "Routine mid-cycle meter read",
      createdAt: now,
      updatedAt: now
    }
  );

  // Add Kandy Annex recent bills (1 Elec, 1 Water)
  const kandyCycle = monthCycleDates(1);
  bills.push(
    {
      id: "bill_demo_ke_1",
      householdId: hh2,
      utilityAccountId: "acc_demo_k_elec",
      meterId: "mtr_demo_k_elec",
      utilityType: "electricity",
      providerId: "prov_leco",
      providerName: "LECO",
      tariffCategory: "Domestic",
      tariffVersionId: "tv_leco_2026_05",
      origin: "official_bill",
      billingStartDate: kandyCycle.startDate,
      billingEndDate: kandyCycle.endDate,
      billingDays: kandyCycle.billingDays,
      previousReading: 4193,
      currentReading: 4265,
      consumedUnits: 72,
      energyOrUsageCharge: 1080,
      fixedOrServiceCharge: 400,
      sewerageCharge: 0,
      taxesAndLevies: 37.0,
      previousOutstandingBalance: 0,
      additionalCharges: 0,
      adjustmentsAndDiscounts: 0,
      currentPeriodTotal: 1517.0,
      totalPayable: 1517.0,
      issueDate: kandyCycle.issueDate,
      dueDate: isoDateOffset(8),
      paymentStatus: "paid",
      paidAmount: 1517.0,
      lastPaymentDate: kandyCycle.issueDate,
      paymentReference: "LECO-KND-8841",
      attachmentIds: [],
      isOfficialManualEntry: true,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "bill_demo_kw_1",
      householdId: hh2,
      utilityAccountId: "acc_demo_k_water",
      meterId: "mtr_demo_k_water",
      utilityType: "water",
      providerId: "prov_nwsdb",
      providerName: "NWSDB",
      tariffCategory: "Domestic",
      tariffVersionId: "tv_nwsdb_2024_08",
      origin: "official_bill",
      billingStartDate: kandyCycle.startDate,
      billingEndDate: kandyCycle.endDate,
      billingDays: kandyCycle.billingDays,
      previousReading: 127,
      currentReading: 136,
      consumedUnits: 9,
      consumedLitres: 9000,
      energyOrUsageCharge: 530,
      fixedOrServiceCharge: 300,
      sewerageCharge: 0,
      taxesAndLevies: 149.4,
      previousOutstandingBalance: 0,
      additionalCharges: 0,
      adjustmentsAndDiscounts: 0,
      currentPeriodTotal: 979.4,
      totalPayable: 979.4,
      issueDate: kandyCycle.issueDate,
      dueDate: isoDateOffset(9),
      paymentStatus: "unpaid",
      paidAmount: 0,
      attachmentIds: [],
      isOfficialManualEntry: true,
      createdAt: now,
      updatedAt: now
    }
  );

  payments.push({
    id: "pay_demo_ke_1",
    householdId: hh2,
    billId: "bill_demo_ke_1",
    utilityType: "electricity",
    amount: 1517.0,
    paymentDate: kandyCycle.issueDate,
    method: "online_banking",
    referenceNumber: "LECO-KND-8841",
    notes: "Annex monthly payment",
    createdAt: now,
    updatedAt: now
  });

  meterReadings.push(
    {
      id: "mr_demo_ke_1",
      householdId: hh2,
      meterId: "mtr_demo_k_elec",
      utilityType: "electricity",
      readingDateTime: `${kandyCycle.endDate}T09:00:00.000Z`,
      value: 4265,
      unit: "kWh",
      source: "official_bill",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "mr_demo_kw_1",
      householdId: hh2,
      meterId: "mtr_demo_k_water",
      utilityType: "water",
      readingDateTime: `${kandyCycle.endDate}T09:00:00.000Z`,
      value: 136,
      unit: "m3",
      source: "official_bill",
      createdAt: now,
      updatedAt: now
    }
  );

  const appliances = [
    {
      id: "app_demo_ac",
      householdId: hh1,
      roomId: "rm_demo_master",
      name: "Inverter AC (12,000 BTU)",
      category: "air_conditioner",
      brand: "LG Dual Inverter",
      quantity: 1,
      calculationMode: "rated_duty_cycle",
      ratedWatts: 1100,
      standbyWatts: 3,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 6.5, dutyCycle: 0.65, standbyMode: "off_hours_only" },
      condition: "excellent",
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "app_demo_fridge",
      householdId: hh1,
      roomId: "rm_demo_kitchen",
      name: "No-Frost Inverter Fridge (320L)",
      category: "refrigerator",
      brand: "Samsung",
      quantity: 1,
      calculationMode: "rated_duty_cycle",
      ratedWatts: 160,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 24, dutyCycle: 0.38, standbyMode: "none" },
      condition: "good",
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "app_demo_leds",
      householdId: hh1,
      roomId: "rm_demo_living",
      name: "LED Ceiling & Accent Bulbs (×12)",
      category: "led_bulb",
      quantity: 12,
      calculationMode: "rated_hours",
      ratedWatts: 9,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 5.5, dutyCycle: 1, standbyMode: "none" },
      condition: "excellent",
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "app_demo_fans",
      householdId: hh1,
      roomId: "rm_demo_living",
      name: "Ceiling Fans (×3)",
      category: "ceiling_fan",
      brand: "KDK",
      quantity: 3,
      calculationMode: "rated_hours",
      ratedWatts: 70,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 8, dutyCycle: 1, standbyMode: "none" },
      condition: "good",
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "app_demo_tv",
      householdId: hh1,
      roomId: "rm_demo_living",
      name: '55" 4K Smart TV & Set-Top Box',
      category: "television",
      quantity: 1,
      calculationMode: "rated_hours",
      ratedWatts: 115,
      standbyWatts: 4,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 4, dutyCycle: 1, standbyMode: "off_hours_only" },
      condition: "excellent",
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "app_demo_pc",
      householdId: hh1,
      roomId: "rm_demo_study",
      name: 'Workstation Laptop & 27" Monitor',
      category: "laptop",
      quantity: 1,
      calculationMode: "rated_hours",
      ratedWatts: 85,
      standbyWatts: 2,
      schedule: { operatingDaysPerWeek: 6, dailyOperatingHours: 8, dutyCycle: 1, standbyMode: "off_hours_only" },
      condition: "excellent",
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "app_demo_router",
      householdId: hh1,
      roomId: "rm_demo_living",
      name: "SLT Fiber ONT & Wi-Fi Router",
      category: "router",
      quantity: 1,
      calculationMode: "rated_hours",
      ratedWatts: 12,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 24, dutyCycle: 1, standbyMode: "none" },
      condition: "good",
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "app_demo_rice",
      householdId: hh1,
      roomId: "rm_demo_kitchen",
      name: "Rice Cooker (1.8L)",
      category: "rice_cooker",
      quantity: 1,
      calculationMode: "rated_hours",
      ratedWatts: 700,
      standbyWatts: 5,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 0.8, dutyCycle: 1, standbyMode: "off_hours_only" },
      condition: "good",
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "app_demo_kettle",
      householdId: hh1,
      roomId: "rm_demo_kitchen",
      name: "Electric Kettle (1.5L)",
      category: "electric_kettle",
      quantity: 1,
      calculationMode: "rated_hours",
      ratedWatts: 1800,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 0.3, dutyCycle: 1, standbyMode: "none" },
      condition: "good",
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "app_demo_washer",
      householdId: hh1,
      roomId: "rm_demo_garden",
      name: "Front-Load Washing Machine",
      category: "washing_machine",
      quantity: 1,
      calculationMode: "per_cycle",
      ratedWatts: 1900,
      standbyWatts: 3,
      kwhPerCycle: 0.95,
      schedule: { operatingDaysPerWeek: 5, dailyOperatingHours: 1, cyclesPerWeek: 5, dutyCycle: 1, standbyMode: "all_non_operating" },
      condition: "good",
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "app_demo_pump",
      householdId: hh1,
      roomId: "rm_demo_garden",
      name: "Overhead Tank Water Pump (0.5 HP)",
      category: "water_pump",
      quantity: 1,
      calculationMode: "rated_hours",
      ratedWatts: 420,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 0.7, dutyCycle: 1, standbyMode: "none" },
      condition: "fair",
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    // Kandy Annex appliances
    {
      id: "app_demo_k_fridge",
      householdId: hh2,
      roomId: "rm_demo_k_living",
      name: "Annex Compact Fridge",
      category: "refrigerator",
      quantity: 1,
      calculationMode: "rated_duty_cycle",
      ratedWatts: 120,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 24, dutyCycle: 0.35, standbyMode: "none" },
      condition: "good",
      isActive: true,
      effectiveFrom: monthCycleDates(2).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "app_demo_k_leds",
      householdId: hh2,
      roomId: "rm_demo_k_bed",
      name: "Annex LED Lighting (×6)",
      category: "led_bulb",
      quantity: 6,
      calculationMode: "rated_hours",
      ratedWatts: 9,
      standbyWatts: 0,
      schedule: { operatingDaysPerWeek: 7, dailyOperatingHours: 5, dutyCycle: 1, standbyMode: "none" },
      condition: "excellent",
      isActive: true,
      effectiveFrom: monthCycleDates(2).startDate,
      createdAt: now,
      updatedAt: now
    }
  ];

  const waterActivities = [
    {
      id: "wa_demo_shower",
      householdId: hh1,
      roomId: "rm_demo_bath",
      name: "Daily Showers",
      category: "showering",
      calculationMode: "flow_based",
      applicableQuantity: 4,
      frequencyScope: "per_quantity",
      flowRateLpm: 8.5,
      minutesPerUse: 7.5,
      usesPerDay: 1.2,
      litresPerUse: 0,
      operatingDaysPerWeek: 7,
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "wa_demo_toilet",
      householdId: hh1,
      roomId: "rm_demo_bath",
      name: "Dual-Flush Toilets",
      category: "toilet_flushing",
      calculationMode: "volume_based",
      applicableQuantity: 4,
      frequencyScope: "per_quantity",
      flowRateLpm: 0,
      minutesPerUse: 0,
      usesPerDay: 5,
      litresPerUse: 5.5,
      operatingDaysPerWeek: 7,
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "wa_demo_dishes",
      householdId: hh1,
      roomId: "rm_demo_kitchen",
      name: "Kitchen Dishwashing",
      category: "washing_dishes",
      calculationMode: "flow_based",
      applicableQuantity: 1,
      frequencyScope: "household_total",
      flowRateLpm: 5.5,
      minutesPerUse: 12,
      usesPerDay: 2,
      litresPerUse: 0,
      operatingDaysPerWeek: 7,
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "wa_demo_laundry",
      householdId: hh1,
      roomId: "rm_demo_garden",
      name: "Laundry Cycles",
      category: "washing_clothes",
      calculationMode: "volume_based",
      applicableQuantity: 1,
      frequencyScope: "household_total",
      flowRateLpm: 0,
      minutesPerUse: 0,
      usesPerDay: 1,
      litresPerUse: 55,
      operatingDaysPerWeek: 5,
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "wa_demo_garden",
      householdId: hh1,
      roomId: "rm_demo_garden",
      name: "Garden & Plants Watering",
      category: "gardening",
      calculationMode: "flow_based",
      applicableQuantity: 1,
      frequencyScope: "household_total",
      flowRateLpm: 10,
      minutesPerUse: 8,
      usesPerDay: 1,
      litresPerUse: 0,
      operatingDaysPerWeek: 4,
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "wa_demo_cooking",
      householdId: hh1,
      roomId: "rm_demo_kitchen",
      name: "Cooking & Drinking Prep",
      category: "cooking",
      calculationMode: "volume_based",
      applicableQuantity: 1,
      frequencyScope: "household_total",
      flowRateLpm: 0,
      minutesPerUse: 0,
      usesPerDay: 2,
      litresPerUse: 12,
      operatingDaysPerWeek: 7,
      isActive: true,
      effectiveFrom: monthCycleDates(6).startDate,
      createdAt: now,
      updatedAt: now
    },
    // Kandy Annex water activities
    {
      id: "wa_demo_k_shower",
      householdId: hh2,
      roomId: "rm_demo_k_bath",
      name: "Annex Showers",
      category: "showering",
      calculationMode: "flow_based",
      applicableQuantity: 2,
      frequencyScope: "per_quantity",
      flowRateLpm: 8,
      minutesPerUse: 8,
      usesPerDay: 1,
      litresPerUse: 0,
      operatingDaysPerWeek: 7,
      isActive: true,
      effectiveFrom: monthCycleDates(2).startDate,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "wa_demo_k_toilet",
      householdId: hh2,
      roomId: "rm_demo_k_bath",
      name: "Annex Flushing & Taps",
      category: "toilet_flushing",
      calculationMode: "volume_based",
      applicableQuantity: 2,
      frequencyScope: "per_quantity",
      flowRateLpm: 0,
      minutesPerUse: 0,
      usesPerDay: 5,
      litresPerUse: 6,
      operatingDaysPerWeek: 7,
      isActive: true,
      effectiveFrom: monthCycleDates(2).startDate,
      createdAt: now,
      updatedAt: now
    }
  ];

  const budgets = [
    {
      id: "bgt_demo_colombo",
      householdId: hh1,
      monthKey: "default",
      electricityUnitTarget: 165,
      electricityCostBudget: 11500,
      waterUnitTarget: 18,
      waterCostBudget: 2500,
      combinedCostBudget: 14000,
      monthlySavingsTarget: 1500,
      alertThresholds: [50, 75, 90, 100],
      isRecurringDefault: true,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "bgt_demo_kandy",
      householdId: hh2,
      monthKey: "default",
      electricityUnitTarget: 90,
      electricityCostBudget: 2500,
      waterUnitTarget: 12,
      waterCostBudget: 1400,
      combinedCostBudget: 3900,
      monthlySavingsTarget: 500,
      alertThresholds: [75, 90, 100],
      isRecurringDefault: true,
      createdAt: now,
      updatedAt: now
    }
  ];

  const consumptionEvents = [
    {
      id: "ev_demo_guests",
      householdId: hh1,
      utilityType: "electricity",
      eventType: "guests_visited",
      title: "Extended family guests & higher AC hours",
      startDate: monthCycleDates(1).startDate,
      endDate: monthCycleDates(1).endDate,
      relatedApplianceId: "app_demo_ac",
      expectedDirection: "increase",
      notes: "AC ran longer nights; pushed consumption past the 180 kWh PUCSL cliff.",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "ev_demo_leak_fix",
      householdId: hh1,
      utilityType: "water",
      eventType: "leak_repaired",
      title: "Replaced weeping toilet cistern washer",
      startDate: monthCycleDates(2).endDate,
      expectedDirection: "decrease",
      notes: "Confirmed via zero-use overnight water meter test (dropped from 4.2 L/hr to 0.0 L/hr).",
      createdAt: now,
      updatedAt: now
    }
  ];

  const leakTests = [
    {
      id: "lt_demo_old",
      householdId: hh1,
      meterId: "mtr_demo_c_water",
      startDateTime: `${monthCycleDates(2).endDate}T22:00:00.000Z`,
      endDateTime: `${monthCycleDates(1).startDate}T04:00:00.000Z`,
      startReadingM3: 627.1,
      endReadingM3: 627.125,
      durationHours: 6,
      litresPerHour: 4.167,
      estimatedMonthlyLossM3: 3.0,
      estimatedMonthlyCostLkr: 520,
      confirmedNoIntentionalUse: true,
      status: "suspected_leak",
      notes: "Slow hairline seepage detected at master bathroom cistern.",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "lt_demo_clean",
      householdId: hh1,
      meterId: "mtr_demo_c_water",
      startDateTime: `${isoDateOffset(-3)}T22:30:00.000Z`,
      endDateTime: `${isoDateOffset(-2)}T04:30:00.000Z`,
      startReadingM3: 643.8,
      endReadingM3: 643.8,
      durationHours: 6,
      litresPerHour: 0,
      estimatedMonthlyLossM3: 0,
      estimatedMonthlyCostLkr: 0,
      confirmedNoIntentionalUse: true,
      status: "no_movement",
      notes: "Post-repair check: zero dial movement.",
      createdAt: now,
      updatedAt: now
    }
  ];

  const simulationScenarios = [
    {
      id: "sim_demo_1",
      householdId: hh1,
      name: "AC 1.5h Reduction + Cut TV/Washer Standby",
      utilityType: "electricity",
      description: "Target under 180 kWh/cycle to avoid PUCSL high-band cliff.",
      modifications: [
        {
          targetType: "appliance",
          targetId: "app_demo_ac",
          label: "Inverter AC (12,000 BTU)",
          dailyHoursOverride: 5.0
        }
      ],
      estimatedMonthlyUnitsSavedElectricity: 29,
      estimatedMonthlyCostSavingsElectricity: 3850,
      estimatedMonthlyUnitsSavedWater: 0,
      estimatedMonthlyCostSavingsWater: 0,
      totalInvestmentLkr: 0,
      createdAt: now,
      updatedAt: now
    }
  ];

  const notifications = [
    {
      id: "not_demo_1",
      householdId: hh1,
      title: "Upcoming NWSDB Water Bill Due",
      message: "Colombo Residence water bill (Rs. 1,593.00) is due in 4 days.",
      category: "due_date",
      severity: "warning",
      read: false,
      actionRoute: "/payments",
      triggeredAt: now,
      createdAt: now,
      updatedAt: now
    },
    {
      id: "not_demo_2",
      householdId: hh1,
      title: "Staying Under 180 kWh Cliff This Cycle",
      message: "Current meter pace projects ~174 kWh this month - keep AC below 5.5 hrs/day to save ~Rs. 3,800+.",
      category: "insight",
      severity: "info",
      read: false,
      actionRoute: "/simulator",
      triggeredAt: now,
      createdAt: now,
      updatedAt: now
    }
  ];

  return {
    schemaVersion: 1,
    exportedAt: now,
    appVersion: "1.0.0",
    data: {
      userProfiles,
      userSettings,
      households,
      householdMembers,
      utilityProviders,
      utilityAccounts,
      rooms,
      meters,
      meterReadings,
      meterReplacements: [],
      bills,
      billAttachments: [],
      payments,
      appliances,
      applianceHistory: [],
      waterActivities,
      waterActivityHistory: [],
      tariffPlans,
      tariffVersions,
      budgets,
      consumptionEvents,
      consumptionSnapshots: [],
      simulationScenarios,
      leakTests,
      notifications
    }
  };
}

async function insertBatch(client, tableName, columns, rows) {
  if (rows.length === 0) return;
  const values = [];
  const tuples = rows.map((row) => {
    const placeholders = row.map((val) => {
      values.push(val);
      return `$${values.length}`;
    });
    return `(${placeholders.join(", ")})`;
  });
  await client.query(`INSERT INTO ${tableName} (${columns.join(", ")}) VALUES ${tuples.join(", ")}`, values);
}

async function main() {
  if (DEMO_PASSWORD.length < 10 || ADMIN_PASSWORD.length < 14) {
    console.error(
      "Set SEED_DEMO_PASSWORD (10+ characters) and SEED_ADMIN_PASSWORD (14+ characters) before seeding.\n" +
        "Use strong, unique values; the superadmin account controls every user and plan."
    );
    process.exit(1);
  }
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    console.error("DATABASE_URL is missing in .env.local.");
    process.exit(1);
  }

  const schemaSql = fs.readFileSync(path.join(ROOT_DIR, "src", "lib", "schema.sql"), "utf8");
  const pool = new Pool({ connectionString: url });
  const now = new Date().toISOString();
  const bundle = buildDemoBundle();
  const d = bundle.data;
  const bundleKey = `user:${DEMO_USER_ID}`;

  const client = await pool.connect();
  try {
    await client.query(schemaSql);
    await client.query("BEGIN");

    const salt = crypto.randomBytes(16).toString("hex");
    const pwHash = hashPassword(DEMO_PASSWORD, salt);

    // Ensure fixed demo user exists with updated password, role & display name
    await client.query("DELETE FROM users WHERE email = $1 AND id <> $2", [DEMO_EMAIL, DEMO_USER_ID]);
    await client.query(
      `INSERT INTO users (id, email, display_name, password_hash, password_salt, role, plan_tier, approval_status, email_verified, email_verified_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'user', 'free', 'approved', TRUE, $6, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         email = EXCLUDED.email,
         display_name = EXCLUDED.display_name,
         password_hash = EXCLUDED.password_hash,
         password_salt = EXCLUDED.password_salt,
         role = 'user',
         plan_tier = 'free',
         approval_status = 'approved',
         email_verified = TRUE,
         email_verified_at = COALESCE(users.email_verified_at, EXCLUDED.email_verified_at),
         updated_at = EXCLUDED.updated_at`,
      [DEMO_USER_ID, DEMO_EMAIL, DEMO_DISPLAY_NAME, pwHash, salt, now, now]
    );

    // Seed Superadmin + Sample Paid Customer + Sample Pending Upgrade Customer
    const adminSalt = crypto.randomBytes(16).toString("hex");
    const adminHash = hashPassword(ADMIN_PASSWORD, adminSalt);
    await client.query("DELETE FROM users WHERE email = 'superadmin@utilitysense.lk' AND id <> 'usr_superadmin_1'");
    await client.query(
      `INSERT INTO users (id, email, display_name, password_hash, password_salt, role, plan_tier, approval_status, email_verified, email_verified_at, created_at, updated_at)
       VALUES ('usr_superadmin_1', 'superadmin@utilitysense.lk', 'Platform Superadmin', $1, $2, 'superadmin', 'family_pro', 'approved', TRUE, $3, $3, $3)
       ON CONFLICT (id) DO UPDATE SET
         email = EXCLUDED.email,
         display_name = EXCLUDED.display_name,
         password_hash = EXCLUDED.password_hash,
         password_salt = EXCLUDED.password_salt,
         role = 'superadmin',
         plan_tier = 'family_pro',
         approval_status = 'approved',
         email_verified = TRUE,
         email_verified_at = COALESCE(users.email_verified_at, EXCLUDED.email_verified_at),
         updated_at = EXCLUDED.updated_at`,
      [adminHash, adminSalt, now]
    );

    const proSalt = crypto.randomBytes(16).toString("hex");
    const proHash = hashPassword(DEMO_PASSWORD, proSalt);
    await client.query("DELETE FROM users WHERE email = 'nimali.pro@utilitysense.lk' AND id <> 'usr_demo_pro_1'");
    await client.query(
      `INSERT INTO users (id, email, display_name, password_hash, password_salt, role, plan_tier, approval_status, email_verified, email_verified_at, created_at, updated_at)
       VALUES ('usr_demo_pro_1', 'nimali.pro@utilitysense.lk', 'Nimali Jayawardena (Pro)', $1, $2, 'user', 'pro', 'approved', TRUE, $3, $3, $3)
       ON CONFLICT (id) DO UPDATE SET
         plan_tier = 'pro',
         approval_status = 'approved',
         email_verified = TRUE,
         email_verified_at = COALESCE(users.email_verified_at, EXCLUDED.email_verified_at),
         updated_at = EXCLUDED.updated_at`,
      [proHash, proSalt, now]
    );

    const pendSalt = crypto.randomBytes(16).toString("hex");
    const pendHash = hashPassword(DEMO_PASSWORD, pendSalt);
    await client.query("DELETE FROM users WHERE email = 'rohan@utilitysense.lk' AND id <> 'usr_demo_pending_1'");
    await client.query(
      `INSERT INTO users (id, email, display_name, password_hash, password_salt, role, plan_tier, approval_status, email_verified, email_verified_at, created_at, updated_at)
       VALUES ('usr_demo_pending_1', 'rohan@utilitysense.lk', 'Rohan Silva', $1, $2, 'user', 'free', 'approved', TRUE, $3, $3, $3)
       ON CONFLICT (id) DO UPDATE SET
         plan_tier = 'free',
         approval_status = 'approved',
         email_verified = TRUE,
         email_verified_at = COALESCE(users.email_verified_at, EXCLUDED.email_verified_at),
         updated_at = EXCLUDED.updated_at`,
      [pendHash, pendSalt, now]
    );

    const hhIds = d.households.map((h) => h.id);
    const childTables = [
      "leak_tests",
      "consumption_events",
      "budgets",
      "water_activities",
      "appliances",
      "payments",
      "bills",
      "meter_readings",
      "meters",
      "utility_accounts",
      "rooms",
      "household_members"
    ];
    for (const tbl of childTables) {
      await client.query(`DELETE FROM ${tbl} WHERE household_id = ANY($1)`, [hhIds]);
    }
    await client.query("DELETE FROM households WHERE id = ANY($1)", [hhIds]);
    await client.query("DELETE FROM user_profiles WHERE id = $1", [DEMO_USER_ID]);

    await insertBatch(
      client,
      "user_profiles",
      ["id", "display_name", "email", "preferred_currency", "preferred_language", "timezone", "onboarding_completed", "updated_at"],
      [[DEMO_USER_ID, DEMO_DISPLAY_NAME, DEMO_EMAIL, "LKR", "en", "Asia/Colombo", true, now]]
    );

    await insertBatch(
      client,
      "households",
      ["id", "name", "country_code", "currency", "currency_symbol", "timezone", "house_type", "room_count", "occupants_count", "billing_cycle_start_day", "owner_user_id", "created_at", "updated_at"],
      d.households.map((h) => [h.id, h.name, h.countryCode, h.currency, h.currencySymbol, h.timezone, h.houseType, h.roomCount, h.occupantsCount, h.billingCycleStartDay, DEMO_USER_ID, h.createdAt, h.updatedAt])
    );

    await insertBatch(
      client,
      "household_members",
      ["id", "household_id", "name", "role", "daily_home_hours", "active", "updated_at"],
      d.householdMembers.map((m) => [m.id, m.householdId, m.name, m.role, m.dailyHomeHours, m.active, m.updatedAt])
    );

    await insertBatch(
      client,
      "rooms",
      ["id", "household_id", "name", "category", "floor", "area_sq_ft", "updated_at"],
      d.rooms.map((r) => [r.id, r.householdId, r.name, r.category, r.floor, r.areaSqFt, r.updatedAt])
    );

    await insertBatch(
      client,
      "utility_accounts",
      ["id", "household_id", "utility_type", "provider_id", "provider_name", "account_number", "account_label", "tariff_category", "tariff_plan_id", "billing_cycle_start_day", "has_sewerage_connection", "is_active", "updated_at"],
      d.utilityAccounts.map((a) => [a.id, a.householdId, a.utilityType, a.providerId, a.providerName, a.accountNumber, a.accountLabel, a.tariffCategory, a.tariffPlanId, a.billingCycleStartDay, Boolean(a.hasSewerageConnection), a.isActive, a.updatedAt])
    );

    await insertBatch(
      client,
      "meters",
      ["id", "household_id", "utility_account_id", "utility_type", "meter_number", "label", "unit", "initial_reading", "current_reading", "installed_at", "is_active", "updated_at"],
      d.meters.map((m) => [m.id, m.householdId, m.utilityAccountId, m.utilityType, m.meterNumber, m.label, m.unit, m.initialReading, m.currentReading, m.installedAt, m.isActive, m.updatedAt])
    );

    await insertBatch(
      client,
      "meter_readings",
      ["id", "household_id", "meter_id", "utility_type", "reading_datetime", "value", "unit", "source", "notes", "updated_at"],
      d.meterReadings.map((mr) => [mr.id, mr.householdId, mr.meterId, mr.utilityType, mr.readingDateTime, mr.value, mr.unit, mr.source, mr.notes ?? null, mr.updatedAt])
    );

    await insertBatch(
      client,
      "bills",
      [
        "id", "household_id", "utility_account_id", "utility_type", "provider_name", "tariff_category",
        "origin", "billing_start_date", "billing_end_date", "billing_days", "previous_reading", "current_reading",
        "consumed_units", "energy_or_usage_charge", "fixed_or_service_charge", "sewerage_charge", "taxes_and_levies",
        "previous_outstanding_balance", "additional_charges", "adjustments_and_discounts", "current_period_total",
        "total_payable", "issue_date", "due_date", "payment_status", "paid_amount", "last_payment_date",
        "payment_reference", "updated_at"
      ],
      d.bills.map((b) => [
        b.id, b.householdId, b.utilityAccountId, b.utilityType, b.providerName, b.tariffCategory,
        b.origin, b.billingStartDate, b.billingEndDate, b.billingDays, b.previousReading, b.currentReading,
        b.consumedUnits, b.energyOrUsageCharge, b.fixedOrServiceCharge, b.sewerageCharge, b.taxesAndLevies,
        b.previousOutstandingBalance, b.additionalCharges, b.adjustmentsAndDiscounts, b.currentPeriodTotal,
        b.totalPayable, b.issueDate, b.dueDate, b.paymentStatus, b.paidAmount, b.lastPaymentDate ?? null,
        b.paymentReference ?? null, b.updatedAt
      ])
    );

    await insertBatch(
      client,
      "payments",
      ["id", "household_id", "bill_id", "utility_type", "amount", "payment_date", "method", "reference_number", "notes", "updated_at"],
      d.payments.map((p) => [p.id, p.householdId, p.billId, p.utilityType, p.amount, p.paymentDate, p.method, p.referenceNumber ?? null, p.notes ?? null, p.updatedAt])
    );

    await insertBatch(
      client,
      "appliances",
      ["id", "household_id", "room_id", "name", "category", "quantity", "calculation_mode", "rated_watts", "standby_watts", "daily_operating_hours", "operating_days_per_week", "duty_cycle", "is_active", "updated_at"],
      d.appliances.map((a) => [a.id, a.householdId, a.roomId, a.name, a.category, a.quantity, a.calculationMode, a.ratedWatts, a.standbyWatts, a.schedule.dailyOperatingHours, a.schedule.operatingDaysPerWeek, a.schedule.dutyCycle, a.isActive, a.updatedAt])
    );

    await insertBatch(
      client,
      "water_activities",
      ["id", "household_id", "room_id", "name", "category", "calculation_mode", "frequency_scope", "applicable_quantity", "flow_rate_lpm", "minutes_per_use", "uses_per_day", "litres_per_use", "is_active", "updated_at"],
      d.waterActivities.map((w) => [w.id, w.householdId, w.roomId, w.name, w.category, w.calculationMode, w.frequencyScope, w.applicableQuantity, w.flowRateLpm, w.minutesPerUse, w.usesPerDay, w.litresPerUse, w.isActive, w.updatedAt])
    );

    await insertBatch(
      client,
      "budgets",
      ["id", "household_id", "month_key", "electricity_cost_budget", "water_cost_budget", "combined_cost_budget", "monthly_savings_target", "is_recurring_default", "updated_at"],
      d.budgets.map((b) => [b.id, b.householdId, b.monthKey, b.electricityCostBudget, b.waterCostBudget, b.combinedCostBudget, b.monthlySavingsTarget, b.isRecurringDefault, b.updatedAt])
    );

    await insertBatch(
      client,
      "consumption_events",
      ["id", "household_id", "utility_type", "event_type", "title", "start_date", "end_date", "notes", "updated_at"],
      d.consumptionEvents.map((ev) => [ev.id, ev.householdId, ev.utilityType, ev.eventType, ev.title, ev.startDate, ev.endDate ?? null, ev.notes ?? null, ev.updatedAt])
    );

    await insertBatch(
      client,
      "leak_tests",
      ["id", "household_id", "meter_id", "start_datetime", "end_datetime", "start_reading", "end_reading", "duration_minutes", "loss_litres_per_hour", "suspected_leak", "updated_at"],
      d.leakTests.map((lt) => [lt.id, lt.householdId, lt.meterId, lt.startDateTime, lt.endDateTime, lt.startReadingM3, lt.endReadingM3, Math.round(lt.durationHours * 60), lt.litresPerHour, lt.status === "suspected_leak", lt.updatedAt])
    );

    await client.query("DELETE FROM customer_inquiries WHERE id IN ('inq_demo_1', 'inq_demo_2')");
    await insertBatch(
      client,
      "customer_inquiries",
      ["id", "name", "contact", "property_type", "topic", "message", "status", "updated_at", "created_at"],
      [
        ["inq_demo_1", "Kasun Perera", DEMO_EMAIL, "2-Storey House", "Solar Net-Metering", "Comparing 2026 PUCSL slabs vs rooftop solar offset.", "new", now, now],
        ["inq_demo_2", "Rohan Silva", "rohan@utilitysense.lk", "4-Unit Apartment Annex", "Multi-Property Billing", "Need Family Pro billing split onboarding for 4 sub-metered annexes in Maharagama.", "in_review", now, now]
      ]
    );

    await client.query("DELETE FROM plan_upgrade_requests WHERE id IN ('upg_demo_pending_1', 'upg_demo_approved_1')");
    await insertBatch(
      client,
      "plan_upgrade_requests",
      ["id", "user_id", "requested_tier", "billing_cycle", "payment_reference", "notes", "status", "admin_notes", "reviewed_by", "reviewed_at", "created_at", "updated_at"],
      [
        ["upg_demo_pending_1", "usr_demo_pending_1", "pro", "annual", "SLIPS-2026-99421", "Managing 3 rental properties in Colombo & Galle.", "pending", null, null, null, now, now],
        ["upg_demo_approved_1", "usr_demo_pro_1", "pro", "annual", "SLIPS-2026-77105", "Pro annual subscription verified.", "approved", "Verified bank transfer receipt.", "superadmin@utilitysense.lk", now, now, now]
      ]
    );

    await client.query("UPDATE users SET permissions_json = $1 WHERE id = 'usr_demo_pro_1'", [
      JSON.stringify({ landlordSplitReports: true, multiYearAnalytics: true })
    ]);

    await client.query("DELETE FROM household_shares WHERE id IN ('shr_demo_1')");
    await insertBatch(
      client,
      "household_shares",
      [
        "id", "owner_user_id", "shared_with_email", "household_id", "household_name",
        "access_level", "status", "can_edit_bills", "can_manage_appliances", "can_export_reports",
        "granted_by", "created_at", "updated_at"
      ],
      [
        [
          "shr_demo_1", DEMO_USER_ID, "dilani.perera@utilitysense.lk", hhIds[0], "Colombo Residence (Nugegoda)",
          "editor", "active", true, true, true, "superadmin@utilitysense.lk", now, now
        ]
      ]
    );

    await client.query(
      `INSERT INTO household_sync_bundles (bundle_key, exported_at, payload_json, updated_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (bundle_key) DO UPDATE SET
         exported_at = EXCLUDED.exported_at,
         payload_json = EXCLUDED.payload_json,
         updated_at = EXCLUDED.updated_at`,
      [bundleKey, bundle.exportedAt, JSON.stringify(bundle), now]
    );

    await client.query("COMMIT");

    console.log("Demo & Superadmin accounts ready in Neon PostgreSQL:");
    console.log(`  User Demo:   ${DEMO_EMAIL} (password from SEED_DEMO_PASSWORD)`);
    console.log("  Superadmin:  superadmin@utilitysense.lk (password from SEED_ADMIN_PASSWORD)");
    console.log(
      `  Records:  ${d.households.length} households, ${d.householdMembers.length} members, ${d.rooms.length} rooms, ${d.utilityAccounts.length} accounts, ${d.meters.length} meters, ${d.meterReadings.length} readings, ${d.bills.length} bills, ${d.payments.length} payments, ${d.appliances.length} appliances, ${d.waterActivities.length} water activities, ${d.budgets.length} budgets, ${d.consumptionEvents.length} events, ${d.leakTests.length} leak tests, ${d.simulationScenarios.length} simulator scenario`
    );
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Failed to seed demo account:", err);
  process.exit(1);
});
