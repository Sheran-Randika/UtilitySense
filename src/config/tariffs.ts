import { TariffPlan, TariffVersion, UtilityProvider } from "@/types/models";

const SEED_TS = "2026-12-02T00:00:00.000Z";

export const DEFAULT_UTILITY_PROVIDERS: UtilityProvider[] = [
  {
    id: "prov_ceb",
    code: "CEB",
    name: "Ceylon Electricity Board (CEB / EDL)",
    shortName: "CEB",
    utilityType: "electricity",
    countryCode: "LK",
    websiteUrl: "https://www.pucsl.gov.lk/end-user-tariff-decisions/",
    isCustom: false,
    createdAt: SEED_TS,
    updatedAt: SEED_TS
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
    createdAt: SEED_TS,
    updatedAt: SEED_TS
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
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  }
];

export const DEFAULT_TARIFF_PLANS: TariffPlan[] = [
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
    createdAt: SEED_TS,
    updatedAt: SEED_TS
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
    createdAt: SEED_TS,
    updatedAt: SEED_TS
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
    createdAt: SEED_TS,
    updatedAt: SEED_TS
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
    createdAt: SEED_TS,
    updatedAt: SEED_TS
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
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  }
];

function makeMay2026DomesticBands() {
  return [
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
}

function makeApril2026DomesticBands() {
  return [
    {
      id: "band_0_60",
      name: "Domestic Low Users (0–60 kWh)",
      minTotalUnits: 0,
      maxTotalUnits: 60,
      blocks: [
        { id: "b1", label: "Block 1 (0–30 kWh)", fromUnit: 0, toUnit: 30, ratePerUnit: 5.0, fixedCharge: 80 },
        { id: "b2", label: "Block 2 (31–60 kWh)", fromUnit: 30, toUnit: 60, ratePerUnit: 9.0, fixedCharge: 210 }
      ]
    },
    {
      id: "band_above_60",
      name: "Domestic Above 60 kWh",
      minTotalUnits: 60,
      maxTotalUnits: null,
      blocks: [
        { id: "b1", label: "Block 1 (0–60 kWh)", fromUnit: 0, toUnit: 60, ratePerUnit: 14.0, fixedCharge: 0 },
        { id: "b2", label: "Block 2 (61–90 kWh)", fromUnit: 60, toUnit: 90, ratePerUnit: 20.0, fixedCharge: 400 },
        { id: "b3", label: "Block 3 (91–120 kWh)", fromUnit: 90, toUnit: 120, ratePerUnit: 28.0, fixedCharge: 1000 },
        { id: "b4", label: "Block 4 (121–180 kWh)", fromUnit: 120, toUnit: 180, ratePerUnit: 44.0, fixedCharge: 1500 },
        { id: "b5", label: "Block 5 (>180 kWh)", fromUnit: 180, toUnit: null, ratePerUnit: 85.0, fixedCharge: 2100 }
      ]
    }
  ];
}

function makeJunOct2025DomesticBands() {
  return [
    {
      id: "band_0_60",
      name: "Domestic Low Users (0–60 kWh)",
      minTotalUnits: 0,
      maxTotalUnits: 60,
      blocks: [
        { id: "b1", label: "Block 1 (0–30 kWh)", fromUnit: 0, toUnit: 30, ratePerUnit: 4.5, fixedCharge: 80 },
        { id: "b2", label: "Block 2 (31–60 kWh)", fromUnit: 30, toUnit: 60, ratePerUnit: 8.0, fixedCharge: 210 }
      ]
    },
    {
      id: "band_above_60",
      name: "Domestic Above 60 kWh",
      minTotalUnits: 60,
      maxTotalUnits: null,
      blocks: [
        { id: "b1", label: "Block 1 (0–60 kWh)", fromUnit: 0, toUnit: 60, ratePerUnit: 12.75, fixedCharge: 0 },
        { id: "b2", label: "Block 2 (61–90 kWh)", fromUnit: 60, toUnit: 90, ratePerUnit: 18.5, fixedCharge: 400 },
        { id: "b3", label: "Block 3 (91–120 kWh)", fromUnit: 90, toUnit: 120, ratePerUnit: 24.0, fixedCharge: 1000 },
        { id: "b4", label: "Block 4 (121–180 kWh)", fromUnit: 120, toUnit: 180, ratePerUnit: 41.0, fixedCharge: 1500 },
        { id: "b5", label: "Block 5 (>180 kWh)", fromUnit: 180, toUnit: null, ratePerUnit: 61.0, fixedCharge: 2100 }
      ]
    }
  ];
}

function makeJan2025DomesticBands() {
  return [
    {
      id: "band_0_60",
      name: "Domestic Low Users (0–60 kWh)",
      minTotalUnits: 0,
      maxTotalUnits: 60,
      blocks: [
        { id: "b1", label: "Block 1 (0–30 kWh)", fromUnit: 0, toUnit: 30, ratePerUnit: 4.0, fixedCharge: 75 },
        { id: "b2", label: "Block 2 (31–60 kWh)", fromUnit: 30, toUnit: 60, ratePerUnit: 6.0, fixedCharge: 200 }
      ]
    },
    {
      id: "band_above_60",
      name: "Domestic Above 60 kWh",
      minTotalUnits: 60,
      maxTotalUnits: null,
      blocks: [
        { id: "b1", label: "Block 1 (0–60 kWh)", fromUnit: 0, toUnit: 60, ratePerUnit: 11.0, fixedCharge: 0 },
        { id: "b2", label: "Block 2 (61–90 kWh)", fromUnit: 60, toUnit: 90, ratePerUnit: 14.0, fixedCharge: 400 },
        { id: "b3", label: "Block 3 (91–120 kWh)", fromUnit: 90, toUnit: 120, ratePerUnit: 20.0, fixedCharge: 1000 },
        { id: "b4", label: "Block 4 (121–180 kWh)", fromUnit: 120, toUnit: 180, ratePerUnit: 33.0, fixedCharge: 1500 },
        { id: "b5", label: "Block 5 (>180 kWh)", fromUnit: 180, toUnit: null, ratePerUnit: 52.0, fixedCharge: 2000 }
      ]
    }
  ];
}

export const DEFAULT_TARIFF_VERSIONS: TariffVersion[] = [
  // CEB May 2026 (Current through Nov 2026 PUCSL decision)
  {
    id: "tv_ceb_2026_05",
    tariffPlanId: "plan_ceb_domestic",
    versionLabel: "PUCSL Domestic Tariff (May 11, 2026 — Confirmed unchanged Jul & Nov 2026)",
    effectiveDate: "2026-05-11",
    standardBillingDays: 30,
    prorationMode: "floor_30_day",
    prorateFixedCharge: false,
    scheduleBands: makeMay2026DomesticBands(),
    taxRules: [
      {
        id: "tax_sscl",
        name: "SSCL (2.5%)",
        ratePercent: 2.5,
        appliesTo: "energy_and_fixed",
        enabledByDefault: true
      }
    ],
    sourceUrl: "https://www.pucsl.gov.lk/calculator/",
    sourceCitation:
      "PUCSL May 2026 Decision Annex-2 & Nov 2026 Decision (End-user tariffs unchanged for 2026 Q3 & Q4)",
    lastVerifiedDate: "2026-12-02",
    verificationStatus: "verified",
    notes:
      "PUCSL online calculator displays Energy + Fixed Charge prior to retail SSCL (2.5%). Toggle SSCL in calculation preview to match either PUCSL pre-tax totals or retail billed totals.",
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  },
  // CEB Apr 2026 - May 10 2026
  {
    id: "tv_ceb_2026_04",
    tariffPlanId: "plan_ceb_domestic",
    versionLabel: "PUCSL Domestic Tariff (Apr 1, 2026 – May 10, 2026)",
    effectiveDate: "2026-04-01",
    expiryDate: "2026-05-10",
    standardBillingDays: 30,
    prorationMode: "floor_30_day",
    prorateFixedCharge: false,
    scheduleBands: makeApril2026DomesticBands(),
    taxRules: [
      {
        id: "tax_sscl",
        name: "SSCL (2.5%)",
        ratePercent: 2.5,
        appliesTo: "energy_and_fixed",
        enabledByDefault: true
      }
    ],
    sourceUrl: "https://www.pucsl.gov.lk/wp-content/uploads/2026/05/Annex-2-Approved-Tariff-Tabel_May-2026.pdf",
    sourceCitation: "PUCSL May 2026 Decision Annex-2 (Prior schedule effective until 10 May 2026)",
    lastVerifiedDate: "2026-12-02",
    verificationStatus: "verified",
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  },
  // CEB Jun 2025 / Oct 2025 - Mar 2026
  {
    id: "tv_ceb_2025_06",
    tariffPlanId: "plan_ceb_domestic",
    versionLabel: "PUCSL Domestic Tariff (Jun 12, 2025 – Mar 31, 2026)",
    effectiveDate: "2025-06-12",
    expiryDate: "2026-03-31",
    standardBillingDays: 30,
    prorationMode: "floor_30_day",
    prorateFixedCharge: false,
    scheduleBands: makeJunOct2025DomesticBands(),
    taxRules: [
      {
        id: "tax_sscl",
        name: "SSCL (2.5%)",
        ratePercent: 2.5,
        appliesTo: "energy_and_fixed",
        enabledByDefault: true
      }
    ],
    sourceUrl: "https://www.pucsl.gov.lk/wp-content/uploads/2025/10/Annex-2-Approved-Tariff-Table.pdf",
    sourceCitation: "PUCSL June 2025 & October 2025 Annex-2 Approved Tariff Tables",
    lastVerifiedDate: "2026-12-02",
    verificationStatus: "verified",
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  },
  // CEB Jan 2025 - Jun 11 2025
  {
    id: "tv_ceb_2025_01",
    tariffPlanId: "plan_ceb_domestic",
    versionLabel: "PUCSL Domestic Tariff (Jan 18, 2025 – Jun 11, 2025)",
    effectiveDate: "2025-01-18",
    expiryDate: "2025-06-11",
    standardBillingDays: 30,
    prorationMode: "floor_30_day",
    prorateFixedCharge: false,
    scheduleBands: makeJan2025DomesticBands(),
    taxRules: [
      {
        id: "tax_sscl",
        name: "SSCL (2.5%)",
        ratePercent: 2.5,
        appliesTo: "energy_and_fixed",
        enabledByDefault: true
      }
    ],
    sourceUrl: "https://www.pucsl.gov.lk/wp-content/uploads/2025/01/Tariff-Schedule-January-2025.pdf",
    sourceCitation: "PUCSL Tariff Schedule Effective 18 Jan 2025",
    lastVerifiedDate: "2026-12-02",
    verificationStatus: "verified",
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  },
  // LECO mirrors Uniform National Tariff (May 2026 & historical)
  {
    id: "tv_leco_2026_05",
    tariffPlanId: "plan_leco_domestic",
    versionLabel: "LECO Domestic Uniform National Tariff (May 11, 2026 – Current)",
    effectiveDate: "2026-05-11",
    standardBillingDays: 30,
    prorationMode: "floor_30_day",
    prorateFixedCharge: false,
    scheduleBands: makeMay2026DomesticBands(),
    taxRules: [
      {
        id: "tax_sscl",
        name: "SSCL (2.5%)",
        ratePercent: 2.5,
        appliesTo: "energy_and_fixed",
        enabledByDefault: true
      }
    ],
    sourceUrl: "https://www.pucsl.gov.lk/wp-content/uploads/2026/05/Full-Final_Decision-on-Electricity-Tariffs-May-2026.pdf",
    sourceCitation: "PUCSL May 2026 Decision p.4: Applicable to both EDL/CEB and LECO consumers",
    lastVerifiedDate: "2026-12-02",
    verificationStatus: "verified",
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  },
  // Domestic Time Of Use (May 2026)
  {
    id: "tv_tou_2026_05",
    tariffPlanId: "plan_ceb_tou",
    versionLabel: "Domestic Time-of-Use (May 11, 2026 – Current)",
    effectiveDate: "2026-05-11",
    standardBillingDays: 30,
    prorationMode: "floor_30_day",
    prorateFixedCharge: false,
    scheduleBands: [],
    touRates: {
      peakRate: 106.0,
      dayRate: 47.0,
      offPeakRate: 33.0,
      fixedCharge: 2500.0
    },
    taxRules: [
      {
        id: "tax_sscl",
        name: "SSCL (2.5%)",
        ratePercent: 2.5,
        appliesTo: "energy_and_fixed",
        enabledByDefault: true
      }
    ],
    sourceUrl: "https://www.pucsl.gov.lk/wp-content/uploads/2026/05/Annex-2-Approved-Tariff-Tabel_May-2026.pdf",
    sourceCitation: "PUCSL Annex-2 Effective 11 May 2026 — Domestic Time of Use",
    lastVerifiedDate: "2026-12-02",
    verificationStatus: "verified",
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  },
  // LECO Pre-paid Domestic (May 2026)
  {
    id: "tv_leco_prepaid_2026_05",
    tariffPlanId: "plan_leco_prepaid",
    versionLabel: "LECO Pre-paid Domestic (May 11, 2026 – Current)",
    effectiveDate: "2026-05-11",
    standardBillingDays: 30,
    prorationMode: "floor_30_day",
    prorateFixedCharge: false,
    scheduleBands: [
      {
        id: "band_prepaid",
        name: "LECO Pre-paid Domestic",
        minTotalUnits: 0,
        maxTotalUnits: null,
        blocks: [
          { id: "b1", label: "Block 1 (0–90 kWh)", fromUnit: 0, toUnit: 90, ratePerUnit: 17.0, fixedCharge: 0 },
          { id: "b2", label: "Block 2 (>90 kWh)", fromUnit: 90, toUnit: null, ratePerUnit: 93.0, fixedCharge: 0 }
        ]
      }
    ],
    taxRules: [
      {
        id: "tax_sscl",
        name: "SSCL (2.5%)",
        ratePercent: 2.5,
        appliesTo: "energy_and_fixed",
        enabledByDefault: true
      }
    ],
    sourceUrl: "https://www.pucsl.gov.lk/wp-content/uploads/2026/05/Annex-2-Approved-Tariff-Tabel_May-2026.pdf",
    sourceCitation: "PUCSL Annex-2 Optional Pre-paid Tariff Scheme (LECO) Effective 11 May 2026",
    lastVerifiedDate: "2026-12-02",
    verificationStatus: "verified",
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  },
  // NWSDB Domestic Gazette 2398/19 (Effective Aug 21, 2024 - Current)
  {
    id: "tv_nwsdb_2024_08",
    tariffPlanId: "plan_nwsdb_domestic",
    versionLabel: "NWSDB Domestic — Gazette Extraordinary No. 2398/19 (Aug 21, 2024 – Current)",
    effectiveDate: "2024-08-21",
    standardBillingDays: 30,
    prorationMode: "exact_ratio",
    prorateFixedCharge: true,
    scheduleBands: [
      {
        id: "band_water_dom",
        name: "NWSDB Domestic (Table 02 — Non-Samurdhi)",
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
    sourceCitation:
      "Gazette Extraordinary No. 2398/19 (Aug 21, 2024); tax & proration rules verified with NWSDB DirectPay BillCalculator API (water supply is SSCL-exempt; 18% VAT applies to usage + service charge).",
    lastVerifiedDate: "2026-12-02",
    verificationStatus: "verified",
    notes:
      "Note: During verification on 2026-12-02, NWSDB Gazette 2398/19 sets domestic unit rates starting at Rs. 50/70/90/100, whereas the legacy DirectPay endpoint returned Gazette 2343/28 rates (Rs. 60/80/100/110). Both versions are stored and editable.",
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  },
  // Historical NWSDB Gazette 2343/28
  {
    id: "tv_nwsdb_2023_08",
    tariffPlanId: "plan_nwsdb_domestic",
    versionLabel: "NWSDB Domestic — Gazette Extraordinary No. 2343/28 (Aug 1, 2023 – Aug 20, 2024)",
    effectiveDate: "2023-08-01",
    expiryDate: "2024-08-20",
    standardBillingDays: 30,
    prorationMode: "exact_ratio",
    prorateFixedCharge: true,
    scheduleBands: [
      {
        id: "band_water_dom_2023",
        name: "NWSDB Domestic (Gazette 2343/28)",
        minTotalUnits: 0,
        maxTotalUnits: null,
        blocks: [
          { id: "w1", label: "0–5 m³", fromUnit: 0, toUnit: 5, ratePerUnit: 60, fixedCharge: 300 },
          { id: "w2", label: "6–10 m³", fromUnit: 5, toUnit: 10, ratePerUnit: 80, fixedCharge: 300 },
          { id: "w3", label: "11–15 m³", fromUnit: 10, toUnit: 15, ratePerUnit: 100, fixedCharge: 300 },
          { id: "w4", label: "16–20 m³", fromUnit: 15, toUnit: 20, ratePerUnit: 110, fixedCharge: 400 },
          { id: "w5", label: "21–25 m³", fromUnit: 20, toUnit: 25, ratePerUnit: 130, fixedCharge: 500 },
          { id: "w6", label: "26–30 m³", fromUnit: 25, toUnit: 30, ratePerUnit: 160, fixedCharge: 600 },
          { id: "w7", label: "31–40 m³", fromUnit: 30, toUnit: 40, ratePerUnit: 180, fixedCharge: 1500 },
          { id: "w8", label: "41–50 m³", fromUnit: 40, toUnit: 50, ratePerUnit: 210, fixedCharge: 3000 },
          { id: "w9", label: "51–75 m³", fromUnit: 50, toUnit: 75, ratePerUnit: 240, fixedCharge: 3500 },
          { id: "w10", label: "76–100 m³", fromUnit: 75, toUnit: 100, ratePerUnit: 270, fixedCharge: 4000 },
          { id: "w11", label: ">100 m³", fromUnit: 100, toUnit: null, ratePerUnit: 300, fixedCharge: 4500 }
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
    sourceUrl: "https://ebis.waterboard.lk/DirectPay/#/BillCalculator",
    sourceCitation: "Gazette Extraordinary No. 2343/28 & NWSDB DirectPay BillCalculator API",
    lastVerifiedDate: "2026-12-02",
    verificationStatus: "verified",
    createdAt: SEED_TS,
    updatedAt: SEED_TS
  }
];
