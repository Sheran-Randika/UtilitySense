"use client";

import React from "react";
import { Sliders, Save, Check, Trash2, Sparkles } from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import {
  applyModificationsToAppliances,
  applyModificationsToWaterActivities,
  runCombinedWhatIfSimulation,
} from "@/engines/simulation";
import {
  PageHeader,
  EmptyState,
  ConfirmDialog,
  notify,
} from "@/components/shared/CommonUI";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/controls";
import { SimulationModification, SimulationScenario } from "@/types/models";
import { formatCurrency, formatNumber, generateId } from "@/utils/formatters";
import { nowIso } from "@/utils/dates";

export function SimulatorPage() {
  const {
    household,
    appliances,
    waterActivities,
    scenarios,
    tariffVersions,
    userSettings,
    derived,
  } = useHouseholdData();

  const [scenarioName, setScenarioName] = React.useState(
    "Evening Energy & Water Trim",
  );
  const [modifications, setModifications] = React.useState<
    SimulationModification[]
  >([]);
  const [applyTarget, setApplyTarget] = React.useState<
    SimulationModification[] | null
  >(null);

  if (!household || !derived) {
    return (
      <EmptyState
        icon={<Sliders className="h-8 w-8" />}
        title="No inventory to simulate"
        description="Set up a household and add appliances or water activities to run non-destructive What-If savings scenarios."
      />
    );
  }

  const currency = household.currency;
  const { currentWindow, elecTariffPlanId, waterTariffPlanId, waterAccount } =
    derived;
  const activeApps = appliances.filter((a) => a.isActive);
  const activeWater = waterActivities.filter((w) => w.isActive);

  const result = runCombinedWhatIfSimulation({
    appliances: activeApps,
    waterActivities: activeWater,
    modifications,
    occupantsCount: household.occupantsCount,
    periodStart: currentWindow.startDate,
    periodEnd: currentWindow.endDate,
    electricityTariffVersions: tariffVersions,
    electricityTariffPlanId: elecTariffPlanId,
    waterTariffVersions: tariffVersions,
    waterTariffPlanId: waterTariffPlanId,
    includeTaxes: userSettings?.includeElectricitySsclByDefault ?? true,
    seweragePercent: waterAccount?.hasSewerageConnection
      ? (userSettings?.defaultSeweragePercent ?? 0)
      : 0,
  });

  const upsertMod = (mod: SimulationModification) => {
    setModifications((prev) => {
      const rest = prev.filter(
        (m) =>
          !(m.targetType === mod.targetType && m.targetId === mod.targetId),
      );
      return [...rest, mod];
    });
  };

  const getAppMod = (appId: string) =>
    modifications.find(
      (m) => m.targetType === "appliance" && m.targetId === appId,
    );

  const getWaterMod = (waId: string) =>
    modifications.find(
      (m) => m.targetType === "water_activity" && m.targetId === waId,
    );

  const applyQuickPreset = (
    preset: "reduce_standby" | "led_upgrade" | "low_flow_shower",
  ) => {
    if (preset === "reduce_standby") {
      const mods: SimulationModification[] = activeApps
        .filter((a) => a.standbyWatts > 0)
        .map((a) => ({
          targetType: "appliance",
          targetId: a.id,
          label: `Zero standby: ${a.name}`,
          standbyWattsOverride: 0,
        }));
      setModifications((prev) => [
        ...prev.filter((m) => m.standbyWattsOverride === undefined),
        ...mods,
      ]);
      notify(
        "Preset applied in simulator",
        "Standby wattage set to 0W (actual records untouched).",
      );
    } else if (preset === "led_upgrade") {
      const legacy = activeApps.filter(
        (a) => a.category === "incandescent_bulb" || a.category === "cfl_bulb",
      );
      if (legacy.length === 0) {
        notify(
          "Already LED!",
          "No incandescent or CFL bulbs found in active inventory.",
          "info",
        );
        return;
      }
      legacy.forEach((a) =>
        upsertMod({
          targetType: "appliance",
          targetId: a.id,
          label: `Replace ${a.name} with 9W LED`,
          ratedWattsOverride: 9,
          replacementCostLkr: a.quantity * 850,
        }),
      );
    } else if (preset === "low_flow_shower") {
      const showers = activeWater.filter((w) => w.category === "showering");
      showers.forEach((s) =>
        upsertMod({
          targetType: "water_activity",
          targetId: s.id,
          label: `WaterSense 6 L/min showerhead + -2 min`,
          flowRateLpmOverride: Math.min(s.flowRateLpm, 6),
          minutesPerUseOverride: Math.max(3, s.minutesPerUse - 2),
          replacementCostLkr: 4500,
        }),
      );
    }
  };

  const handleSaveScenario = async () => {
    if (!scenarioName.trim()) return;
    const ts = nowIso();
    const record: SimulationScenario = {
      id: generateId("sim"),
      householdId: household.id,
      name: scenarioName.trim(),
      utilityType: "both",
      modifications,
      estimatedMonthlyUnitsSavedElectricity: result.electricityKwhSaved,
      estimatedMonthlyCostSavingsElectricity:
        result.monthlyElectricitySavingsLkr,
      estimatedMonthlyUnitsSavedWater: result.waterM3Saved,
      estimatedMonthlyCostSavingsWater: result.monthlyWaterSavingsLkr,
      totalInvestmentLkr: result.totalInvestmentLkr,
      createdAt: ts,
      updatedAt: ts,
    };
    await db.simulationScenarios.put(record);
    notify("Scenario saved", `"${record.name}" saved for comparison.`);
  };

  const handleExplicitApply = async () => {
    if (!applyTarget) return;
    const updatedApps = applyModificationsToAppliances(activeApps, applyTarget);
    const updatedWater = applyModificationsToWaterActivities(
      activeWater,
      applyTarget,
    );
    const ts = nowIso();

    await db.transaction(
      "rw",
      [db.appliances, db.waterActivities],
      async () => {
        for (const a of updatedApps) {
          await db.appliances.put({ ...a, updatedAt: ts });
        }
        for (const w of updatedWater) {
          await db.waterActivities.put({ ...w, updatedAt: ts });
        }
      },
    );
    setApplyTarget(null);
    setModifications([]);
    notify(
      "Scenario applied to household inventory",
      "Your appliance and water schedules have been updated.",
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="What-If Savings Simulator"
        subtitle="Test usage reductions and upgrades in real time using full tariff math - without modifying real records until you explicitly apply."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setModifications([])}
          >
            Reset All Sliders
          </Button>
        }
      />

      {/* Live Comparison Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-emerald-300 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/30">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              Total Monthly Cost Savings
            </p>
            <p className="text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300 mt-1">
              {formatCurrency(result.totalMonthlySavingsLkr, currency)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Annual: {formatCurrency(result.totalAnnualSavingsLkr, currency)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              Electricity Bill Impact
            </p>
            <p className="text-lg font-bold tabular-nums mt-1">
              {formatCurrency(result.baselineElectricityBillLkr, currency, 0)} →{" "}
              <span className="text-emerald-600">
                {formatCurrency(result.modifiedElectricityBillLkr, currency, 0)}
              </span>
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              -{formatNumber(result.electricityKwhSaved, 1)} kWh/mo (
              {result.electricityPercentReduction.toFixed(1)}%)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Water Bill Impact</p>
            <p className="text-lg font-bold tabular-nums mt-1">
              {formatCurrency(result.baselineWaterBillLkr, currency, 0)} →{" "}
              <span className="text-emerald-600">
                {formatCurrency(result.modifiedWaterBillLkr, currency, 0)}
              </span>
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              -{formatNumber(result.waterM3Saved, 2)} m³/mo (
              {result.waterPercentReduction.toFixed(1)}%)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">
              Investment & Payback
            </p>
            <p className="text-lg font-bold tabular-nums mt-1">
              {result.simplePaybackMonths !== null
                ? `${result.simplePaybackMonths.toFixed(1)} months`
                : result.totalInvestmentLkr > 0
                  ? "No payback"
                  : "Rs. 0 cost"}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Est. CapEx: {formatCurrency(result.totalInvestmentLkr, currency)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Simulation Presets */}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => applyQuickPreset("reduce_standby")}
        >
          <Sparkles className="h-4 w-4 text-emerald-600" /> Switch Off All
          Standby Loads
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => applyQuickPreset("led_upgrade")}
        >
          <Sparkles className="h-4 w-4 text-amber-500" /> Upgrade Legacy Bulbs
          to 9W LED
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => applyQuickPreset("low_flow_shower")}
        >
          <Sparkles className="h-4 w-4 text-sky-500" /> Efficient Showerhead &
          -2 min
        </Button>
      </div>

      {/* Interactive Appliance & Water Sliders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Electrical Appliance Sliders</CardTitle>
            <CardDescription>
              Adjust daily operating hours or wattage without altering saved
              inventory
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeApps
              .filter(
                (a) =>
                  a.calculationMode !== "per_cycle" &&
                  a.calculationMode !== "annual_label",
              )
              .slice(0, 6)
              .map((app) => {
                const mod = getAppMod(app.id);
                const hrs =
                  mod?.dailyHoursOverride ?? app.schedule.dailyOperatingHours;
                return (
                  <div
                    key={app.id}
                    className="rounded-xl border p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span className="font-medium truncate">{app.name}</span>
                      <span className="tabular-nums font-semibold">
                        {hrs.toFixed(1)} h/day{" "}
                        <span className="text-muted-foreground font-normal">
                          (was {app.schedule.dailyOperatingHours}h)
                        </span>
                      </span>
                    </div>
                    <Slider
                      aria-label={`${app.name} daily hours`}
                      min={0}
                      max={Math.max(app.schedule.dailyOperatingHours, 12)}
                      step={0.5}
                      value={[hrs]}
                      onValueChange={([v]) =>
                        upsertMod({
                          targetType: "appliance",
                          targetId: app.id,
                          label: `${app.name}: ${v}h/day`,
                          dailyHoursOverride: v,
                          standbyWattsOverride: mod?.standbyWattsOverride,
                          ratedWattsOverride: mod?.ratedWattsOverride,
                        })
                      }
                    />
                  </div>
                );
              })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Water Activity Sliders</CardTitle>
            <CardDescription>
              Adjust shower duration, flow rate, or frequency
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeWater.slice(0, 6).map((act) => {
              const mod = getWaterMod(act.id);
              const isFlow = act.calculationMode === "flow_based";
              const mins = mod?.minutesPerUseOverride ?? act.minutesPerUse;
              const uses = mod?.usesPerDayOverride ?? act.usesPerDay;
              return (
                <div key={act.id} className="rounded-xl border p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs sm:text-sm">
                    <span className="font-medium truncate">{act.name}</span>
                    <span className="tabular-nums font-semibold">
                      {isFlow
                        ? `${mins.toFixed(1)} min/use (was ${act.minutesPerUse})`
                        : `${uses.toFixed(1)} uses/day (was ${act.usesPerDay})`}
                    </span>
                  </div>
                  <Slider
                    aria-label={`${act.name} slider`}
                    min={0}
                    max={
                      isFlow
                        ? Math.max(20, act.minutesPerUse)
                        : Math.max(10, act.usesPerDay)
                    }
                    step={0.5}
                    value={[isFlow ? mins : uses]}
                    onValueChange={([v]) =>
                      upsertMod({
                        targetType: "water_activity",
                        targetId: act.id,
                        label: `${act.name} adjusted`,
                        ...(isFlow
                          ? { minutesPerUseOverride: v }
                          : { usesPerDayOverride: v }),
                        flowRateLpmOverride: mod?.flowRateLpmOverride,
                      })
                    }
                  />
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Save & Apply Scenario Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Save or Apply Scenario</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="sim-name">Scenario Name</Label>
            <Input
              id="sim-name"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={handleSaveScenario}
            disabled={modifications.length === 0}
          >
            <Save className="h-4 w-4" /> Save for Comparison
          </Button>
          <Button
            type="button"
            disabled={modifications.length === 0}
            onClick={() => setApplyTarget(modifications)}
          >
            <Check className="h-4 w-4" /> Apply to Real Inventory
          </Button>
        </CardContent>
      </Card>

      {/* Saved Scenarios Comparison */}
      {scenarios.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Saved Scenarios</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {scenarios.map((sc) => (
              <div
                key={sc.id}
                className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div>
                  <p className="font-semibold text-sm">{sc.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Saves{" "}
                    {formatNumber(sc.estimatedMonthlyUnitsSavedElectricity, 1)}{" "}
                    kWh + {formatNumber(sc.estimatedMonthlyUnitsSavedWater, 2)}{" "}
                    m³ ·{" "}
                    <strong className="text-emerald-600">
                      {formatCurrency(
                        sc.estimatedMonthlyCostSavingsElectricity +
                          sc.estimatedMonthlyCostSavingsWater,
                        currency,
                      )}
                      /mo
                    </strong>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="muted">
                    {sc.modifications.length} changes
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setModifications(sc.modifications)}
                  >
                    Load
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Delete scenario"
                    onClick={async () => {
                      await db.simulationScenarios.delete(sc.id);
                      notify("Scenario deleted");
                    }}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(applyTarget)}
        onOpenChange={(o) => !o && setApplyTarget(null)}
        title="Apply simulated changes to actual household inventory?"
        description="This updates your real appliance and water activity schedules going forward."
        confirmLabel="Apply Changes"
        destructive={false}
        onConfirm={handleExplicitApply}
      />
    </div>
  );
}
