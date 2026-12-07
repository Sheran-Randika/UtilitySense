"use client";

import React from "react";
import { Wallet, Save, Zap, Droplets, AlertTriangle } from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { PageHeader, EmptyState, notify } from "@/components/shared/CommonUI";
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
import { Progress } from "@/components/ui/controls";
import { formatCurrency } from "@/utils/formatters";
import { generateId } from "@/utils/formatters";
import { nowIso } from "@/utils/dates";

export function BudgetsPage() {
  const { household, derived } = useHouseholdData();
  const activeBudget = derived?.activeBudget;

  const [elecUnits, setElecUnits] = React.useState(
    activeBudget?.electricityUnitTarget
      ? String(activeBudget.electricityUnitTarget)
      : "",
  );
  const [elecCost, setElecCost] = React.useState(
    activeBudget?.electricityCostBudget
      ? String(activeBudget.electricityCostBudget)
      : "",
  );
  const [waterUnits, setWaterUnits] = React.useState(
    activeBudget?.waterUnitTarget ? String(activeBudget.waterUnitTarget) : "",
  );
  const [waterCost, setWaterCost] = React.useState(
    activeBudget?.waterCostBudget ? String(activeBudget.waterCostBudget) : "",
  );
  const [combinedCost, setCombinedCost] = React.useState(
    activeBudget?.combinedCostBudget
      ? String(activeBudget.combinedCostBudget)
      : "",
  );
  const [savingsTarget, setSavingsTarget] = React.useState(
    activeBudget?.monthlySavingsTarget
      ? String(activeBudget.monthlySavingsTarget)
      : "",
  );
  const [selectedThresholds, setSelectedThresholds] = React.useState<number[]>(
    activeBudget?.alertThresholds ?? [50, 75, 90, 100],
  );

  React.useEffect(() => {
    if (activeBudget) {
      setElecUnits(
        activeBudget.electricityUnitTarget
          ? String(activeBudget.electricityUnitTarget)
          : "",
      );
      setElecCost(
        activeBudget.electricityCostBudget
          ? String(activeBudget.electricityCostBudget)
          : "",
      );
      setWaterUnits(
        activeBudget.waterUnitTarget
          ? String(activeBudget.waterUnitTarget)
          : "",
      );
      setWaterCost(
        activeBudget.waterCostBudget
          ? String(activeBudget.waterCostBudget)
          : "",
      );
      setCombinedCost(
        activeBudget.combinedCostBudget
          ? String(activeBudget.combinedCostBudget)
          : "",
      );
      setSavingsTarget(
        activeBudget.monthlySavingsTarget
          ? String(activeBudget.monthlySavingsTarget)
          : "",
      );
      setSelectedThresholds(activeBudget.alertThresholds);
    }
  }, [activeBudget?.id]);

  if (!household || !derived) {
    return (
      <EmptyState
        icon={<Wallet className="h-8 w-8" />}
        title="No household configured"
        description="Set up a household to configure monthly utility targets and daily consumption allowances."
      />
    );
  }

  const currency = household.currency;
  const { electricityBudgetEval, waterBudgetEval } = derived;

  const toggleThreshold = (th: number) => {
    setSelectedThresholds((prev) =>
      prev.includes(th)
        ? prev.filter((x) => x !== th)
        : [...prev, th].sort((a, b) => a - b),
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const ts = nowIso();
    const ec = elecCost ? Number(elecCost) : undefined;
    const wc = waterCost ? Number(waterCost) : undefined;
    const comb = combinedCost
      ? Number(combinedCost)
      : (ec ?? 0) + (wc ?? 0) || undefined;

    await db.budgets.put({
      id: activeBudget?.id ?? generateId("bgt"),
      householdId: household.id,
      monthKey: activeBudget?.monthKey ?? "default",
      electricityUnitTarget: elecUnits ? Number(elecUnits) : undefined,
      electricityCostBudget: ec,
      waterUnitTarget: waterUnits ? Number(waterUnits) : undefined,
      waterCostBudget: wc,
      combinedCostBudget: comb,
      monthlySavingsTarget: savingsTarget ? Number(savingsTarget) : undefined,
      alertThresholds:
        selectedThresholds.length > 0 ? selectedThresholds : [50, 75, 90, 100],
      isRecurringDefault: true,
      createdAt: activeBudget?.createdAt ?? ts,
      updatedAt: ts,
    });
    notify(
      "Budgets saved",
      "Daily remaining targets and alert thresholds updated.",
    );
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <PageHeader
        title="Budget & Savings Goals"
        subtitle="Configure unit and cost budgets; UtilitySense converts cost limits into daily kWh and m³ allowances using live tariffs."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-amber-500" /> Electricity Target
                Progress
              </CardTitle>
              {electricityBudgetEval.highestTriggeredThreshold && (
                <Badge
                  variant={
                    electricityBudgetEval.highestTriggeredThreshold >= 90
                      ? "destructive"
                      : "warning"
                  }
                >
                  <AlertTriangle className="h-3 w-3" />{" "}
                  {electricityBudgetEval.highestTriggeredThreshold}% alert
                </Badge>
              )}
            </div>
            <CardDescription>
              {electricityBudgetEval.guidanceMessage}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span>Unit Pace</span>
                <span className="tabular-nums font-medium">
                  {electricityBudgetEval.consumedUnitsToDate.toFixed(1)} /{" "}
                  {electricityBudgetEval.effectiveUnitTarget?.toFixed(1) ?? "-"}{" "}
                  kWh
                </span>
              </div>
              <Progress
                value={electricityBudgetEval.unitProgressPercent}
                indicatorClassName="bg-amber-500"
              />
            </div>
            {electricityBudgetEval.derivedUnitLimitFromCostBudget !==
              undefined && (
              <p className="text-xs text-muted-foreground">
                Cost budget{" "}
                {formatCurrency(electricityBudgetEval.costBudget, currency)}{" "}
                corresponds to ~{" "}
                <strong>
                  {electricityBudgetEval.derivedUnitLimitFromCostBudget.toFixed(
                    1,
                  )}{" "}
                  kWh
                </strong>{" "}
                under your active PUCSL tariff.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Droplets className="h-5 w-5 text-sky-500" /> Water Target
                Progress
              </CardTitle>
              {waterBudgetEval.highestTriggeredThreshold && (
                <Badge
                  variant={
                    waterBudgetEval.highestTriggeredThreshold >= 90
                      ? "destructive"
                      : "warning"
                  }
                >
                  <AlertTriangle className="h-3 w-3" />{" "}
                  {waterBudgetEval.highestTriggeredThreshold}% alert
                </Badge>
              )}
            </div>
            <CardDescription>{waterBudgetEval.guidanceMessage}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span>Volume Pace</span>
                <span className="tabular-nums font-medium">
                  {waterBudgetEval.consumedUnitsToDate.toFixed(2)} /{" "}
                  {waterBudgetEval.effectiveUnitTarget?.toFixed(2) ?? "-"} m³
                </span>
              </div>
              <Progress
                value={waterBudgetEval.unitProgressPercent}
                indicatorClassName="bg-sky-500"
              />
            </div>
            {waterBudgetEval.derivedUnitLimitFromCostBudget !== undefined && (
              <p className="text-xs text-muted-foreground">
                Cost budget{" "}
                {formatCurrency(waterBudgetEval.costBudget, currency)}{" "}
                corresponds to ~{" "}
                <strong>
                  {waterBudgetEval.derivedUnitLimitFromCostBudget.toFixed(2)} m³
                </strong>{" "}
                under NWSDB rates.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <form onSubmit={handleSave}>
        <Card>
          <CardHeader>
            <CardTitle>Configure Monthly Targets</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="b-eu">Electricity Unit Target (kWh)</Label>
              <Input
                id="b-eu"
                type="number"
                step="1"
                min="0"
                value={elecUnits}
                onChange={(e) => setElecUnits(e.target.value)}
                placeholder="e.g., 150"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-ec">Electricity Cost Budget ({currency})</Label>
              <Input
                id="b-ec"
                type="number"
                step="10"
                min="0"
                value={elecCost}
                onChange={(e) => setElecCost(e.target.value)}
                placeholder="e.g., 6500"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-wu">Water Unit Target (m³)</Label>
              <Input
                id="b-wu"
                type="number"
                step="0.5"
                min="0"
                value={waterUnits}
                onChange={(e) => setWaterUnits(e.target.value)}
                placeholder="e.g., 15"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-wc">Water Cost Budget ({currency})</Label>
              <Input
                id="b-wc"
                type="number"
                step="10"
                min="0"
                value={waterCost}
                onChange={(e) => setWaterCost(e.target.value)}
                placeholder="e.g., 2000"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-comb">
                Combined Monthly Utility Budget ({currency})
              </Label>
              <Input
                id="b-comb"
                type="number"
                step="10"
                min="0"
                value={combinedCost}
                onChange={(e) => setCombinedCost(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="b-sav">Monthly Savings Target ({currency})</Label>
              <Input
                id="b-sav"
                type="number"
                step="10"
                min="0"
                value={savingsTarget}
                onChange={(e) => setSavingsTarget(e.target.value)}
              />
            </div>

            <div className="sm:col-span-2 space-y-2">
              <Label>Alert Thresholds</Label>
              <div className="flex flex-wrap gap-2">
                {[50, 75, 90, 100].map((th) => {
                  const active = selectedThresholds.includes(th);
                  return (
                    <Button
                      key={th}
                      type="button"
                      size="sm"
                      variant={active ? "default" : "outline"}
                      onClick={() => toggleThreshold(th)}
                    >
                      {th}% of Budget
                    </Button>
                  );
                })}
              </div>
            </div>

            <div className="sm:col-span-2 flex justify-end pt-2">
              <Button type="submit">
                <Save className="h-4 w-4" /> Save Budget Configuration
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
