"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Droplets,
  Ruler,
  ShieldAlert,
  Timer,
  Zap,
} from "lucide-react";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import {
  EmptyState,
  PageHeader,
  SkeletonCard,
  notify,
} from "@/components/shared/CommonUI";
import { Explain, SourceBadge } from "@/components/shared/InvestigationUI";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import { db } from "@/database/db";
import {
  applyMeasurementToAppliance,
  MeasurementApplication,
} from "@/engines/measurement";
import { calculateApplianceEnergyDetailed } from "@/engines/applianceEnergy";
import { calculateWaterFlowRateLpm } from "@/engines/waterConsumption";
import {
  updateApplianceWithHistory,
  updateWaterActivityWithHistory,
} from "@/services/inventoryHistory";
import { addDaysIso, formatShortDate, nowIso, todayIso } from "@/utils/dates";
import { formatNumber, generateId } from "@/utils/formatters";
import {
  Appliance,
  ApplianceMeasurement,
  ApplianceMeasurementMethod,
} from "@/types/models";

const METHOD_LABEL: Record<ApplianceMeasurementMethod, string> = {
  smart_plug: "Plug-in energy monitor / smart plug",
  submeter: "Professionally installed submeter",
  energy_label: "Energy label (kWh per year)",
  nameplate_label: "Rating label (watts)",
  meter_isolation: "Main meter isolation test",
};

export function MeasurementPage() {
  const data = useHouseholdData();
  const [tab, setTab] = useState<"appliance" | "water">("appliance");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "water")
      setTab("water");
  }, []);

  if (data.loading) return <SkeletonCard />;
  if (!data.household)
    return (
      <EmptyState
        icon={<Ruler className="h-8 w-8" />}
        title="No household yet"
        description="Complete onboarding first."
      />
    );

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <PageHeader
        title="Measurement assistant"
        subtitle="Replace assumptions with measurements to make every estimate more accurate."
      />
      <div className="grid grid-cols-2 gap-2 max-w-sm">
        <Button
          variant={tab === "appliance" ? "electricity" : "outline"}
          onClick={() => setTab("appliance")}
        >
          <Zap className="h-4 w-4 mr-1" /> Appliance power
        </Button>
        <Button
          variant={tab === "water" ? "water" : "outline"}
          onClick={() => setTab("water")}
        >
          <Droplets className="h-4 w-4 mr-1" /> Water flow
        </Button>
      </div>
      {tab === "appliance" ? <ApplianceMeasure /> : <WaterFlowMeasure />}
    </div>
  );
}

