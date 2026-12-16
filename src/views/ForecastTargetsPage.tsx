"use client";

import { useState } from "react";
import { Droplets, Target, Zap } from "lucide-react";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { EmptyState, PageHeader, SkeletonCard, notify } from "@/components/shared/CommonUI";
import { Explain, ShareBar } from "@/components/shared/InvestigationUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/input";
import { ForecastOutput } from "@/engines/forecasting";
import { isFlexibleCategory, planConsumptionTarget, TargetItem } from "@/engines/targets";
import { db } from "@/database/db";
import { formatShortDate, nowIso } from "@/utils/dates";
import { formatCurrency, formatNumber, generateId } from "@/utils/formatters";
import { CurrencyCode } from "@/types/models";

export function ForecastTargetsPage() {
  const data = useHouseholdData();
  if (data.loading) return <SkeletonCard />;
  const d = data.derived;
  if (!d || !data.household) return <EmptyState icon={<Target className="h-8 w-8" />} title="No household yet" description="Complete onboarding first." />;
  const currency = data.household.currency;

  const elecItems: TargetItem[] = d.currentElectricity.items
    .filter((i) => i.totalKwh > 0)
    .map((i) => ({ id: i.applianceId, name: i.name, dailyUnits: i.dailyKwh, unitsPerHour: i.totalDays > 0 && i.operatingHours > 0 ? i.runningKwh / i.operatingHours : undefined, flexible: isFlexibleCategory(i.category) }));
  const waterItems: TargetItem[] = d.currentWater.items
    .filter((i) => !i.supplyOnly && i.totalLitres > 0)
    .map((i) => ({ id: i.activityId, name: i.name, dailyUnits: i.dailyLitres / 1000, flexible: !["drinking_water", "cooking", "toilet_flushing"].includes(i.category) }));

  const saveTarget = async (utility: "electricity" | "water", value: number) => {
    const ts = nowIso();
    const monthKey = d.currentWindow.startDate.slice(0, 7);
    const existing = data.budgets.find((b) => b.monthKey === monthKey) ?? d.activeBudget;
    const field = utility === "electricity" ? "electricityUnitTarget" : "waterUnitTarget";
    if (existing) {
      await db.budgets.put({ ...existing, [field]: value, updatedAt: ts });
    } else {
      await db.budgets.put({
        id: generateId("bud"),
        householdId: data.household!.id,
        monthKey,
        [field]: value,
        alertThresholds: [50, 75, 90, 100],
        isRecurringDefault: true,
        createdAt: ts,
        updatedAt: ts
      });
    }
    notify("Target saved", `${utility === "electricity" ? `${value} kWh` : `${value} m³`} for this billing period.`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Forecast & consumption targets"
        subtitle={`Billing period ${formatShortDate(d.currentWindow.startDate)} – ${formatShortDate(d.currentWindow.endDate)} · ${d.currentWindow.remainingDays} days remaining`}
      />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ForecastCard f={d.electricityForecast} unit="kWh" icon={<Zap className="h-4 w-4 text-amber-500" />} currency={currency} />
        <ForecastCard f={d.waterForecast} unit="m³" icon={<Droplets className="h-4 w-4 text-sky-500" />} currency={currency} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <TargetPlanner
          key={`e_${d.activeBudget?.electricityUnitTarget ?? ""}`}
          title="Electricity target"
          unit="kWh"
          initial={d.activeBudget?.electricityUnitTarget}
          f={d.electricityForecast}
          items={elecItems}
          onSave={(v) => saveTarget("electricity", v)}
        />
        <TargetPlanner
          key={`w_${d.activeBudget?.waterUnitTarget ?? ""}`}
          title="Water target"
          unit="m³"
          initial={d.activeBudget?.waterUnitTarget}
          f={d.waterForecast}
          items={waterItems}
          onSave={(v) => saveTarget("water", v)}
        />
      </div>
    </div>
  );
}

function ForecastCard({ f, unit, icon, currency }: { f: ForecastOutput; unit: string; icon: React.ReactNode; currency: CurrencyCode }) {
  const dec = unit === "kWh" ? 1 : 2;
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">{icon} {unit === "kWh" ? "Electricity" : "Water"} forecast</CardTitle>
          <Badge variant={f.confidence === "high" ? "success" : f.confidence === "medium" ? "warning" : "muted"}>{f.confidence} confidence</Badge>
        </div>
        <CardDescription>{f.methodLabel}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="grid grid-cols-3 gap-2">
          <div><p className="text-[11px] text-muted-foreground">So far</p><p className="font-bold tabular-nums">{formatNumber(f.observedUnitsToDate, dec)} {unit}</p></div>
          <div><p className="text-[11px] text-muted-foreground">Expected total</p><p className="font-bold tabular-nums">{formatNumber(f.expectedFinalUnits, dec)} {unit}</p></div>
          <div><p className="text-[11px] text-muted-foreground">Expected bill</p><p className="font-bold tabular-nums">{formatCurrency(f.expectedFinalBillLkr, currency, 0)}</p></div>
        </div>
        <p className="text-xs text-muted-foreground">
          Range {formatNumber(f.lowerFinalUnits, dec)}–{formatNumber(f.upperFinalUnits, dec)} {unit} ({formatCurrency(f.lowerFinalBillLkr, currency, 0)}–{formatCurrency(f.upperFinalBillLkr, currency, 0)}) · {formatNumber(f.currentAverageDailyUnits, dec + 1)} {unit}/day · {f.observationCount} meter reading(s)
        </p>
        <Explain title="Assumptions & data quality">
          {f.assumptions.map((a) => <p key={a}>• {a}</p>)}
          <p>{f.disclaimer}</p>
        </Explain>
      </CardContent>
    </Card>
  );
}

