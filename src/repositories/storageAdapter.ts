import { db, UtilitySenseDB } from "@/database/db";
import { ExportBundle } from "@/types/models";
import { nowIso } from "@/utils/dates";

export const SCHEMA_VERSION = 1;
export const APP_VERSION = "1.0.0";

/**
 * Storage abstraction layer so local IndexedDB (Dexie) and optional cloud sync
 * can share the exact same domain data contract without touching business logic.
 */
export interface IStorageRepository {
  exportFullBundle(): Promise<ExportBundle>;
  importBundle(bundle: ExportBundle, mode: "replace" | "merge"): Promise<{ importedRecords: number }>;
  clearAllHouseholdData(): Promise<void>;
}

export class DexieStorageRepository implements IStorageRepository {
  constructor(private readonly database: UtilitySenseDB = db) {}

  async exportFullBundle(): Promise<ExportBundle> {
    const [
      userProfiles,
      userSettings,
      households,
      householdMembers,
      utilityProviders,
      utilityAccounts,
      rooms,
      meters,
      meterReadings,
      meterReplacements,
      bills,
      billAttachments,
      payments,
      appliances,
      applianceHistory,
      waterActivities,
      waterActivityHistory,
      tariffPlans,
      tariffVersions,
      budgets,
      consumptionEvents,
      consumptionSnapshots,
      simulationScenarios,
      leakTests,
      notifications,
      applianceUsageLogs,
      applianceMeasurements,
      waterActivityLogs,
      waterFlowMeasurements,
      investigationReports
    ] = await Promise.all([
      this.database.userProfiles.toArray(),
      this.database.userSettings.toArray(),
      this.database.households.toArray(),
      this.database.householdMembers.toArray(),
      this.database.utilityProviders.toArray(),
      this.database.utilityAccounts.toArray(),
      this.database.rooms.toArray(),
      this.database.meters.toArray(),
      this.database.meterReadings.toArray(),
      this.database.meterReplacements.toArray(),
      this.database.bills.toArray(),
      this.database.billAttachments.toArray(),
      this.database.payments.toArray(),
      this.database.appliances.toArray(),
      this.database.applianceHistory.toArray(),
      this.database.waterActivities.toArray(),
      this.database.waterActivityHistory.toArray(),
      this.database.tariffPlans.toArray(),
      this.database.tariffVersions.toArray(),
      this.database.budgets.toArray(),
      this.database.consumptionEvents.toArray(),
      this.database.consumptionSnapshots.toArray(),
      this.database.simulationScenarios.toArray(),
      this.database.leakTests.toArray(),
      this.database.notifications.toArray(),
      this.database.applianceUsageLogs.toArray(),
      this.database.applianceMeasurements.toArray(),
      this.database.waterActivityLogs.toArray(),
      this.database.waterFlowMeasurements.toArray(),
      this.database.investigationReports.toArray()
    ]);

    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: nowIso(),
      appVersion: APP_VERSION,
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
        meterReplacements,
        bills,
        billAttachments,
        payments,
        appliances,
        applianceHistory,
        waterActivities,
        waterActivityHistory,
        tariffPlans,
        tariffVersions,
        budgets,
        consumptionEvents,
        consumptionSnapshots,
        simulationScenarios,
        leakTests,
        notifications,
        applianceUsageLogs,
        applianceMeasurements,
        waterActivityLogs,
        waterFlowMeasurements,
        investigationReports
      }
    };
  }

  async importBundle(
    bundle: ExportBundle,
    mode: "replace" | "merge" = "replace"
  ): Promise<{ importedRecords: number }> {
    if (!bundle || typeof bundle !== "object" || !bundle.data) {
      throw new Error("Invalid backup file format.");
    }
    if (typeof bundle.schemaVersion !== "number" || bundle.schemaVersion > SCHEMA_VERSION) {
      throw new Error(`Unsupported schema version: ${String(bundle.schemaVersion)}`);
    }

    const d = bundle.data;
    const allTables = [
      this.database.userProfiles,
      this.database.userSettings,
      this.database.households,
      this.database.householdMembers,
      this.database.utilityProviders,
      this.database.utilityAccounts,
      this.database.rooms,
      this.database.meters,
      this.database.meterReadings,
      this.database.meterReplacements,
      this.database.bills,
      this.database.billAttachments,
      this.database.payments,
      this.database.appliances,
      this.database.applianceHistory,
      this.database.waterActivities,
      this.database.waterActivityHistory,
      this.database.tariffPlans,
      this.database.tariffVersions,
      this.database.budgets,
      this.database.consumptionEvents,
      this.database.consumptionSnapshots,
      this.database.simulationScenarios,
      this.database.leakTests,
      this.database.notifications,
      this.database.applianceUsageLogs,
      this.database.applianceMeasurements,
      this.database.waterActivityLogs,
      this.database.waterFlowMeasurements,
      this.database.investigationReports
    ];

    let importedRecords = 0;

    await this.database.transaction("rw", allTables, async () => {
      if (mode === "replace") {
        await Promise.all(allTables.map((table) => table.clear()));
      }

      const entries: Array<[typeof allTables[number], unknown[] | undefined]> = [
        [this.database.userProfiles, d.userProfiles],
        [this.database.userSettings, d.userSettings],
        [this.database.households, d.households],
        [this.database.householdMembers, d.householdMembers],
        [this.database.utilityProviders, d.utilityProviders],
        [this.database.utilityAccounts, d.utilityAccounts],
        [this.database.rooms, d.rooms],
        [this.database.meters, d.meters],
        [this.database.meterReadings, d.meterReadings],
        [this.database.meterReplacements, d.meterReplacements],
        [this.database.bills, d.bills],
        [this.database.billAttachments, d.billAttachments],
        [this.database.payments, d.payments],
        [this.database.appliances, d.appliances],
        [this.database.applianceHistory, d.applianceHistory],
        [this.database.waterActivities, d.waterActivities],
        [this.database.waterActivityHistory, d.waterActivityHistory],
        [this.database.tariffPlans, d.tariffPlans],
        [this.database.tariffVersions, d.tariffVersions],
        [this.database.budgets, d.budgets],
        [this.database.consumptionEvents, d.consumptionEvents],
        [this.database.consumptionSnapshots, d.consumptionSnapshots],
        [this.database.simulationScenarios, d.simulationScenarios],
        [this.database.leakTests, d.leakTests],
        [this.database.notifications, d.notifications],
        [this.database.applianceUsageLogs, d.applianceUsageLogs],
        [this.database.applianceMeasurements, d.applianceMeasurements],
        [this.database.waterActivityLogs, d.waterActivityLogs],
        [this.database.waterFlowMeasurements, d.waterFlowMeasurements],
        [this.database.investigationReports, d.investigationReports]
      ];

      for (const [table, rows] of entries) {
        if (Array.isArray(rows) && rows.length > 0) {
          await (table as any).bulkPut(rows);
          importedRecords += rows.length;
        }
      }
    });

    return { importedRecords };
  }

  async clearAllHouseholdData(): Promise<void> {
    const tablesToWipe = [
      this.database.households,
      this.database.householdMembers,
      this.database.utilityAccounts,
      this.database.rooms,
      this.database.meters,
      this.database.meterReadings,
      this.database.meterReplacements,
      this.database.bills,
      this.database.billAttachments,
      this.database.payments,
      this.database.appliances,
      this.database.applianceHistory,
      this.database.waterActivities,
      this.database.waterActivityHistory,
      this.database.budgets,
      this.database.consumptionEvents,
      this.database.consumptionSnapshots,
      this.database.simulationScenarios,
      this.database.leakTests,
      this.database.notifications,
      this.database.applianceUsageLogs,
      this.database.applianceMeasurements,
      this.database.waterActivityLogs,
      this.database.waterFlowMeasurements,
      this.database.investigationReports
    ];

    await this.database.transaction("rw", tablesToWipe, async () => {
      await Promise.all(tablesToWipe.map((t) => t.clear()));
    });
  }
}

export const storageRepository = new DexieStorageRepository(db);
