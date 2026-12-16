import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/database/db";
import { useAppStore } from "@/store/useAppStore";
import { calculateInventoryConsumptionSummary } from "@/engines/electricityConsumption";
import { calculateElectricityBill, calculateElectricitySavingsDelta } from "@/engines/electricityTariff";
import { calculateWaterInventorySummary } from "@/engines/waterConsumption";
import { calculateWaterBill } from "@/engines/waterTariff";
import { generateUtilityForecast } from "@/engines/forecasting";
import { evaluateUtilityBudget } from "@/engines/budget";
import { reconcileConsumption } from "@/engines/reconciliation";
import { generateSmartInsights } from "@/engines/insights";
import { getCurrentBillingWindow, todayIso } from "@/utils/dates";
import { calculateHouseholdElectricity, identifyPeakBand } from "@/engines/applianceEnergy";
import { calculateHouseholdWater } from "@/engines/waterUsage";
import { investigateElectricityBill, investigateWaterBill } from "@/engines/billInvestigation";
import {
  assessApplianceInputs,
  assessWaterActivityInputs,
  rankIssues,
  summarizeSourceQuality
} from "@/engines/dataQuality";

export function useHouseholdData() {
  const { activeHouseholdId } = useAppStore();

  const raw = useLiveQuery(async () => {
    const [
      userProfiles,
      userSettings,
      households,
      utilityProviders,
      tariffPlans,
      tariffVersions
    ] = await Promise.all([
      db.userProfiles.toArray(),
      db.userSettings.toArray(),
      db.households.toArray(),
      db.utilityProviders.toArray(),
      db.tariffPlans.toArray(),
      db.tariffVersions.toArray()
    ]);

    const selectedHousehold =
      households.find((h) => h.id === activeHouseholdId) ?? households[0] ?? null;

    if (!selectedHousehold) {
      return {
        userProfile: userProfiles[0] ?? null,
        userSettings: userSettings[0] ?? null,
        households,
        household: null,
        members: [],
        rooms: [],
        accounts: [],
        meters: [],
        meterReadings: [],
        meterReplacements: [],
        bills: [],
        attachments: [],
        payments: [],
        appliances: [],
        applianceHistory: [],
        waterActivities: [],
        waterActivityHistory: [],
        budgets: [],
        events: [],
        snapshots: [],
        scenarios: [],
        leakTests: [],
        notifications: [],
        applianceUsageLogs: [],
        applianceMeasurements: [],
        waterActivityLogs: [],
        waterFlowMeasurements: [],
        investigationReports: [],
        utilityProviders,
        tariffPlans,
        tariffVersions
      };
    }

    const hid = selectedHousehold.id;
    const [
      members,
      rooms,
      accounts,
      meters,
      meterReadings,
      meterReplacements,
      bills,
      attachments,
      payments,
      appliances,
      applianceHistory,
      waterActivities,
      waterActivityHistory,
      budgets,
      events,
      snapshots,
      scenarios,
      leakTests,
      notifications,
      applianceUsageLogs,
      applianceMeasurements,
      waterActivityLogs,
      waterFlowMeasurements,
      investigationReports
    ] = await Promise.all([
      db.householdMembers.where("householdId").equals(hid).toArray(),
      db.rooms.where("householdId").equals(hid).toArray(),
      db.utilityAccounts.where("householdId").equals(hid).toArray(),
      db.meters.where("householdId").equals(hid).toArray(),
      db.meterReadings.where("householdId").equals(hid).toArray(),
      db.meterReplacements.where("householdId").equals(hid).toArray(),
      db.bills.where("householdId").equals(hid).toArray(),
      db.billAttachments.where("householdId").equals(hid).toArray(),
      db.payments.where("householdId").equals(hid).toArray(),
      db.appliances.where("householdId").equals(hid).toArray(),
      db.applianceHistory.where("householdId").equals(hid).toArray(),
      db.waterActivities.where("householdId").equals(hid).toArray(),
      db.waterActivityHistory.where("householdId").equals(hid).toArray(),
      db.budgets.where("householdId").equals(hid).toArray(),
      db.consumptionEvents.where("householdId").equals(hid).toArray(),
      db.consumptionSnapshots.where("householdId").equals(hid).toArray(),
      db.simulationScenarios.where("householdId").equals(hid).toArray(),
      db.leakTests.where("householdId").equals(hid).toArray(),
      db.notifications.where("householdId").equals(hid).toArray(),
      db.applianceUsageLogs.where("householdId").equals(hid).toArray(),
      db.applianceMeasurements.where("householdId").equals(hid).toArray(),
      db.waterActivityLogs.where("householdId").equals(hid).toArray(),
      db.waterFlowMeasurements.where("householdId").equals(hid).toArray(),
      db.investigationReports.where("householdId").equals(hid).toArray()
    ]);

    return {
      userProfile: userProfiles[0] ?? null,
      userSettings: userSettings[0] ?? null,
      households,
      household: selectedHousehold,
      members,
      rooms,
      accounts,
      meters,
      meterReadings,
      meterReplacements,
      bills,
      attachments,
      payments,
      appliances,
      applianceHistory,
      waterActivities,
      waterActivityHistory,
      budgets,
      events,
      snapshots,
      scenarios,
      leakTests,
      notifications,
      applianceUsageLogs,
      applianceMeasurements,
      waterActivityLogs,
      waterFlowMeasurements,
      investigationReports,
      utilityProviders,
      tariffPlans,
      tariffVersions
    };
  }, [activeHouseholdId]);

  const derived = useMemo(() => {
    if (!raw || !raw.household) {
      return null;
    }

    const hh = raw.household;
    const settings = raw.userSettings;
    const includeElecTax = settings?.includeElectricitySsclByDefault ?? true;
    const includeWaterVat = settings?.includeWaterVatByDefault ?? true;
    const seweragePct = settings?.defaultSeweragePercent ?? 0;

    const elecAccount = raw.accounts.find((a) => a.utilityType === "electricity" && a.isActive) ?? raw.accounts.find((a) => a.utilityType === "electricity");
    const waterAccount = raw.accounts.find((a) => a.utilityType === "water" && a.isActive) ?? raw.accounts.find((a) => a.utilityType === "water");

    const elecTariffPlanId = elecAccount?.tariffPlanId ?? "plan_ceb_domestic";
    const waterTariffPlanId = waterAccount?.tariffPlanId ?? "plan_nwsdb_domestic";

    const currentWindow = getCurrentBillingWindow(hh.billingCycleStartDay, todayIso(hh.timezone));

    const electricityBills = [...raw.bills]
      .filter((b) => b.utilityType === "electricity")
      .sort((a, b) => b.billingEndDate.localeCompare(a.billingEndDate));
    const waterBills = [...raw.bills]
      .filter((b) => b.utilityType === "water")
      .sort((a, b) => b.billingEndDate.localeCompare(a.billingEndDate));

    const activeAppliances = raw.appliances.filter((a) => a.isActive);
    const activeWaterActivities = raw.waterActivities.filter((a) => a.isActive);

    // Precompute inventory totals first so energy cost can be allocated accurately
    const preElecSum = calculateInventoryConsumptionSummary(
      activeAppliances,
      raw.rooms,
      currentWindow.startDate,
      currentWindow.endDate,
      0
    );
    const invElecBill = calculateElectricityBill({
      units: preElecSum.totalPeriodKwh,
      billingDays: currentWindow.billingDays,
      startDate: currentWindow.startDate,
      endDate: currentWindow.endDate,
      versions: raw.tariffVersions,
      tariffPlanId: elecTariffPlanId,
      includeTaxes: includeElecTax
    });

    const electricitySummary = calculateInventoryConsumptionSummary(
      activeAppliances,
      raw.rooms,
      currentWindow.startDate,
      currentWindow.endDate,
      invElecBill.energyCharge,
      undefined,
      (baseline, saved) =>
        calculateElectricitySavingsDelta({
          baselineUnits: baseline,
          savedUnits: saved,
          billingDays: currentWindow.billingDays,
          startDate: currentWindow.startDate,
          endDate: currentWindow.endDate,
          versions: raw.tariffVersions,
          tariffPlanId: elecTariffPlanId,
          includeTaxes: includeElecTax
        }).billSavingsLkr
    );

    const preWaterSum = calculateWaterInventorySummary(
      activeWaterActivities,
      raw.rooms,
      hh.occupantsCount,
      currentWindow.startDate,
      currentWindow.endDate,
      0
    );
    const invWaterBill = calculateWaterBill({
      unitsM3: preWaterSum.totalCubicMetres,
      billingDays: currentWindow.billingDays,
      startDate: currentWindow.startDate,
      endDate: currentWindow.endDate,
      versions: raw.tariffVersions,
      tariffPlanId: waterTariffPlanId,
      includeVat: includeWaterVat,
      seweragePercent: waterAccount?.hasSewerageConnection ? seweragePct : 0
    });

    const waterSummary = calculateWaterInventorySummary(
      activeWaterActivities,
      raw.rooms,
      hh.occupantsCount,
      currentWindow.startDate,
      currentWindow.endDate,
      invWaterBill.usageCharge
    );

    const elecReadings = raw.meterReadings.filter((r) => r.utilityType === "electricity");
    const waterReadings = raw.meterReadings.filter((r) => r.utilityType === "water");

    const electricityForecast = generateUtilityForecast({
      utilityType: "electricity",
      periodStart: currentWindow.startDate,
      periodEnd: currentWindow.endDate,
      billingDays: currentWindow.billingDays,
      elapsedDays: currentWindow.elapsedDays,
      remainingDays: currentWindow.remainingDays,
      readings: elecReadings,
      replacements: raw.meterReplacements,
      inventoryPeriodUnits: electricitySummary.totalPeriodKwh,
      historicalBills: electricityBills,
      tariffVersions: raw.tariffVersions,
      tariffPlanId: elecTariffPlanId,
      includeTaxes: includeElecTax
    });

    const waterForecast = generateUtilityForecast({
      utilityType: "water",
      periodStart: currentWindow.startDate,
      periodEnd: currentWindow.endDate,
      billingDays: currentWindow.billingDays,
      elapsedDays: currentWindow.elapsedDays,
      remainingDays: currentWindow.remainingDays,
      readings: waterReadings,
      replacements: raw.meterReplacements,
      inventoryPeriodUnits: waterSummary.totalCubicMetres,
      historicalBills: waterBills,
      tariffVersions: raw.tariffVersions,
      tariffPlanId: waterTariffPlanId,
      includeTaxes: includeWaterVat,
      seweragePercent: waterAccount?.hasSewerageConnection ? seweragePct : 0
    });

    const monthKey = currentWindow.startDate.slice(0, 7);
    const activeBudget =
      raw.budgets.find((b) => b.monthKey === monthKey) ??
      raw.budgets.find((b) => b.isRecurringDefault) ??
      raw.budgets[0];

    const elecToDateCost = calculateElectricityBill({
      units: electricityForecast.observedUnitsToDate,
      billingDays: currentWindow.billingDays,
      startDate: currentWindow.startDate,
      endDate: currentWindow.endDate,
      versions: raw.tariffVersions,
      tariffPlanId: elecTariffPlanId,
      includeTaxes: includeElecTax
    }).totalBill;

    const waterToDateCost = calculateWaterBill({
      unitsM3: waterForecast.observedUnitsToDate,
      billingDays: currentWindow.billingDays,
      startDate: currentWindow.startDate,
      endDate: currentWindow.endDate,
      versions: raw.tariffVersions,
      tariffPlanId: waterTariffPlanId,
      includeVat: includeWaterVat,
      seweragePercent: waterAccount?.hasSewerageConnection ? seweragePct : 0
    }).totalBill;

    const electricityBudgetEval = evaluateUtilityBudget({
      utilityType: "electricity",
      budget: activeBudget,
      consumedUnitsToDate: electricityForecast.observedUnitsToDate,
      projectedFinalUnits: electricityForecast.expectedFinalUnits,
      estimatedCostToDate: elecToDateCost,
      projectedFinalCost: electricityForecast.expectedFinalBillLkr,
      remainingDays: currentWindow.remainingDays,
      billingDays: currentWindow.billingDays,
      startDate: currentWindow.startDate,
      endDate: currentWindow.endDate,
      tariffVersions: raw.tariffVersions,
      tariffPlanId: elecTariffPlanId,
      includeTaxes: includeElecTax
    });

    const waterBudgetEval = evaluateUtilityBudget({
      utilityType: "water",
      budget: activeBudget,
      consumedUnitsToDate: waterForecast.observedUnitsToDate,
      projectedFinalUnits: waterForecast.expectedFinalUnits,
      estimatedCostToDate: waterToDateCost,
      projectedFinalCost: waterForecast.expectedFinalBillLkr,
      remainingDays: currentWindow.remainingDays,
      billingDays: currentWindow.billingDays,
      startDate: currentWindow.startDate,
      endDate: currentWindow.endDate,
      tariffVersions: raw.tariffVersions,
      tariffPlanId: waterTariffPlanId,
      includeTaxes: includeWaterVat,
      seweragePercent: waterAccount?.hasSewerageConnection ? seweragePct : 0
    });

    // Reconciliation against latest official bill (exact same window)
    const latestElecBill = electricityBills[0];
    const latestElecInv = latestElecBill
      ? calculateInventoryConsumptionSummary(
          activeAppliances,
          raw.rooms,
          latestElecBill.billingStartDate,
          latestElecBill.billingEndDate,
          latestElecBill.energyOrUsageCharge
        )
      : electricitySummary;
    const electricityReconciliation = reconcileConsumption({
      utilityType: "electricity",
      periodStart: latestElecBill?.billingStartDate ?? currentWindow.startDate,
      periodEnd: latestElecBill?.billingEndDate ?? currentWindow.endDate,
      actualUnits: latestElecBill?.consumedUnits ?? 0,
      estimatedUnits: latestElecInv.totalPeriodKwh,
      hasOfficialActual: Boolean(latestElecBill),
      measuredItemShare:
        activeAppliances.length > 0
          ? activeAppliances.filter(
              (a) =>
                a.calculationMode === "measured_average" ||
                a.calculationMode === "measured_daily" ||
                a.calculationMode === "annual_label"
            ).length / activeAppliances.length
          : 0
    });

    const latestWaterBill = waterBills[0];
    const latestWaterInv = latestWaterBill
      ? calculateWaterInventorySummary(
          activeWaterActivities,
          raw.rooms,
          hh.occupantsCount,
          latestWaterBill.billingStartDate,
          latestWaterBill.billingEndDate,
          latestWaterBill.energyOrUsageCharge
        )
      : waterSummary;
    const waterReconciliation = reconcileConsumption({
      utilityType: "water",
      periodStart: latestWaterBill?.billingStartDate ?? currentWindow.startDate,
      periodEnd: latestWaterBill?.billingEndDate ?? currentWindow.endDate,
      actualUnits: latestWaterBill?.consumedUnits ?? 0,
      estimatedUnits: latestWaterInv.totalCubicMetres,
      hasOfficialActual: Boolean(latestWaterBill)
    });

    const insights = generateSmartInsights({
      householdId: hh.id,
      electricityBills,
      waterBills,
      appliances: raw.appliances,
      waterActivities: raw.waterActivities,
      events: raw.events,
      electricityTariffVersions: raw.tariffVersions,
      electricityTariffPlanId: elecTariffPlanId,
      waterTariffVersions: raw.tariffVersions,
      waterTariffPlanId: waterTariffPlanId,
      occupantsCount: hh.occupantsCount
    });

    // ---- Consumption investigation (history- and log-aware) ----
    const currentElectricity = calculateHouseholdElectricity({
      appliances: raw.appliances,
      rooms: raw.rooms,
      periodStart: currentWindow.startDate,
      periodEnd: currentWindow.endDate,
      history: raw.applianceHistory,
      logs: raw.applianceUsageLogs,
      energyChargeToAllocate: invElecBill.energyCharge,
      marginalSavingsFn: (baseline, saved) =>
        calculateElectricitySavingsDelta({
          baselineUnits: Math.max(baseline, electricityForecast.expectedFinalUnits),
          savedUnits: saved,
          billingDays: currentWindow.billingDays,
          startDate: currentWindow.startDate,
          endDate: currentWindow.endDate,
          versions: raw.tariffVersions,
          tariffPlanId: elecTariffPlanId,
          includeTaxes: includeElecTax
        }).billSavingsLkr
    });
    const currentWater = calculateHouseholdWater({
      activities: raw.waterActivities,
      rooms: raw.rooms,
      members: raw.members,
      occupantsCount: hh.occupantsCount,
      periodStart: currentWindow.startDate,
      periodEnd: currentWindow.endDate,
      history: raw.waterActivityHistory,
      logs: raw.waterActivityLogs,
      usageChargeToAllocate: invWaterBill.usageCharge
    });
    const peakBand = identifyPeakBand(currentElectricity);

    const latestElectricityInvestigation = latestElecBill
      ? investigateElectricityBill({
          bill: latestElecBill,
          previousBill: electricityBills[1],
          appliances: raw.appliances,
          history: raw.applianceHistory,
          logs: raw.applianceUsageLogs,
          rooms: raw.rooms,
          events: raw.events,
          tariffVersions: raw.tariffVersions,
          tariffPlanId: elecTariffPlanId,
          includeTaxes: includeElecTax
        })
      : null;
    const latestWaterInvestigation = latestWaterBill
      ? investigateWaterBill({
          bill: latestWaterBill,
          previousBill: waterBills[1],
          activities: raw.waterActivities,
          history: raw.waterActivityHistory,
          logs: raw.waterActivityLogs,
          rooms: raw.rooms,
          members: raw.members,
          occupantsCount: hh.occupantsCount,
          events: raw.events,
          tariffVersions: raw.tariffVersions,
          tariffPlanId: waterTariffPlanId,
          includeVat: includeWaterVat,
          seweragePercent: waterAccount?.hasSewerageConnection ? seweragePct : 0
        })
      : null;

    const applianceIssues = rankIssues(raw.appliances.flatMap(assessApplianceInputs));
    const waterIssues = rankIssues(raw.waterActivities.flatMap(assessWaterActivityInputs));
    const highAppIds = new Set(applianceIssues.filter((i) => i.severity === "high").map((i) => i.entityId));
    const highWaterIds = new Set(waterIssues.filter((i) => i.severity === "high").map((i) => i.entityId));
    const electricityQuality = summarizeSourceQuality(
      currentElectricity.sourceBreakdown,
      activeAppliances.length,
      activeAppliances.filter((a) => highAppIds.has(a.id)).length
    );
    const waterQuality = summarizeSourceQuality(
      currentWater.sourceBreakdown,
      activeWaterActivities.length,
      activeWaterActivities.filter((a) => highWaterIds.has(a.id)).length
    );

    const unpaidBills = raw.bills
      .filter((b) => b.paymentStatus !== "paid" && b.totalPayable > b.paidAmount)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    const totalOutstandingLkr = unpaidBills.reduce(
      (sum, b) => sum + Math.max(0, b.totalPayable - b.paidAmount),
      0
    );

    return {
      currentWindow,
      elecAccount,
      waterAccount,
      elecTariffPlanId,
      waterTariffPlanId,
      electricityBills,
      waterBills,
      electricitySummary,
      waterSummary,
      electricityForecast,
      waterForecast,
      activeBudget,
      electricityBudgetEval,
      waterBudgetEval,
      electricityReconciliation,
      waterReconciliation,
      insights,
      unpaidBills,
      totalOutstandingLkr,
      invElecBill,
      invWaterBill,
      includeElecTax,
      includeWaterVat,
      seweragePct: waterAccount?.hasSewerageConnection ? seweragePct : 0,
      currentElectricity,
      currentWater,
      peakBand,
      latestElectricityInvestigation,
      latestWaterInvestigation,
      applianceIssues,
      waterIssues,
      electricityQuality,
      waterQuality
    };
  }, [raw]);

  return {
    loading: raw === undefined,
    ...(raw ?? {
      userProfile: null,
      userSettings: null,
      households: [],
      household: null,
      members: [],
      rooms: [],
      accounts: [],
      meters: [],
      meterReadings: [],
      meterReplacements: [],
      bills: [],
      attachments: [],
      payments: [],
      appliances: [],
      applianceHistory: [],
      waterActivities: [],
      waterActivityHistory: [],
      budgets: [],
      events: [],
      snapshots: [],
      scenarios: [],
      leakTests: [],
      notifications: [],
      applianceUsageLogs: [],
      applianceMeasurements: [],
      waterActivityLogs: [],
      waterFlowMeasurements: [],
      investigationReports: [],
      utilityProviders: [],
      tariffPlans: [],
      tariffVersions: []
    }),
    derived
  };
}