function TargetPlanner({ title, unit, initial, f, items, onSave }: { title: string; unit: string; initial?: number; f: ForecastOutput; items: TargetItem[]; onSave: (v: number) => void }) {
  const [target, setTarget] = useState(initial !== undefined ? String(initial) : "");
  const t = Number(target);
  const plan = planConsumptionTarget({
    targetUnits: t,
    consumedUnits: f.observedUnitsToDate,
    remainingDays: f.remainingDays,
    currentDailyUnits: f.currentAverageDailyUnits,
    items,
    unit
  });
  const dec = unit === "kWh" ? 2 : 3;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2"><Target className="h-4 w-4" /> {title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex gap-2 items-end">
          <div className="flex-1 space-y-1">
            <Label htmlFor={`tgt-${unit}`}>Target for this period ({unit})</Label>
            <Input id={`tgt-${unit}`} type="number" min="0" step="0.1" value={target} onChange={(e) => setTarget(e.target.value)} placeholder={unit === "kWh" ? "e.g., 150" : "e.g., 15"} />
          </div>
          <Button variant="outline" onClick={() => (t > 0 ? onSave(t) : notify("Enter a target above zero", undefined, "error"))}>Save</Button>
        </div>
        {plan.status === "no_target" ? (
          <p className="text-muted-foreground">{plan.explanation}</p>
        ) : (
          <>
            <ShareBar percent={(plan.consumedUnits / Math.max(1e-9, plan.targetUnits)) * 100} color={plan.status === "exceeded" ? "#ef4444" : plan.status === "at_risk" ? "#f59e0b" : "#059669"} />
            <div className="grid grid-cols-3 gap-2">
              <div><p className="text-[11px] text-muted-foreground">Used</p><p className="font-bold tabular-nums">{formatNumber(plan.consumedUnits, dec - 1)}</p></div>
              <div><p className="text-[11px] text-muted-foreground">Allowed per day</p><p className="font-bold tabular-nums">{formatNumber(plan.recommendedDailyUnits, dec)}</p></div>
              <div><p className="text-[11px] text-muted-foreground">Current pace</p><p className="font-bold tabular-nums">{formatNumber(plan.currentDailyUnits, dec)}</p></div>
            </div>
            <Badge variant={plan.status === "on_track" ? "success" : plan.status === "at_risk" ? "warning" : "destructive"}>
              {plan.status === "on_track" ? "On track" : plan.status === "at_risk" ? `Cut ${formatNumber(plan.requiredDailyReduction, dec)} ${unit}/day` : "Target exceeded"}
            </Badge>
            <p className="text-xs text-muted-foreground">{plan.explanation}</p>
            {plan.adjustments.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold">Where the reduction could come from (estimated):</p>
                <ul className="text-xs space-y-1 list-disc pl-4">{plan.adjustments.map((a) => <li key={a.id}>{a.suggestion}</li>)}</ul>
                {plan.uncoveredDailyReduction > 0.0001 && (
                  <p className="text-xs text-orange-700 dark:text-orange-300">
                    {formatNumber(plan.uncoveredDailyReduction, dec)} {unit}/day cannot be covered by cutting flexible items by 30% or less.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
