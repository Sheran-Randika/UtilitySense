import Dexie, { type Table } from "dexie";
import {
  Appliance,
  ApplianceMeasurement,
  ApplianceUsageLog,
  InvestigationReportRecord,
  WaterActivityLog,
  WaterFlowMeasurement,
  ApplianceHistory,
  AppNotification,
  Bill,
  BillAttachment,
  Budget,
  ConsumptionEvent,
  ConsumptionSnapshot,
  Household,
  HouseholdMember,
  LeakTestRecord,
  Meter,
  MeterReading,
  MeterReplacementEvent,
  Payment,
  Room,
  SimulationScenario,
  TariffPlan,
  TariffVersion,
  UserProfile,
  UserSettings,
  UtilityAccount,
  UtilityProvider,
  WaterActivity,
  WaterActivityHistory
} from "@/types/models";

export class UtilitySenseDB extends Dexie {
  userProfiles!: Table<UserProfile, string>;
  userSettings!: Table<UserSettings, string>;
  households!: Table<Household, string>;
  householdMembers!: Table<HouseholdMember, string>;
  utilityProviders!: Table<UtilityProvider, string>;
  utilityAccounts!: Table<UtilityAccount, string>;
  rooms!: Table<Room, string>;
  meters!: Table<Meter, string>;
  meterReadings!: Table<MeterReading, string>;
  meterReplacements!: Table<MeterReplacementEvent, string>;
  bills!: Table<Bill, string>;
  billAttachments!: Table<BillAttachment, string>;
  payments!: Table<Payment, string>;
  appliances!: Table<Appliance, string>;
  applianceHistory!: Table<ApplianceHistory, string>;
  waterActivities!: Table<WaterActivity, string>;
  waterActivityHistory!: Table<WaterActivityHistory, string>;
  tariffPlans!: Table<TariffPlan, string>;
  tariffVersions!: Table<TariffVersion, string>;
  budgets!: Table<Budget, string>;
  consumptionEvents!: Table<ConsumptionEvent, string>;
  consumptionSnapshots!: Table<ConsumptionSnapshot, string>;
  simulationScenarios!: Table<SimulationScenario, string>;
  leakTests!: Table<LeakTestRecord, string>;
  notifications!: Table<AppNotification, string>;
  applianceUsageLogs!: Table<ApplianceUsageLog, string>;
  applianceMeasurements!: Table<ApplianceMeasurement, string>;
  waterActivityLogs!: Table<WaterActivityLog, string>;
  waterFlowMeasurements!: Table<WaterFlowMeasurement, string>;
  investigationReports!: Table<InvestigationReportRecord, string>;

  constructor(dbName = "UtilitySenseDB") {
    super(dbName);
    this.version(2).stores({
      userProfiles: "id, onboardingCompleted",
      userSettings: "id",
      households: "id, name",
      householdMembers: "id, householdId, active",
      utilityProviders: "id, utilityType, code",
      utilityAccounts: "id, householdId, utilityType, providerId",
      rooms: "id, householdId, category",
      meters: "id, householdId, utilityAccountId, utilityType, isActive",
      meterReadings: "id, householdId, meterId, utilityType, readingDateTime",
      meterReplacements: "id, householdId, meterId, replacementDate",
      bills: "id, householdId, utilityAccountId, utilityType, billingStartDate, billingEndDate, dueDate, paymentStatus",
      billAttachments: "id, householdId, linkedEntityType, linkedEntityId",
      payments: "id, householdId, billId, utilityType, paymentDate",
      appliances: "id, householdId, roomId, category, isActive",
      applianceHistory: "id, householdId, applianceId, effectiveFrom",
      waterActivities: "id, householdId, roomId, category, isActive",
      waterActivityHistory: "id, householdId, waterActivityId, effectiveFrom",
      tariffPlans: "id, providerId, utilityType, isDefault",
      tariffVersions: "id, tariffPlanId, effectiveDate, verificationStatus",
      budgets: "id, householdId, monthKey",
      consumptionEvents: "id, householdId, utilityType, startDate",
      consumptionSnapshots: "id, householdId, utilityType, periodStart, periodEnd",
      simulationScenarios: "id, householdId, utilityType",
      leakTests: "id, householdId, meterId, startDateTime",
      notifications: "id, householdId, read, category, triggeredAt"
    });
    // v3: consumption-investigation entities (usage logs, measurements, flow tests, saved reports)
    this.version(3).stores({
      applianceUsageLogs: "id, householdId, applianceId, date",
      applianceMeasurements: "id, householdId, applianceId, measuredAt",
      waterActivityLogs: "id, householdId, activityId, date",
      waterFlowMeasurements: "id, householdId, activityId, measuredAt",
      investigationReports: "id, householdId, utilityType, billId, createdAt"
    });
  }
}

export const db = new UtilitySenseDB();