function ApplianceMeasure() {
  const data = useHouseholdData();
  const hh = data.household!;
  const [applianceId, setApplianceId] = useState("");
  const [method, setMethod] =
    useState<ApplianceMeasurementMethod>("smart_plug");
  const [kwh, setKwh] = useState("");
  const [hours, setHours] = useState("");
  const [annual, setAnnual] = useState("");
  const [watts, setWatts] = useState("");
  const [notes, setNotes] = useState("");
  const [apply, setApply] = useState(true);
  const appliance = data.appliances.find(
    (a) => a.id === (applianceId || data.appliances[0]?.id),
  );

  const draft: ApplianceMeasurement | null = appliance
    ? {
        id: "draft",
        householdId: hh.id,
        applianceId: appliance.id,
        method,
        measuredAt: todayIso(hh.timezone),
        measuredKwh: kwh === "" ? undefined : Number(kwh),
        durationHours: hours === "" ? undefined : Number(hours),
        annualLabelKwh: annual === "" ? undefined : Number(annual),
        nameplateWatts: watts === "" ? undefined : Number(watts),
        appliedToEstimate: apply,
        createdAt: "",
        updatedAt: "",
      }
    : null;

  const result = useMemo(():
    | { app: MeasurementApplication; before: number; after: number }
    | { error: string }
    | null => {
    if (!appliance || !draft) return null;
    try {
      const app = applyMeasurementToAppliance(appliance, draft);
      const start = todayIso(hh.timezone);
      const end = addDaysIso(start, 30);
      const before = calculateApplianceEnergyDetailed({
        appliance: { ...appliance, effectiveFrom: "" },
        periodStart: start,
        periodEnd: end,
      }).totalKwh;
      const after = calculateApplianceEnergyDetailed({
        appliance: {
          ...appliance,
          ...app.updates,
          effectiveFrom: "",
        } as Appliance,
        periodStart: start,
        periodEnd: end,
      }).totalKwh;
      return { app, before, after };
    } catch (e) {
      return { error: e instanceof Error ? e.message : "Invalid measurement" };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appliance?.id, appliance?.updatedAt, method, kwh, hours, annual, watts]);

  const save = async () => {
    if (!appliance || !draft || !result || "error" in result)
      return notify(
        "Check the measurement",
        result && "error" in result ? result.error : undefined,
        "error",
      );
    const ts = nowIso();
    const avg =
      draft.measuredKwh !== undefined && draft.durationHours
        ? (draft.measuredKwh * 1000) / draft.durationHours
        : undefined;
    await db.applianceMeasurements.put({
      ...draft,
      id: generateId("meas"),
      averageWatts: avg,
      notes: notes.trim() || undefined,
      createdAt: ts,
      updatedAt: ts,
    });
    if (apply) {
      // A measurement corrects knowledge of the same appliance; it is not a usage change, so no history break.
      await updateApplianceWithHistory(
        appliance,
        result.app.updates,
        appliance.effectiveFrom,
        `Measurement applied (${METHOD_LABEL[method]})`,
      );
    }
    notify(
      "Measurement saved",
      apply ? result.app.summary : "Stored without changing the estimate.",
    );
    setKwh("");
    setHours("");
    setAnnual("");
    setWatts("");
    setNotes("");
  };

  const history = data.applianceMeasurements
    .filter((m) => !appliance || m.applianceId === appliance.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-red-500" /> Safety first
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm space-y-1.5 text-muted-foreground">
          <p>
            Never open the distribution board, remove covers, or touch live
            wiring.
          </p>
          <p>
            Plug-connected appliances (fridge, TV, rice cooker, washing
            machine): use a plug-in energy monitor rated for the appliance's
            current (13 A for most Sri Lankan sockets).
          </p>
          <p>
            Fixed appliances on their own circuits (water heater, water pump,
            split AC, cooker): ask a licensed electrician to install a DIN-rail
            submeter, or use the label figures.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Where to find the wattage</CardTitle>
        </CardHeader>
        <CardContent className="text-sm space-y-1.5 text-muted-foreground">
          <p>
            Look for the rating label: on the back or underside, inside the
            fridge door, on the side of an AC indoor unit, or on the charger
            brick.
          </p>
          <p>
            It looks like “220–240V~ 50Hz <strong>1200W</strong>”. Use the W
            value. If it shows kW, multiply by 1,000.
          </p>
          <p>
            If it only shows amps (A), 230 V × A gives an upper limit, not
            typical use.
          </p>
          <p>
            Energy-labelled appliances (fridges, ACs) show{" "}
            <strong>kWh/year</strong>, which already includes compressor cycling
            and is better than rated watts.
          </p>
        </CardContent>
      </Card>

      {data.appliances.length === 0 ? (
        <EmptyState
          icon={<Zap className="h-8 w-8" />}
          title="No appliances"
          description="Add an appliance first."
        />
      ) : (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Record a measurement</CardTitle>
            {appliance && (
              <CardDescription className="flex items-center gap-2">
                Current estimate source:{" "}
                <SourceBadge
                  source={
                    calculateApplianceEnergyDetailed({
                      appliance: { ...appliance, effectiveFrom: "" },
                      periodStart: todayIso(),
                      periodEnd: addDaysIso(todayIso(), 1),
                    }).primarySource
                  }
                />
              </CardDescription>
            )}
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="m-app">Appliance</Label>
              <SelectNative
                id="m-app"
                value={appliance?.id ?? ""}
                onChange={(e) => setApplianceId(e.target.value)}
              >
                {data.appliances.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.quantity} × {a.ratedWatts} W)
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="m-method">Method</Label>
              <SelectNative
                id="m-method"
                value={method}
                onChange={(e) =>
                  setMethod(e.target.value as ApplianceMeasurementMethod)
                }
              >
                {(
                  Object.keys(METHOD_LABEL) as ApplianceMeasurementMethod[]
                ).map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABEL[m]}
                  </option>
                ))}
              </SelectNative>
            </div>
            {(method === "smart_plug" ||
              method === "submeter" ||
              method === "meter_isolation") && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="m-kwh">Energy measured (kWh), one unit</Label>
                  <Input
                    id="m-kwh"
                    type="number"
                    min="0"
                    step="0.001"
                    value={kwh}
                    onChange={(e) => setKwh(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="m-hrs">Over how many hours?</Label>
                  <Input
                    id="m-hrs"
                    type="number"
                    min="0"
                    step="0.1"
                    value={hours}
                    onChange={(e) => setHours(e.target.value)}
                  />
                </div>
                {method === "meter_isolation" && (
                  <p className="sm:col-span-2 text-xs text-muted-foreground">
                    Isolation test: switch off other appliances at their own
                    switches (not at the board), note the main meter, run only
                    this appliance for a known time, then read the meter again.
                    Always-on loads (fridge, router) will be included.
                  </p>
                )}
              </>
            )}
            {method === "energy_label" && (
              <div className="space-y-1.5">
                <Label htmlFor="m-annual">kWh per year on the label</Label>
                <Input
                  id="m-annual"
                  type="number"
                  min="0"
                  value={annual}
                  onChange={(e) => setAnnual(e.target.value)}
                />
              </div>
            )}
            {method === "nameplate_label" && (
              <div className="space-y-1.5">
                <Label htmlFor="m-watts">Rated watts on the label</Label>
                <Input
                  id="m-watts"
                  type="number"
                  min="0"
                  value={watts}
                  onChange={(e) => setWatts(e.target.value)}
                />
              </div>
            )}
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="m-notes">Notes</Label>
              <Textarea
                id="m-notes"
                className="min-h-[60px]"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2 flex items-center justify-between rounded-xl border p-3">
              <div>
                <p className="text-sm font-medium">
                  Use this to update the estimate
                </p>
                <p className="text-xs text-muted-foreground">
                  Corrects this appliance's inputs for all dates.
                </p>
              </div>
              <Switch
                checked={apply}
                onCheckedChange={setApply}
                aria-label="Apply measurement to estimate"
              />
            </div>
            {result &&
              "error" in result &&
              (kwh || hours || annual || watts) && (
                <p className="sm:col-span-2 text-xs text-red-600">
                  {result.error}
                </p>
              )}
            {result && !("error" in result) && (
              <div className="sm:col-span-2 rounded-xl bg-muted/50 p-3 text-sm space-y-1">
                <p>{result.app.summary}</p>
                <p className="text-xs text-muted-foreground">
                  Next 30 days: {formatNumber(result.before, 1)} kWh{" "}
                  <strong>{formatNumber(result.after, 1)} kWh</strong>
                </p>
                {result.app.warnings.map((w) => (
                  <p
                    key={w}
                    className="text-xs text-orange-700 dark:text-orange-300 flex gap-1"
                  >
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    {w}
                  </p>
                ))}
              </div>
            )}
            <Button
              variant="electricity"
              className="sm:col-span-2"
              onClick={save}
            >
              Save measurement
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Measurement history</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No measurements recorded for this appliance.
            </p>
          ) : (
            <ul className="divide-y text-sm">
              {history.map((m) => (
                <li key={m.id} className="py-2 flex items-center gap-2">
                  <div className="flex-1">
                    <p className="font-medium">{METHOD_LABEL[m.method]}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatShortDate(m.measuredAt)} ·{" "}
                      {m.measuredKwh !== undefined
                        ? `${m.measuredKwh} kWh / ${m.durationHours} h = ${formatNumber(m.averageWatts ?? 0, 1)} W avg`
                        : m.annualLabelKwh
                          ? `${m.annualLabelKwh} kWh/year`
                          : `${m.nameplateWatts} W`}
                    </p>
                  </div>
                  <Badge variant={m.appliedToEstimate ? "success" : "muted"}>
                    {m.appliedToEstimate ? "Applied" : "Stored"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function WaterFlowMeasure() {
  const data = useHouseholdData();
  const hh = data.household!;
  const [fixture, setFixture] = useState("");
  const [activityId, setActivityId] = useState("");
  const [litres, setLitres] = useState("5");
  const [seconds, setSeconds] = useState("");
  const [apply, setApply] = useState(true);
  const [timerStart, setTimerStart] = useState<number | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (timerStart === null) return;
    const t = setInterval(() => setTick((n) => n + 1), 100);
    return () => clearInterval(t);
  }, [timerStart]);

  let flow: number | null = null;
  let error = "";
  try {
    if (seconds !== "")
      flow = calculateWaterFlowRateLpm(Number(litres), Number(seconds));
  } catch (e) {
    error = e instanceof Error ? e.message : "Invalid";
  }
  const activity = data.waterActivities.find((a) => a.id === activityId);
  const flowActivities = data.waterActivities.filter(
    (a) => a.calculationMode === "flow_based",
  );

  const save = async () => {
    if (flow === null)
      return notify("Enter the fill time", error || undefined, "error");
    const label =
      fixture.trim() || activity?.fixtureName || activity?.name || "Tap";
    const ts = nowIso();
    await db.waterFlowMeasurements.put({
      id: generateId("flow"),
      householdId: hh.id,
      activityId: activity?.id,
      fixtureLabel: label,
      containerLitres: Number(litres),
      fillSeconds: Number(seconds),
      flowLpm: flow,
      measuredAt: todayIso(hh.timezone),
      appliedToActivity: Boolean(activity && apply),
      createdAt: ts,
      updatedAt: ts,
    });
    if (activity && apply) {
      await updateWaterActivityWithHistory(
        activity,
        {
          flowRateLpm: Math.round(flow * 100) / 100,
          flowSource: "measured",
          fixtureName: activity.fixtureName ?? (fixture.trim() || undefined),
        },
        activity.effectiveFrom,
        "Measured flow rate applied",
      );
    }
    notify(
      "Flow measured",
      `${label}: ${formatNumber(flow, 2)} L/min${activity && apply ? `, applied to ${activity.name}` : ""}.`,
    );
    setSeconds("");
  };

  const history = [...data.waterFlowMeasurements].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );

  return (
    <>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">
            Bucket-and-timer flow test
          </CardTitle>
          <CardDescription>
            Open the tap or shower as you normally use it and time how long it
            takes to fill a container of known size.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="f-act">Save to water activity (optional)</Label>
            <SelectNative
              id="f-act"
              value={activityId}
              onChange={(e) => setActivityId(e.target.value)}
            >
              <option value="">Don't link</option>
              {flowActivities.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} (now {a.flowRateLpm} L/min)
                </option>
              ))}
            </SelectNative>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="f-fix">Fixture name</Label>
            <Input
              id="f-fix"
              placeholder="e.g., Master bathroom shower"
              value={fixture}
              onChange={(e) => setFixture(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-l">Container volume (litres)</Label>
            <Input
              id="f-l"
              type="number"
              min="0"
              step="0.1"
              value={litres}
              onChange={(e) => setLitres(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-s">Time to fill (seconds)</Label>
            <Input
              id="f-s"
              type="number"
              min="0"
              step="0.1"
              value={
                timerStart !== null
                  ? ((Date.now() - timerStart) / 1000).toFixed(1)
                  : seconds
              }
              onChange={(e) => setSeconds(e.target.value)}
              readOnly={timerStart !== null}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            className="sm:col-span-2 min-h-[56px] text-base"
            onClick={() => {
              if (timerStart === null) setTimerStart(Date.now());
              else {
                setSeconds(((Date.now() - timerStart) / 1000).toFixed(1));
                setTimerStart(null);
              }
            }}
          >
            <Timer className="h-5 w-5 mr-2" />{" "}
            {timerStart === null ? "Start timer" : "Stop. Container is full"}
          </Button>
          {flow !== null && (
            <div className="sm:col-span-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 p-3">
              <p className="text-2xl font-bold tabular-nums">
                {formatNumber(flow, 2)} L/min
              </p>
              <p className="text-xs text-muted-foreground">
                Flow = {litres} L × 60 ÷ {seconds} s. A 10-minute use ≈{" "}
                {formatNumber(flow * 10, 0)} L.
              </p>
            </div>
          )}
          {error && seconds !== "" && (
            <p className="sm:col-span-2 text-xs text-red-600">{error}</p>
          )}
          {activity && (
            <div className="sm:col-span-2 flex items-center justify-between rounded-xl border p-3">
              <span className="text-sm">
                Update “{activity.name}” with this flow rate
              </span>
              <Switch
                checked={apply}
                onCheckedChange={setApply}
                aria-label="Apply flow to activity"
              />
            </div>
          )}
          <Button variant="water" className="sm:col-span-2" onClick={save}>
            Save flow measurement
          </Button>
        </CardContent>
      </Card>
      <Explain title="Typical flow rates for comparison">
        <p>
          Efficient shower head: 6–9 L/min · Standard shower: 10–15 L/min ·
          Kitchen tap: 6–12 L/min · Garden hose: 15–25 L/min.
        </p>
      </Explain>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Flow measurement history</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">No flow tests yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {history.map((m) => (
                <li key={m.id} className="py-2 flex justify-between gap-2">
                  <span>
                    {m.fixtureLabel}{" "}
                    <span className="text-xs text-muted-foreground">
                      · {formatShortDate(m.measuredAt)} · {m.containerLitres} L
                      in {m.fillSeconds} s
                    </span>
                  </span>
                  <span className="tabular-nums font-medium">
                    {formatNumber(m.flowLpm, 2)} L/min
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
