import Dexie, { type Table } from "dexie";
import {
  Appliance,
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

  constructor(dbName = "UtilitySenseDB") {
    super(dbName);
    this.version(1).stores({
      userProfiles: "id, onboardingCompleted",
      userSettings: "id",
      households: "id, name, isDemo",
      householdMembers: "id, householdId, active, isDemo",
      utilityProviders: "id, utilityType, code",
      utilityAccounts: "id, householdId, utilityType, providerId, isDemo",
      rooms: "id, householdId, category, isDemo",
      meters: "id, householdId, utilityAccountId, utilityType, isActive, isDemo",
      meterReadings: "id, householdId, meterId, utilityType, readingDateTime, isDemo",
      meterReplacements: "id, householdId, meterId, replacementDate, isDemo",
      bills: "id, householdId, utilityAccountId, utilityType, billingStartDate, billingEndDate, dueDate, paymentStatus, isDemo",
      billAttachments: "id, householdId, linkedEntityType, linkedEntityId, isDemo",
      payments: "id, householdId, billId, utilityType, paymentDate, isDemo",
      appliances: "id, householdId, roomId, category, isActive, isDemo",
      applianceHistory: "id, householdId, applianceId, effectiveFrom, isDemo",
      waterActivities: "id, householdId, roomId, category, isActive, isDemo",
      waterActivityHistory: "id, householdId, waterActivityId, effectiveFrom, isDemo",
      tariffPlans: "id, providerId, utilityType, isDefault",
      tariffVersions: "id, tariffPlanId, effectiveDate, verificationStatus",
      budgets: "id, householdId, monthKey, isDemo",
      consumptionEvents: "id, householdId, utilityType, startDate, isDemo",
      consumptionSnapshots: "id, householdId, utilityType, periodStart, periodEnd, isDemo",
      simulationScenarios: "id, householdId, utilityType, isDemo",
      leakTests: "id, householdId, meterId, startDateTime, isDemo",
      notifications: "id, householdId, read, category, triggeredAt, isDemo"
    });
  }
}

export const db = new UtilitySenseDB();
