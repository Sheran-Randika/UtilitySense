"use client";

import { useState } from "react";
import { ClipboardPen, Droplets, Trash2, Zap } from "lucide-react";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { EmptyState, PageHeader, SkeletonCard, notify } from "@/components/shared/CommonUI";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/input";
import { db } from "@/database/db";
import { calculateApplianceEnergyDetailed } from "@/engines/applianceEnergy";
import { calculateHouseholdWater } from "@/engines/waterUsage";
import { addDaysIso, formatShortDate, nowIso, todayIso } from "@/utils/dates";
import { formatNumber, generateId } from "@/utils/formatters";
import { ApplianceUsageLog, WaterActivityLog } from "@/types/models";

export function UsageLogPage() {
  const data = useHouseholdData();
  const [tab, setTab] = useState<"electricity" | "water">("electricity");
  const today = todayIso(data.household?.timezone);

  // Electricity form
  const [applianceId, setApplianceId] = useState("");
  const [eDate, setEDate] = useState(today);
  const [eKind, setEKind] = useState<"hours" | "cycles" | "kwh">("hours");
  const [eValue, setEValue] = useState("");
  const [eSource, setESource] = useState<ApplianceUsageLog["source"]>("user_recorded");
  const [eNotes, setENotes] = useState("");

  // Water form
  const [activityId, setActivityId] = useState("");
  const [wDate, setWDate] = useState(today);
  const [wKind, setWKind] = useState<"litres" | "uses">("uses");
  const [wValue, setWValue] = useState("");
  const [wMinutes, setWMinutes] = useState("");
  const [wNotes, setWNotes] = useState("");

  if (data.loading) return <SkeletonCard />;
  if (!data.household) return <EmptyState icon={<ClipboardPen className="h-8 w-8" />} title="No household yet" description="Complete onboarding first." />;
  const hh = data.household;

  const appliance = data.appliances.find((a) => a.id === (applianceId || data.appliances[0]?.id));
  const activity = data.waterActivities.find((a) => a.id === (activityId || data.waterActivities[0]?.id));

  const scheduledKwh = appliance && eDate
    ? calculateApplianceEnergyDetailed({ appliance, periodStart: eDate, periodEnd: addDaysIso(eDate, 1), history: data.applianceHistory }).totalKwh
    : 0;
  const scheduledLitres = activity && wDate
    ? calculateHouseholdWater({ activities: [activity], rooms: [], occupantsCount: hh.occupantsCount, periodStart: wDate, periodEnd: addDaysIso(wDate, 1), history: data.waterActivityHistory }).items[0]?.totalLitres ?? 0
    : 0;

  const saveElectricity = async () => {
    const v = Number(eValue);
    if (!appliance) return notify("Choose an appliance", undefined, "error");
    if (!eDate || !(v >= 0) || eValue === "") return notify("Enter a valid non-negative value", undefined, "error");
    if (eKind === "hours" && v > 24) return notify("Hours cannot exceed 24 per day", undefined, "error");
    if (eDate > today) return notify("Usage cannot be logged for a future date", undefined, "error");
    const existing = data.applianceUsageLogs.find((l) => l.applianceId === appliance.id && l.date === eDate);
    const ts = nowIso();
    await db.applianceUsageLogs.put({
      id: existing?.id ?? generateId("aul"),
      householdId: hh.id,
      applianceId: appliance.id,
      date: eDate,
      hours: eKind === "hours" ? v : undefined,
      cycles: eKind === "cycles" ? v : undefined,
      kwh: eKind === "kwh" ? v : undefined,
      source: eKind === "kwh" ? eSource : "user_recorded",
      notes: eNotes.trim() || undefined,
      createdAt: existing?.createdAt ?? ts,
      updatedAt: ts
    });
    notify(existing ? "Usage log updated" : "Usage logged", `${appliance.name} on ${formatShortDate(eDate)} now uses your record instead of the schedule.`);
    setEValue("");
    setENotes("");
  };

  const saveWater = async () => {
    const v = Number(wValue);
    if (!activity) return notify("Choose a water activity", undefined, "error");
    if (!wDate || !(v >= 0) || wValue === "") return notify("Enter a valid non-negative value", undefined, "error");
    if (wDate > today) return notify("Usage cannot be logged for a future date", undefined, "error");
    const existing = data.waterActivityLogs.find((l) => l.activityId === activity.id && l.date === wDate);
    const ts = nowIso();
    const log: WaterActivityLog = {
      id: existing?.id ?? generateId("wal"),
      householdId: hh.id,
      activityId: activity.id,
      date: wDate,
      litres: wKind === "litres" ? v : undefined,
      uses: wKind === "uses" ? v : undefined,
      minutesPerUse: wKind === "uses" && wMinutes !== "" ? Math.max(0, Number(wMinutes)) : undefined,
      notes: wNotes.trim() || undefined,
      createdAt: existing?.createdAt ?? ts,
      updatedAt: ts
    };
    await db.waterActivityLogs.put(log);
    notify(existing ? "Water log updated" : "Water usage logged", `${activity.name} on ${formatShortDate(wDate)}.`);
    setWValue("");
    setWNotes("");
  };

  const appName = new Map(data.appliances.map((a) => [a.id, a.name]));
  const actName = new Map(data.waterActivities.map((a) => [a.id, a.name]));
  const eLogs = [...data.applianceUsageLogs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
  const wLogs = [...data.waterActivityLogs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <PageHeader title="Record actual usage" subtitle="Logged days replace the recurring estimate for that day, so nothing is counted twice." />
      <div className="grid grid-cols-2 gap-2 max-w-sm">
        <Button variant={tab === "electricity" ? "electricity" : "outline"} onClick={() => setTab("electricity")}><Zap className="h-4 w-4 mr-1" /> Appliances</Button>
        <Button variant={tab === "water" ? "water" : "outline"} onClick={() => setTab("water")}><Droplets className="h-4 w-4 mr-1" /> Water</Button>
      </div>

      {tab === "electricity" ? (
        data.appliances.length === 0 ? (
          <EmptyState icon={<Zap className="h-8 w-8" />} title="No appliances" description="Add an appliance first." />
        ) : (
          <>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Log appliance usage</CardTitle>
                <CardDescription>
                  Scheduled estimate for this day: <strong>{formatNumber(scheduledKwh, 2)} kWh</strong>. Your log will replace it.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ul-app">Appliance</Label>
                  <SelectNative id="ul-app" value={appliance?.id ?? ""} onChange={(e) => setApplianceId(e.target.value)}>
                    {data.appliances.map((a) => <option key={a.id} value={a.id}>{a.name}{a.isActive ? "" : " (inactive)"}</option>)}
                  </SelectNative>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ul-date">Date</Label>
                  <Input id="ul-date" type="date" max={today} value={eDate} onChange={(e) => setEDate(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ul-kind">What did you record?</Label>
                  <SelectNative id="ul-kind" value={eKind} onChange={(e) => setEKind(e.target.value as typeof eKind)}>
                    <option value="hours">Hours used</option>
                    {appliance?.calculationMode === "per_cycle" && <option value="cycles">Number of cycles</option>}
                    <option value="kwh">Measured kWh (smart plug / submeter)</option>
                  </SelectNative>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ul-val">{eKind === "hours" ? "Hours (0–24)" : eKind === "cycles" ? "Cycles" : "kWh for the day"}</Label>
                  <Input id="ul-val" type="number" min="0" max={eKind === "hours" ? 24 : undefined} step="0.01" value={eValue} onChange={(e) => setEValue(e.target.value)} />
                </div>
                {eKind === "kwh" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="ul-src">Measured with</Label>
                    <SelectNative id="ul-src" value={eSource} onChange={(e) => setESource(e.target.value as ApplianceUsageLog["source"])}>
                      <option value="smart_plug">Smart plug / plug-in monitor</option>
                      <option value="submeter">Submeter</option>
                      <option value="user_recorded">Other reading</option>
                    </SelectNative>
                  </div>
                )}
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="ul-notes">Notes</Label>
                  <Textarea id="ul-notes" className="min-h-[60px]" value={eNotes} onChange={(e) => setENotes(e.target.value)} />
                </div>
                <Button variant="electricity" className="sm:col-span-2" onClick={saveElectricity}>Save usage log</Button>
              </CardContent>
            </Card>
            <LogList
              empty="No appliance usage logged yet."
              rows={eLogs.map((l) => ({
                id: l.id,
                title: appName.get(l.applianceId) ?? "Deleted appliance",
                date: l.date,
                detail: l.kwh !== undefined ? `${l.kwh} kWh measured` : l.cycles !== undefined ? `${l.cycles} cycles` : `${l.hours} h`,
                badge: l.kwh !== undefined ? "Measured" : "Logged time"
              }))}
              onDelete={(id) => db.applianceUsageLogs.delete(id)}
            />
          </>
        )
      ) : data.waterActivities.length === 0 ? (
        <EmptyState icon={<Droplets className="h-8 w-8" />} title="No water activities" description="Add a water activity first." />
      ) : (
        <>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Log water usage</CardTitle>
              <CardDescription>Scheduled estimate for this day: <strong>{formatNumber(scheduledLitres, 0)} L</strong>. Your log will replace it.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="wl-act">Activity</Label>
                <SelectNative id="wl-act" value={activity?.id ?? ""} onChange={(e) => setActivityId(e.target.value)}>
                  {data.waterActivities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </SelectNative>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wl-date">Date</Label>
                <Input id="wl-date" type="date" max={today} value={wDate} onChange={(e) => setWDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wl-kind">What did you record?</Label>
                <SelectNative id="wl-kind" value={wKind} onChange={(e) => setWKind(e.target.value as typeof wKind)}>
                  <option value="uses">Number of uses (whole household)</option>
                  <option value="litres">Total litres</option>
                </SelectNative>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wl-val">{wKind === "uses" ? "Uses that day" : "Litres"}</Label>
                <Input id="wl-val" type="number" min="0" step="0.1" value={wValue} onChange={(e) => setWValue(e.target.value)} />
              </div>
              {wKind === "uses" && activity?.calculationMode === "flow_based" && (
                <div className="space-y-1.5">
                  <Label htmlFor="wl-min">Minutes per use (optional)</Label>
                  <Input id="wl-min" type="number" min="0" step="0.5" placeholder={String(activity.minutesPerUse)} value={wMinutes} onChange={(e) => setWMinutes(e.target.value)} />
                </div>
              )}
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="wl-notes">Notes</Label>
                <Textarea id="wl-notes" className="min-h-[60px]" value={wNotes} onChange={(e) => setWNotes(e.target.value)} />
              </div>
              <Button variant="water" className="sm:col-span-2" onClick={saveWater}>Save water log</Button>
            </CardContent>
          </Card>
          <LogList
            empty="No water usage logged yet."
            rows={wLogs.map((l) => ({
              id: l.id,
              title: actName.get(l.activityId) ?? "Deleted activity",
              date: l.date,
              detail: l.litres !== undefined ? `${l.litres} L` : `${l.uses} uses${l.minutesPerUse !== undefined ? ` × ${l.minutesPerUse} min` : ""}`,
              badge: "Logged"
            }))}
            onDelete={(id) => db.waterActivityLogs.delete(id)}
          />
        </>
      )}
    </div>
  );
}

function LogList({ rows, empty, onDelete }: { rows: Array<{ id: string; title: string; date: string; detail: string; badge: string }>; empty: string; onDelete: (id: string) => Promise<void> }) {
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-base">Recent logs</CardTitle></CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-2 py-2 text-sm">
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{r.title}</p>
                  <p className="text-xs text-muted-foreground">{formatShortDate(r.date)} · {r.detail}</p>
                </div>
                <Badge variant="muted">{r.badge}</Badge>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete log for ${r.title} on ${r.date}`}
                  onClick={async () => {
                    await onDelete(r.id);
                    notify("Log deleted", "That day uses the recurring estimate again.");
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
