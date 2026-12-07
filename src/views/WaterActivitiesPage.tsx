"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Waves, Plus, Calculator, Droplets, Edit, Trash2 } from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { calculateWaterFlowRateLpm } from "@/engines/waterConsumption";
import { PageHeader, StatCard, EmptyState, ConfirmDialog, notify } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { WaterActivity } from "@/types/models";
import { formatCurrency, formatLitres, formatNumber } from "@/utils/formatters";

export function WaterActivitiesPage() {
  const router = useRouter();
  const { household, waterActivities, derived } = useHouseholdData();
  const [bucketLitres, setBucketLitres] = React.useState("10");
  const [fillSeconds, setFillSeconds] = React.useState("60");
  const [deleteTarget, setDeleteTarget] = React.useState<WaterActivity | null>(null);

  const currency = household?.currency ?? "LKR";
  const summary = derived?.waterSummary;
  const itemMap = new Map(summary?.items.map((i) => [i.activityId, i]) ?? []);

  let calibratedLpm: number | null = null;
  try {
    calibratedLpm = calculateWaterFlowRateLpm(
      Number(bucketLitres) || 0,
      Number(fillSeconds) || 0
    );
  } catch {
    calibratedLpm = null;
  }

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await db.waterActivities.delete(deleteTarget.id);
    notify("Activity deleted", `${deleteTarget.name} removed.`);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Water Activity Inventory"
        subtitle="Model showers, flushing, dishwashing, laundry, gardening, and tap flow rates."
        actions={
          <Button variant="water" size="sm" asChild>
            <Link href="/water-activities/new">
              <Plus className="h-4 w-4" /> Add Activity
            </Link>
          </Button>
        }
      />

      {summary && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <StatCard
            tone="water"
            title="Modeled Monthly Water"
            value={`${formatNumber(summary.totalCubicMetres, 2)} m³`}
            subvalue={formatLitres(summary.totalLitres)}
            icon={<Droplets className="h-5 w-5" />}
          />
          <StatCard
            title="Household Daily Average"
            value={`${formatNumber(summary.dailyAverageLitres, 0)} L / day`}
            subvalue={`${formatNumber(summary.dailyAverageCubicMetres, 3)} m³/day`}
            icon={<Waves className="h-5 w-5" />}
          />
          <StatCard
            title="Per Person / Day"
            value={`${formatNumber(summary.litresPerOccupantPerDay, 0)} L / person`}
            subvalue={`Across ${household?.occupantsCount ?? 1} household members`}
            icon={<Waves className="h-5 w-5" />}
          />
        </div>
      )}

      {/* Water Flow Calibration Calculator */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-sky-500" />
            Water Flow Calibration Calculator
          </CardTitle>
          <CardDescription>
            Time how many seconds it takes a tap or showerhead to fill a known container (e.g. a 10 L bucket).
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div className="space-y-1.5">
            <Label htmlFor="cal-litres">Container Size (Litres)</Label>
            <Input
              id="cal-litres"
              type="number"
              min="0.1"
              step="0.5"
              value={bucketLitres}
              onChange={(e) => setBucketLitres(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cal-sec">Filling Time (Seconds)</Label>
            <Input
              id="cal-sec"
              type="number"
              min="1"
              step="1"
              value={fillSeconds}
              onChange={(e) => setFillSeconds(e.target.value)}
            />
          </div>
          <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 p-3">
            <p className="text-xs text-muted-foreground">Calculated Flow Rate</p>
            <p className="text-lg font-bold tabular-nums text-sky-700 dark:text-sky-300">
              {calibratedLpm !== null ? `${calibratedLpm.toFixed(2)} L / min` : "Enter valid values"}
            </p>
          </div>
        </CardContent>
      </Card>

      {waterActivities.length === 0 ? (
        <EmptyState
          icon={<Waves className="h-8 w-8 text-sky-500" />}
          title="No water activities modeled yet"
          description="Add showering, flushing, laundry, dishwashing, and garden watering to estimate your water bill and identify savings."
          action={
            <Button variant="water" onClick={() => router.push("/water-activities/new")}>
              <Plus className="h-4 w-4" /> Add Water Activity
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {waterActivities
            .slice()
            .sort((a, b) => (itemMap.get(b.id)?.totalLitres ?? 0) - (itemMap.get(a.id)?.totalLitres ?? 0))
            .map((act) => {
              const metrics = itemMap.get(act.id);
              return (
                <Card key={act.id}>
                  <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-sm sm:text-base">{act.name}</p>
                        <Badge variant="water">{act.calculationMode.replace("_", " ")}</Badge>
                        {!act.isActive && <Badge variant="muted">Inactive</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {metrics?.assumptionSummary ?? act.category.replace(/_/g, " ")}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 border-t sm:border-t-0 pt-2.5 sm:pt-0 shrink-0">
                      <div className="text-left sm:text-right">
                        <p className="text-sm font-bold tabular-nums">
                          {formatNumber(metrics?.totalCubicMetres ?? 0, 2)} m³
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {metrics ? `${metrics.sharePercent.toFixed(1)}% · ` : ""}
                          {formatCurrency(metrics?.allocatedCost ?? 0, currency)}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label="Edit water activity"
                        onClick={() => router.push(`/water-activities/${act.id}/edit`)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Delete water activity"
                        onClick={() => setDeleteTarget(act)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete water activity?"
        description="This removes the activity from future water consumption models."
        confirmLabel="Delete Activity"
        onConfirm={handleDelete}
      />
    </div>
  );
}
