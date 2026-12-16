export type UtilityType = "electricity" | "water";
export type CurrencyCode = "LKR" | "USD" | "EUR" | "GBP" | "INR";
export type LocaleCode = "en" | "si" | "ta";
export type ThemeMode = "light" | "dark" | "system";
export type HouseType = "house" | "apartment" | "annex" | "duplex" | "other";

export interface BaseEntity {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile extends BaseEntity {
  displayName: string;
  email?: string;
  preferredCurrency: CurrencyCode;
  preferredLanguage: LocaleCode;
  timezone: string;
  onboardingCompleted: boolean;
}

export interface Household extends BaseEntity {
  name: string;
  countryCode: string;
  currency: CurrencyCode;
  currencySymbol: string;
  timezone: string;
  houseType: HouseType;
  roomCount: number;
  occupantsCount: number;
  billingCycleStartDay: number;
  defaultElectricityProviderId?: string;
  defaultWaterProviderId?: string;
  notes?: string;
}

export interface HouseholdMember extends BaseEntity {
  householdId: string;
  name: string;
  role: "admin" | "adult" | "child" | "elder" | "guest";
  dailyHomeHours?: number;
  active: boolean;
}

export interface UtilityProvider extends BaseEntity {
  code: string;
  name: string;
  shortName: string;
  utilityType: UtilityType;
  countryCode: string;
  websiteUrl?: string;
  isCustom: boolean;
}

export interface UtilityAccount extends BaseEntity {
  householdId: string;
  utilityType: UtilityType;
  providerId: string;
  providerName: string;
  accountNumber?: string;
  accountLabel: string;
  tariffCategory: string;
  tariffPlanId?: string;
  billingCycleStartDay: number;
  hasSewerageConnection?: boolean;
  isActive: boolean;
}

export interface Room extends BaseEntity {
  householdId: string;
  name: string;
  category:
    | "living_room"
    | "bedroom"
    | "kitchen"
    | "bathroom"
    | "garage"
    | "garden"
    | "utility"
    | "office"
    | "custom";
  floor?: string;
  areaSqFt?: number;
  notes?: string;
}

export interface Meter extends BaseEntity {
  householdId: string;
  utilityAccountId: string;
  utilityType: UtilityType;
  meterNumber: string;
  label: string;
  unit: "kWh" | "m3";
  initialReading: number;
  currentReading: number;
  installedAt: string;
  isActive: boolean;
  notes?: string;
}

export type ReadingSource =
  | "manual"
  | "official_bill"
  | "smart_meter_import"
  | "onboarding"
  | "meter_replacement_final"
  | "meter_replacement_initial";

export interface MeterReading extends BaseEntity {
  householdId: string;
  meterId: string;
  utilityType: UtilityType;
  readingDateTime: string;
  value: number;
  unit: "kWh" | "m3";
  source: ReadingSource;
  photoAttachmentId?: string;
  isReplacementBoundary?: boolean;
  notes?: string;
}

export interface MeterReplacementEvent extends BaseEntity {
  householdId: string;
  meterId: string;
  utilityType: UtilityType;
  replacementDate: string;
  eventType: "replacement" | "reset" | "rollover";
  finalOldReading: number;
  initialNewReading: number;
  oldMeterSerial?: string;
  newMeterSerial?: string;
  reason: string;
}

export type PaymentStatus = "unpaid" | "partial" | "paid" | "overdue";
export type BillDataOrigin = "official_bill" | "manual_units" | "estimated";

export interface Bill extends BaseEntity {
  householdId: string;
  utilityAccountId: string;
  meterId?: string;
  utilityType: UtilityType;
  providerId: string;
  providerName: string;
  tariffCategory: string;
  tariffVersionId?: string;
  origin: BillDataOrigin;
  billingStartDate: string;
  billingEndDate: string;
  billingDays: number;
  previousReading?: number;
  currentReading?: number;
  readingGapReplaced?: boolean;
  consumedUnits: number; // kWh for electricity, m3 for water
  consumedLitres?: number; // populated for water
  energyOrUsageCharge: number;
  fixedOrServiceCharge: number;
  sewerageCharge: number;
  taxesAndLevies: number; // SSCL / VAT
  previousOutstandingBalance: number;
  additionalCharges: number;
  adjustmentsAndDiscounts: number;
  currentPeriodTotal: number;
  totalPayable: number;
  issueDate: string;
  dueDate: string;
  paymentStatus: PaymentStatus;
  paidAmount: number;
  lastPaymentDate?: string;
  paymentReference?: string;
  notes?: string;
  attachmentIds: string[];
  /** Explicit flag indicating official manual bill vs calculated estimate */
  isOfficialManualEntry: boolean;
}

export interface BillAttachment extends BaseEntity {
  householdId: string;
  linkedEntityType: "bill" | "meter_reading" | "appliance" | "payment";
  linkedEntityId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  cloudinaryPublicId?: string;
}

export type PaymentMethod =
  | "bank_transfer"
  | "online_banking"
  | "card"
  | "cash"
  | "mobile_wallet"
  | "direct_debit"
  | "other";

export interface Payment extends BaseEntity {
  householdId: string;
  billId: string;
  utilityType: UtilityType;
  amount: number;
  paymentDate: string;
  method: PaymentMethod;
  referenceNumber?: string;
  receiptAttachmentId?: string;
  notes?: string;
}

export type ApplianceCategory =
  | "led_bulb"
  | "cfl_bulb"
  | "incandescent_bulb"
  | "ceiling_fan"
  | "pedestal_fan"
  | "refrigerator"
  | "freezer"
  | "air_conditioner"
  | "television"
  | "desktop_computer"
  | "laptop"
  | "monitor"
  | "router"
  | "rice_cooker"
  | "electric_kettle"
  | "washing_machine"
  | "iron"
  | "water_pump"
  | "water_heater"
  | "microwave_oven"
  | "electric_oven"
  | "induction_cooker"
  | "phone_charger"
  | "cctv_system"
  | "ev_charger"
  | "other";

export type ApplianceCalculationMode =
  | "rated_hours"
  | "rated_duty_cycle"
  | "measured_average"
  | "per_cycle"
  | "measured_daily"
  | "annual_label";

/** Time-of-day bands used for schedule attribution (local Asia/Colombo time). */
export type TimeOfDayBand = "morning" | "afternoon" | "evening" | "night";

/**
 * Data-source classification attached to every consumption figure.
 * Ordered roughly from most to least reliable.
 */
export type DataSourceClass =
  | "utility_meter"
  | "appliance_measurement"
  | "energy_label"
  | "user_recorded_time"
  | "estimated_schedule"
  | "default_assumption"
  | "historical_forecast";

export interface ScheduleSeasonalRule {
  id: string;
  label: string;
  /** Calendar months 1..12 the rule applies to */
  months: number[];
  /** Hours per operating day while the rule applies */
  dailyHours: number;
}

export interface ScheduleTemporaryChange {
  id: string;
  label: string;
  startDate: string; // inclusive YYYY-MM-DD
  endDate: string; // inclusive YYYY-MM-DD
  dailyHours: number;
}

export interface ApplianceUsageSchedule {
  /**
   * uniform (legacy): dailyOperatingHours on operatingDaysPerWeek / specificDaysOfWeek
   * weekday_weekend: weekdayHours Mon–Fri, weekendHours Sat–Sun
   * per_day: perDayHours[0=Sun..6=Sat]
   */
  pattern?: "uniform" | "weekday_weekend" | "per_day";
  weekdayHours?: number;
  weekendHours?: number;
  perDayHours?: number[];
  /** Hours spent in each time-of-day band on a typical operating day (optional). */
  timeOfDayHours?: Partial<Record<TimeOfDayBand, number>>;
  seasonalRules?: ScheduleSeasonalRule[];
  temporaryChanges?: ScheduleTemporaryChange[];
  operatingDaysPerWeek: number;
  specificDaysOfWeek?: number[]; // 0=Sun..6=Sat
  dailyOperatingHours: number;
  cyclesPerWeek?: number;
  dutyCycle: number; // Stored internally between 0 and 1
  standbyMode: "off_hours_only" | "all_non_operating" | "none";
  peakHourShare?: number; // 0..1 optional for ToU
  dayHourShare?: number;
  offPeakHourShare?: number;
}

export interface Appliance extends BaseEntity {
  householdId: string;
  roomId?: string;
  name: string;
  category: ApplianceCategory;
  brand?: string;
  model?: string;
  quantity: number;
  calculationMode: ApplianceCalculationMode;
  ratedWatts: number;
  measuredAvgWatts?: number;
  standbyWatts: number;
  kwhPerCycle?: number;
  measuredDailyKwh?: number;
  annualLabelKwh?: number;
  schedule: ApplianceUsageSchedule;
  energyEfficiencyRating?: string;
  installationDate?: string;
  purchasePrice?: number;
  condition: "excellent" | "good" | "fair" | "aging" | "faulty";
  isActive: boolean;
  isPresetDefault?: boolean;
  /** Where the wattage figure came from. Preset values are never treated as verified. */
  wattageSource?: "preset_default" | "nameplate_label" | "energy_label" | "measured" | "user_entered";
  effectiveFrom: string;
  notes?: string;
  imageDataUrl?: string;
}

/** Actual usage recorded for one appliance on one date. Replaces the scheduled estimate for that date. */
export interface ApplianceUsageLog extends BaseEntity {
  householdId: string;
  applianceId: string;
  date: string; // YYYY-MM-DD
  hours?: number;
  cycles?: number;
  /** Directly measured kWh for the day (smart plug / submeter); takes priority over hours/cycles */
  kwh?: number;
  source: "user_recorded" | "smart_plug" | "submeter";
  notes?: string;
}

export type ApplianceMeasurementMethod =
  | "smart_plug"
  | "submeter"
  | "energy_label"
  | "nameplate_label"
  | "meter_isolation";

export interface ApplianceMeasurement extends BaseEntity {
  householdId: string;
  applianceId: string;
  method: ApplianceMeasurementMethod;
  measuredAt: string; // YYYY-MM-DD
  /** kWh measured over durationHours (smart plug / submeter / isolation test) */
  measuredKwh?: number;
  durationHours?: number;
  /** Derived or entered average watts */
  averageWatts?: number;
  /** Label figures */
  annualLabelKwh?: number;
  nameplateWatts?: number;
  appliedToEstimate: boolean;
  notes?: string;
}

export interface ApplianceHistory extends BaseEntity {
  householdId: string;
  applianceId: string;
  effectiveFrom: string;
  effectiveTo?: string;
  snapshotState: Omit<Appliance, "id" | "createdAt" | "updatedAt">;
  changeReason: string;
}

export type WaterActivityCategory =
  | "showering"
  | "bathing"
  | "toilet_flushing"
  | "hand_washing"
  | "washing_dishes"
  | "washing_clothes"
  | "cooking"
  | "drinking_water"
  | "floor_cleaning"
  | "gardening"
  | "vehicle_washing"
  | "outdoor_taps"
  | "swimming_pool"
  | "water_tank_filling"
  | "potential_leak"
  | "custom";

export type WaterCalculationMode = "flow_based" | "volume_based" | "measured_daily";

export interface WaterActivity extends BaseEntity {
  householdId: string;
  roomId?: string;
  name: string;
  category: WaterActivityCategory;
  calculationMode: WaterCalculationMode;
  applicableQuantity: number; // number of people or fixtures/devices
  frequencyScope: "per_quantity" | "household_total";
  flowRateLpm: number; // litres per minute
  minutesPerUse: number;
  usesPerDay: number;
  litresPerUse: number;
  measuredDailyLitres?: number;
  operatingDaysPerWeek: number;
  specificDaysOfWeek?: number[];
  /** Physical fixture this activity uses, e.g. "Master bathroom shower" */
  fixtureName?: string;
  /** Optional household member the activity belongs to (individual records) */
  memberId?: string;
  /**
   * For water_tank_filling: "supplies_modeled_activities" (default) means the tank feeds
   * showers/taps already modeled, so its volume is NOT added again to the total.
   */
  tankFillRole?: "supplies_modeled_activities" | "independent_use";
  /** Where the flow/volume figure came from */
  flowSource?: "preset_default" | "measured" | "user_entered";
  isActive: boolean;
  effectiveFrom: string;
  notes?: string;
}

export interface WaterActivityHistory extends BaseEntity {
  householdId: string;
  waterActivityId: string;
  effectiveFrom: string;
  effectiveTo?: string;
  snapshotState: Omit<WaterActivity, "id" | "createdAt" | "updatedAt">;
  changeReason: string;
}

export interface WaterActivityLog extends BaseEntity {
  householdId: string;
  activityId: string;
  date: string; // YYYY-MM-DD
  litres?: number;
  uses?: number;
  minutesPerUse?: number;
  notes?: string;
}

export interface WaterFlowMeasurement extends BaseEntity {
  householdId: string;
  activityId?: string;
  fixtureLabel: string;
  containerLitres: number;
  fillSeconds: number;
  flowLpm: number;
  measuredAt: string;
  appliedToActivity: boolean;
}

export interface InvestigationReportRecord extends BaseEntity {
  householdId: string;
  utilityType: UtilityType;
  billId: string;
  compareBillId?: string;
  title: string;
  actualUnits: number;
  estimatedUnits: number;
  unexplainedUnits: number;
  coveragePercent: number;
  /** Frozen JSON of the report as generated, so later inventory edits do not alter it */
  payloadJson: string;
}

export type TariffVerificationStatus = "verified" | "illustrative" | "custom" | "unverified";

export interface TariffBlock {
  id: string;
  label: string;
  fromUnit: number; // inclusive lower boundary on 30-day cycle (e.g. 0, 31, 61) or 0
  toUnit: number | null; // null = infinity
  ratePerUnit: number;
  fixedCharge: number; // fixed/service charge if highest reached block
}

export interface TariffScheduleBand {
  id: string;
  name: string;
  /** Applies when total prorated consumption is within [minTotalUnits, maxTotalUnits] */
  minTotalUnits: number;
  maxTotalUnits: number | null;
  blocks: TariffBlock[];
}

export interface TariffTaxRule {
  id: string;
  name: string; // e.g., "SSCL (2.5%)", "VAT (18%)"
  ratePercent: number;
  appliesTo: "energy_and_fixed" | "usage_and_service_and_sewerage" | "energy_only";
  enabledByDefault: boolean;
}

export interface TariffTimeOfUseRates {
  peakRate: number; // 18:30 - 22:30
  dayRate: number; // 05:30 - 18:30
  offPeakRate: number; // 22:30 - 05:30
  fixedCharge: number;
}

export interface TariffVersion extends BaseEntity {
  tariffPlanId: string;
  versionLabel: string;
  effectiveDate: string; // YYYY-MM-DD
  expiryDate?: string; // YYYY-MM-DD
  standardBillingDays: number; // 30
  prorationMode: "floor_30_day" | "exact_ratio" | "none";
  prorateFixedCharge: boolean;
  scheduleBands: TariffScheduleBand[];
  touRates?: TariffTimeOfUseRates;
  seweragePercentDefault?: number;
  taxRules: TariffTaxRule[];
  sourceUrl?: string;
  sourceCitation?: string;
  lastVerifiedDate?: string;
  verificationStatus: TariffVerificationStatus;
  notes?: string;
}

export interface TariffPlan extends BaseEntity {
  providerId: string;
  providerName: string;
  utilityType: UtilityType;
  categoryCode: string; // e.g. "D-1", "D-ToU", "NWSDB-DOM"
  name: string;
  currency: CurrencyCode;
  isDefault: boolean;
  isCustom: boolean;
}

export interface Budget extends BaseEntity {
  householdId: string;
  monthKey: string; // YYYY-MM or "default"
  electricityUnitTarget?: number; // kWh
  electricityCostBudget?: number; // LKR
  waterUnitTarget?: number; // m3
  waterCostBudget?: number; // LKR
  combinedCostBudget?: number; // LKR
  monthlySavingsTarget?: number; // LKR
  alertThresholds: number[]; // e.g., [50, 75, 90, 100]
  isRecurringDefault: boolean;
}

export type ConsumptionEventType =
  | "purchased_appliance"
  | "repaired_appliance"
  | "removed_appliance"
  | "guests_visited"
  | "member_change"
  | "increased_ac_usage"
  | "renovation"
  | "water_tank_overflow"
  | "suspected_leak"
  | "leak_repaired"
  | "holiday_vacation"
  | "power_outage"
  | "tariff_changed"
  | "solar_installed"
  | "custom";

export interface ConsumptionEvent extends BaseEntity {
  householdId: string;
  utilityType: UtilityType | "both";
  eventType: ConsumptionEventType;
  title: string;
  startDate: string;
  endDate?: string;
  relatedApplianceId?: string;
  relatedActivityId?: string;
  expectedDirection?: "increase" | "decrease" | "neutral";
  notes?: string;
}

export interface ConsumptionSnapshot extends BaseEntity {
  householdId: string;
  utilityType: UtilityType;
  periodStart: string;
  periodEnd: string;
  billingDays: number;
  estimatedUnits: number;
  estimatedCost: number;
  tariffVersionId?: string;
  itemBreakdown: Array<{
    itemId: string;
    name: string;
    units: number;
    allocatedCost: number;
    sharePercent: number;
  }>;
  assumptionsNote: string;
  finalized: boolean;
}

export interface ForecastRecord extends BaseEntity {
  householdId: string;
  utilityType: UtilityType;
  periodStart: string;
  periodEnd: string;
  method: "meter_based" | "inventory_based" | "historical_average";
  expectedUnits: number;
  lowerUnits: number;
  upperUnits: number;
  expectedCost: number;
  lowerCost: number;
  upperCost: number;
  confidence: "high" | "medium" | "low";
  assumptions: string[];
}

export interface InsightItem extends BaseEntity {
  householdId: string;
  utilityType: UtilityType | "both";
  title: string;
  severity: "info" | "warning" | "critical";
  statusLabel: "confirmed" | "estimated" | "possible";
  confidence: "high" | "medium" | "low";
  supportingData: string;
  reasoning: string;
  possibleCause: string;
  financialImpactLkr?: number;
  recommendedAction: string;
  relatedEntityType?: "appliance" | "water_activity" | "bill" | "meter" | "event";
  relatedEntityId?: string;
  generatedAt: string;
  dismissed?: boolean;
}

export interface AppNotification extends BaseEntity {
  householdId: string;
  title: string;
  message: string;
  category: "budget" | "due_date" | "overdue" | "leak" | "insight" | "sync";
  severity: "info" | "warning" | "critical";
  read: boolean;
  actionRoute?: string;
  triggeredAt: string;
}

export interface SimulationModification {
  targetType: "appliance" | "water_activity";
  targetId: string;
  label: string;
  dailyHoursOverride?: number;
  ratedWattsOverride?: number;
  standbyWattsOverride?: number;
  cyclesPerWeekOverride?: number;
  minutesPerUseOverride?: number;
  flowRateLpmOverride?: number;
  usesPerDayOverride?: number;
  disabled?: boolean;
  replacementCostLkr?: number;
}

export interface SimulationScenario extends BaseEntity {
  householdId: string;
  name: string;
  utilityType: UtilityType | "both";
  description?: string;
  modifications: SimulationModification[];
  estimatedMonthlyUnitsSavedElectricity: number;
  estimatedMonthlyCostSavingsElectricity: number;
  estimatedMonthlyUnitsSavedWater: number;
  estimatedMonthlyCostSavingsWater: number;
  totalInvestmentLkr: number;
  appliedAt?: string;
}

export interface LeakTestRecord extends BaseEntity {
  householdId: string;
  meterId: string;
  startDateTime: string;
  endDateTime: string;
  startReadingM3: number;
  endReadingM3: number;
  durationHours: number;
  litresPerHour: number;
  estimatedMonthlyLossM3: number;
  estimatedMonthlyCostLkr: number;
  confirmedNoIntentionalUse: boolean;
  status: "no_movement" | "minor_movement" | "suspected_leak";
  notes?: string;
}

export interface UserSettings extends BaseEntity {
  theme: ThemeMode;
  currency: CurrencyCode;
  currencySymbol: string;
  language: LocaleCode;
  timezone: string;
  enableBrowserNotifications: boolean;
  includeElectricitySsclByDefault: boolean;
  includeWaterVatByDefault: boolean;
  defaultSeweragePercent: number;
  lastSyncedAt?: string;
}

export interface ExportBundle {
  schemaVersion: number;
  exportedAt: string;
  appVersion: string;
  data: {
    userProfiles: UserProfile[];
    userSettings: UserSettings[];
    households: Household[];
    householdMembers: HouseholdMember[];
    utilityProviders: UtilityProvider[];
    utilityAccounts: UtilityAccount[];
    rooms: Room[];
    meters: Meter[];
    meterReadings: MeterReading[];
    meterReplacements: MeterReplacementEvent[];
    bills: Bill[];
    billAttachments: BillAttachment[];
    payments: Payment[];
    appliances: Appliance[];
    applianceHistory: ApplianceHistory[];
    waterActivities: WaterActivity[];
    waterActivityHistory: WaterActivityHistory[];
    tariffPlans: TariffPlan[];
    tariffVersions: TariffVersion[];
    budgets: Budget[];
    consumptionEvents: ConsumptionEvent[];
    consumptionSnapshots: ConsumptionSnapshot[];
    simulationScenarios: SimulationScenario[];
    leakTests: LeakTestRecord[];
    notifications: AppNotification[];
    applianceUsageLogs?: ApplianceUsageLog[];
    applianceMeasurements?: ApplianceMeasurement[];
    waterActivityLogs?: WaterActivityLog[];
    waterFlowMeasurements?: WaterFlowMeasurement[];
    investigationReports?: InvestigationReportRecord[];
  };
}
