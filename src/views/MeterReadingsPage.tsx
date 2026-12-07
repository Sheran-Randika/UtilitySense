"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Gauge,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { db } from "@/database/db";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { analyzeMeterReadings } from "@/engines/meterReadings";
import {
  PageHeader,
  StatCard,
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
import { Input, Label, SelectNative } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MeterReading, UtilityType } from "@/types/models";
import { formatShortDate, nowIso, todayIso } from "@/utils/dates";
import { formatNumber, generateId } from "@/utils/formatters";

export function MeterReadingsPage() {
  const router = useRouter();
  const { household, meters, meterReadings, meterReplacements } =
    useHouseholdData();
  const [tab, setTab] = React.useState<UtilityType>("electricity");
  const [deleteTarget, setDeleteTarget] = React.useState<MeterReading | null>(
    null,
  );
  const [replaceDialogOpen, setReplaceDialogOpen] = React.useState(false);

  // Replacement workflow state
  const [repMeterId, setRepMeterId] = React.useState("");
  const [repDate, setRepDate] = React.useState(todayIso());
  const [finalOldReading, setFinalOldReading] = React.useState("0");
  const [initialNewReading, setInitialNewReading] = React.useState("0");
  const [newSerial, setNewSerial] = React.useState("");
  const [reason, setReason] = React.useState("Utility meter replacement");

  const activeMeters = meters.filter((m) => m.utilityType === tab);
  const scopedReadings = meterReadings.filter((r) => r.utilityType === tab);
  const analysis = analyzeMeterReadings(scopedReadings, meterReplacements);

  const handleOpenReplacement = () => {
    const m = activeMeters[0] ?? meters[0];
    if (m) {
      setRepMeterId(m.id);
      setFinalOldReading(String(m.currentReading));
      setInitialNewReading("0");
    }
    setReplaceDialogOpen(true);
  };

  const handleSaveReplacement = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetMeter = meters.find((m) => m.id === repMeterId);
    if (!household || !targetMeter) return;
    const ts = nowIso();
    const oldVal = Math.max(0, Number(finalOldReading) || 0);
    const newVal = Math.max(0, Number(initialNewReading) || 0);

    await db.transaction(
      "rw",
      [db.meterReplacements, db.meterReadings, db.meters],
      async () => {
        await db.meterReplacements.put({
          id: generateId("mrep"),
          householdId: household.id,
          meterId: targetMeter.id,
          utilityType: targetMeter.utilityType,
          replacementDate: repDate,
          eventType: "replacement",
          finalOldReading: oldVal,
          initialNewReading: newVal,
          oldMeterSerial: targetMeter.meterNumber,
          newMeterSerial: newSerial.trim() || undefined,
          reason: reason.trim() || "Meter replaced",
          createdAt: ts,
          updatedAt: ts,
        });

        await db.meterReadings.bulkPut([
          {
            id: generateId("mr"),
            householdId: household.id,
            meterId: targetMeter.id,
            utilityType: targetMeter.utilityType,
            readingDateTime: `${repDate}T08:59:00`,
            value: oldVal,
            unit: targetMeter.unit,
            source: "meter_replacement_final",
            isReplacementBoundary: true,
            notes: `Final old meter reading (${reason})`,
            createdAt: ts,
            updatedAt: ts,
          },
          {
            id: generateId("mr"),
            householdId: household.id,
            meterId: targetMeter.id,
            utilityType: targetMeter.utilityType,
            readingDateTime: `${repDate}T09:00:00`,
            value: newVal,
            unit: targetMeter.unit,
            source: "meter_replacement_initial",
            isReplacementBoundary: true,
            notes: `Initial new meter reading (${reason})`,
            createdAt: ts,
            updatedAt: ts,
          },
        ]);

        await db.meters.update(targetMeter.id, {
          currentReading: newVal,
          meterNumber: newSerial.trim() || targetMeter.meterNumber,
          updatedAt: ts,
        });
      },
    );

    notify(
      "Meter replacement logged",
      "Historical continuity preserved across old and new meter.",
    );
    setReplaceDialogOpen(false);
  };

  const handleDeleteReading = async () => {
    if (!deleteTarget) return;
    await db.meterReadings.delete(deleteTarget.id);
    notify("Reading deleted");
    setDeleteTarget(null);
  };

  const unitLabel = tab === "electricity" ? "kWh" : "m³";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Meter Reading Tracker"
        subtitle="Record daily, weekly, or monthly meter readings with replacement continuity and real interval averages."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleOpenReplacement}>
              <RefreshCw className="h-4 w-4" /> Log Replacement / Reset
            </Button>
            <Button size="sm" asChild>
              <Link href={`/meters/new?utility=${tab}`}>
                <Plus className="h-4 w-4" /> Add Reading
              </Link>
            </Button>
          </>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as UtilityType)}>
        <TabsList>
          <TabsTrigger value="electricity">Electricity Meter (kWh)</TabsTrigger>
          <TabsTrigger value="water">Water Meter (m³)</TabsTrigger>
        </TabsList>

        <TabsContent value={tab} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StatCard
              tone={tab === "electricity" ? "electricity" : "water"}
              title="Latest Reading"
              value={
                analysis.latestReading
                  ? `${formatNumber(analysis.latestReading.value, 2)} ${unitLabel}`
                  : "No readings"
              }
              subvalue={
                analysis.latestReading
                  ? `Recorded ${formatShortDate(analysis.latestReading.readingDateTime.slice(0, 10))}`
                  : "Record initial reading"
              }
              icon={<Gauge className="h-5 w-5" />}
            />
            <StatCard
              title="Observed Average Daily"
              value={`${formatNumber(analysis.overallAverageDailyUnits, 2)} ${unitLabel}/day`}
              subvalue={`Across ${analysis.totalObservedDays} observed days (${analysis.observationCount} readings)`}
              icon={
                analysis.trendDirection === "up" ? (
                  <TrendingUp className="h-5 w-5 text-red-500" />
                ) : (
                  <TrendingDown className="h-5 w-5 text-emerald-600" />
                )
              }
            />
            <StatCard
              title="Highest Observed Interval"
              value={
                analysis.highestDailyInterval
                  ? `${formatNumber(analysis.highestDailyInterval.averageDailyUnits, 2)} ${unitLabel}/day`
                  : "-"
              }
              subvalue={
                analysis.highestDailyInterval
                  ? `${formatShortDate(analysis.highestDailyInterval.fromDate)} – ${formatShortDate(analysis.highestDailyInterval.toDate)}`
                  : "Need at least 2 readings"
              }
              icon={<Gauge className="h-5 w-5" />}
            />
          </div>

          {analysis.intervals.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Observed Reading Intervals</CardTitle>
                <CardDescription>
                  No fabricated daily values are inserted between spaced
                  readings.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2">
                {analysis.intervals
                  .slice()
                  .reverse()
                  .map((iv) => (
                    <div
                      key={`${iv.fromReadingId}_${iv.toReadingId}`}
                      className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm"
                    >
                      <div>
                        <span className="font-semibold">
                          {formatShortDate(iv.fromDate)} →{" "}
                          {formatShortDate(iv.toDate)}
                        </span>{" "}
                        <Badge variant="outline">{iv.days}d</Badge>
                        {iv.crossedReplacement && (
                          <Badge variant="warning" className="ml-1">
                            Crossed Replacement
                          </Badge>
                        )}
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Reading: {iv.startValue} → {iv.endValue} {unitLabel}
                        </p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="font-bold tabular-nums">
                          {formatNumber(iv.consumedUnits, 2)} {unitLabel}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {formatNumber(iv.averageDailyUnits, 2)} {unitLabel}
                          /day
                        </p>
                      </div>
                    </div>
                  ))}
              </CardContent>
            </Card>
          )}

          {scopedReadings.length === 0 ? (
            <EmptyState
              icon={<Gauge className="h-8 w-8" />}
              title={`No ${tab} readings yet`}
              description="Use the guided meter reading workflow to record your first observation."
              action={
                <Button
                  onClick={() => router.push(`/meters/new?utility=${tab}`)}
                >
                  <Plus className="h-4 w-4" /> Log Reading
                </Button>
              }
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Raw Reading Log</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {scopedReadings
                  .slice()
                  .sort((a, b) =>
                    b.readingDateTime.localeCompare(a.readingDateTime),
                  )
                  .map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border p-3 flex items-center justify-between gap-2 text-sm"
                    >
                      <div>
                        <p className="font-semibold tabular-nums">
                          {formatNumber(r.value, 2)} {unitLabel}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatShortDate(r.readingDateTime.slice(0, 10))} ·{" "}
                          {r.source.replace(/_/g, " ")}{" "}
                          {r.notes ? `· ${r.notes}` : ""}
                        </p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Delete reading"
                        onClick={() => setDeleteTarget(r)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Meter Replacement Dialog */}
      <Dialog open={replaceDialogOpen} onOpenChange={setReplaceDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Log Meter Replacement / Reset</DialogTitle>
            <DialogDescription>
              Records the final old reading and initial new reading so
              historical consumption stays continuous.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveReplacement} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="rep-meter">Meter</Label>
              <SelectNative
                id="rep-meter"
                value={repMeterId}
                onChange={(e) => setRepMeterId(e.target.value)}
              >
                {meters.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({m.utilityType})
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-date">Replacement Date</Label>
              <Input
                id="rep-date"
                type="date"
                value={repDate}
                onChange={(e) => setRepDate(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="rep-old">Final Old Meter Reading</Label>
                <Input
                  id="rep-old"
                  type="number"
                  step="0.01"
                  min="0"
                  value={finalOldReading}
                  onChange={(e) => setFinalOldReading(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rep-new">Initial New Meter Reading</Label>
                <Input
                  id="rep-new"
                  type="number"
                  step="0.01"
                  min="0"
                  value={initialNewReading}
                  onChange={(e) => setInitialNewReading(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-serial">
                New Meter Serial Number (optional)
              </Label>
              <Input
                id="rep-serial"
                value={newSerial}
                onChange={(e) => setNewSerial(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rep-reason">Reason</Label>
              <Input
                id="rep-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReplaceDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Record Replacement</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete meter reading?"
        description="This removes this reading point from interval calculations."
        confirmLabel="Delete Reading"
        onConfirm={handleDeleteReading}
      />
    </div>
  );
}
