"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Droplets, Save } from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import {
  evaluateWaterLeakTest,
  OVERLOOKED_WATER_SOURCES,
} from "@/engines/leakDetection";
import { PageHeader, EmptyState, notify } from "@/components/shared/CommonUI";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatNumber, generateId } from "@/utils/formatters";
import { formatShortDate, nowIso } from "@/utils/dates";

export function LeakDetectionPage() {
  const { household, meters, leakTests, tariffVersions, derived } =
    useHouseholdData();
  const waterMeter = meters.find((m) => m.utilityType === "water") ?? meters[0];

  const [startReading, setStartReading] = React.useState(
    waterMeter ? String(waterMeter.currentReading) : "100.000",
  );
  const [endReading, setEndReading] = React.useState(
    waterMeter ? String(waterMeter.currentReading) : "100.000",
  );
  const [durationHours, setDurationHours] = React.useState("2");
  const [confirmedOff, setConfirmedOff] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [ruledOut, setRuledOut] = React.useState<string[]>([]);
  const [startTime, setStartTime] = React.useState("");
  const [endTime, setEndTime] = React.useState("");
  const timedHours =
    startTime && endTime
      ? (new Date(endTime).getTime() - new Date(startTime).getTime()) /
        3_600_000
      : undefined;

  if (!household || !derived) {
    return (
      <EmptyState
        icon={<Droplets className="h-8 w-8 text-sky-500" />}
        title="No household configured"
        description="Add a household first to run the guided water leak check."
      />
    );
  }

  const currency = household.currency;
  let evaluation = null;
  let calcError = "";
  try {
    evaluation = evaluateWaterLeakTest({
      startReadingM3: Number(startReading),
      endReadingM3: Number(endReading),
      durationHours:
        timedHours !== undefined ? timedHours : Number(durationHours),
      confirmedNoIntentionalUse: confirmedOff,
      ruledOutSources: ruledOut,
      baselineMonthlyM3: derived.waterBills[0]?.consumedUnits ?? 15,
      waterTariffVersions: tariffVersions,
      waterTariffPlanId: derived.waterTariffPlanId,
    });
  } catch (err) {
    calcError = err instanceof Error ? err.message : "Invalid inputs";
  }

  const handleSaveTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evaluation || !waterMeter) {
      notify("Check inputs", calcError || "Water meter is required.", "error");
      return;
    }
    const ts = nowIso();
    await db.leakTests.put({
      id: generateId("leak"),
      householdId: household.id,
      meterId: waterMeter.id,
      startDateTime: startTime ? new Date(startTime).toISOString() : ts,
      endDateTime: endTime ? new Date(endTime).toISOString() : ts,
      startReadingM3: Number(startReading),
      endReadingM3: Number(endReading),
      durationHours: evaluation.durationHours,
      litresPerHour: evaluation.litresPerHour,
      estimatedMonthlyLossM3: evaluation.estimatedMonthlyLossM3,
      estimatedMonthlyCostLkr: evaluation.estimatedMonthlyCostImpactLkr,
      confirmedNoIntentionalUse: confirmedOff,
      status: evaluation.status,
      notes:
        [
          notes.trim(),
          evaluation.uncheckedSources.length
            ? `Not ruled out: ${evaluation.uncheckedSources.join("; ")}`
            : "",
        ]
          .filter(Boolean)
          .join(" | ") || undefined,
      createdAt: ts,
      updatedAt: ts,
    });
    notify(
      "Leak test saved",
      `Logged ${evaluation.litresPerHour.toFixed(2)} L/hour result.`,
    );
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <PageHeader
        title="Water Leak Detection Assistant"
        subtitle="Perform a controlled zero-use meter test to check for continuous unexplained flow."
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Guided Meter Test</CardTitle>
            <CardDescription>
              Turn off all taps, washing machines, RO purifiers, and automatic
              tank floats for 1–2 hours.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveTest} className="space-y-3.5">
              <div className="flex items-center justify-between rounded-xl border p-3 bg-muted/40">
                <div className="pr-2">
                  <p className="text-xs sm:text-sm font-medium">
                    Confirm all intentional water use stopped
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Including overhead tank float valves & irrigation timers
                  </p>
                </div>
                <Switch
                  checked={confirmedOff}
                  onCheckedChange={setConfirmedOff}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="lk-start">Start Reading (m³)</Label>
                  <Input
                    id="lk-start"
                    type="number"
                    step="0.001"
                    min="0"
                    value={startReading}
                    onChange={(e) => setStartReading(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lk-end">End Reading (m³)</Label>
                  <Input
                    id="lk-end"
                    type="number"
                    step="0.001"
                    min="0"
                    value={endReading}
                    onChange={(e) => setEndReading(e.target.value)}
                  />
                </div>
              </div>

              <div className="rounded-xl border p-3 space-y-2">
                <p className="text-xs sm:text-sm font-medium">
                  Rule out overlooked water use
                </p>
                {OVERLOOKED_WATER_SOURCES.map((src) => (
                  <label
                    key={src.key}
                    className="flex items-start gap-2 text-xs min-h-[32px] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-sky-600"
                      checked={ruledOut.includes(src.key)}
                      onChange={(e) =>
                        setRuledOut((cur) =>
                          e.target.checked
                            ? [...cur, src.key]
                            : cur.filter((k) => k !== src.key),
                        )
                      }
                    />
                    <span>{src.label}</span>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="lk-st">Test start time</Label>
                  <Input
                    id="lk-st"
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lk-et">Test end time</Label>
                  <Input
                    id="lk-et"
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lk-hours">
                  Test Duration (Hours)
                  {timedHours !== undefined ? " (from start/end times)" : ""}
                </Label>
                <Input
                  id="lk-hours"
                  type="number"
                  step="0.25"
                  min="0.25"
                  value={
                    timedHours !== undefined
                      ? timedHours.toFixed(2)
                      : durationHours
                  }
                  readOnly={timedHours !== undefined}
                  onChange={(e) => setDurationHours(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lk-notes">Observations / Fixture Notes</Label>
                <Textarea
                  id="lk-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g., Overhead tank valve closed during overnight test"
                />
              </div>

              <Button
                type="submit"
                variant="water"
                className="w-full"
                disabled={!evaluation}
              >
                <Save className="h-4 w-4" /> Save Leak Test Result
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {evaluation?.status === "no_movement" ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-amber-500" />
                )}
                Estimated Test Result
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {calcError ? (
                <p className="text-sm text-destructive">{calcError}</p>
              ) : (
                evaluation && (
                  <>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl bg-muted/50 p-3">
                        <p className="text-xs text-muted-foreground">
                          Potential Leakage Rate
                        </p>
                        <p className="text-lg font-bold tabular-nums">
                          {formatNumber(evaluation.litresPerHour, 2)} L / hr
                        </p>
                      </div>
                      <div className="rounded-xl bg-muted/50 p-3">
                        <p className="text-xs text-muted-foreground">
                          Est. Daily Loss
                        </p>
                        <p className="text-lg font-bold tabular-nums">
                          {formatNumber(evaluation.estimatedDailyLossLitres, 1)}{" "}
                          L / day
                        </p>
                      </div>
                      <div className="rounded-xl bg-muted/50 p-3">
                        <p className="text-xs text-muted-foreground">
                          Projected Monthly Volume
                        </p>
                        <p className="text-lg font-bold tabular-nums">
                          {formatNumber(evaluation.estimatedMonthlyLossM3, 2)}{" "}
                          m³ / mo
                        </p>
                      </div>
                      <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 p-3">
                        <p className="text-xs text-muted-foreground">
                          Est. Monthly Cost Impact
                        </p>
                        <p className="text-lg font-bold tabular-nums text-sky-700 dark:text-sky-300">
                          {formatCurrency(
                            evaluation.estimatedMonthlyCostImpactLkr,
                            currency,
                          )}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm font-medium">
                      {evaluation.guidance}
                    </p>
                    <p className="text-xs text-muted-foreground border-t pt-2">
                      {evaluation.disclaimer}
                    </p>
                  </>
                )
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Practical Inspection Checklist (EPA WaterSense)
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs space-y-1.5 text-muted-foreground">
              <p>
                1. <strong>Toilet Cisterns:</strong> Place a few drops of food
                coloring in the tank; if color appears in the bowl after 15 mins
                without flushing, the flapper seal is seeping.
              </p>
              <p>
                2. <strong>Overhead Water Tanks:</strong> Listen for hissing at
                the ball-float valve or inspect the overflow pipe on the roof.
              </p>
              <p>
                3. <strong>Taps & Showers:</strong> A steady drip of 1 drop/sec
                wastes ~19 litres/day.
              </p>
              <p>
                4. <strong>Garden & Underground Pipes:</strong> Check damp soil
                patches near outdoor taps and pump suction foot-valves.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      {leakTests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Saved Leak Check Logs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {leakTests.map((t) => (
              <div
                key={t.id}
                className="rounded-xl border p-3 flex flex-wrap justify-between gap-2 text-xs sm:text-sm"
              >
                <div>
                  <span className="font-semibold">
                    {formatShortDate(t.startDateTime.slice(0, 10))}
                  </span>{" "}
                  <Badge
                    variant={t.status === "no_movement" ? "success" : "warning"}
                  >
                    {t.status.replace("_", " ")}
                  </Badge>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {t.startReadingM3} {t.endReadingM3} m³ over{" "}
                    {t.durationHours}h
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-bold tabular-nums">
                    {t.litresPerHour.toFixed(2)} L/hr
                  </p>
                  <p className="text-xs text-muted-foreground">
                    ~{formatCurrency(t.estimatedMonthlyCostLkr, currency)}/mo
                    est.
                  </p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
