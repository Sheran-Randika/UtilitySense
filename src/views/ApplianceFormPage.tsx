"use client";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Plus, Save, Search, Trash2 } from "lucide-react";
import { db } from "@/database/db";
import { APPLIANCE_PRESETS } from "@/config/presets";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { calculateApplianceConsumption } from "@/engines/electricityConsumption";
import { PageHeader, notify } from "@/components/shared/CommonUI";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/controls";
import {
  Appliance,
  ApplianceCalculationMode,
  ApplianceCategory,
} from "@/types/models";
import { addDaysIso, nowIso, todayIso } from "@/utils/dates";
import { describeSchedule, TIME_BANDS } from "@/engines/schedule";
import {
  ScheduleSeasonalRule,
  ScheduleTemporaryChange,
  TimeOfDayBand,
} from "@/types/models";
import { formatNumber, generateId } from "@/utils/formatters";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const clampH = (v: string | number) =>
  Math.max(0, Math.min(24, Number(v) || 0));

export function ApplianceFormPage() {
  const params = useParams();
  const id =
    typeof params?.id === "string"
      ? params.id
      : Array.isArray(params?.id)
        ? params.id[0]
        : undefined;
  const router = useRouter();
  const { household, appliances, rooms, applianceHistory } = useHouseholdData();
  const existing = id ? appliances.find((a) => a.id === id) : undefined;

  const [presetSearch, setPresetSearch] = React.useState("");
  const [name, setName] = React.useState(existing?.name ?? "");
  const [category, setCategory] = React.useState<ApplianceCategory>(
    existing?.category ?? "led_bulb",
  );
  const [brand, setBrand] = React.useState(existing?.brand ?? "");
  const [model, setModel] = React.useState(existing?.model ?? "");
  const [quantity, setQuantity] = React.useState(
    existing ? String(existing.quantity) : "1",
  );
  const [roomId, setRoomId] = React.useState(
    existing?.roomId ?? rooms[0]?.id ?? "",
  );
  const [calcMode, setCalcMode] = React.useState<ApplianceCalculationMode>(
    existing?.calculationMode ?? "rated_hours",
  );
  const [ratedWatts, setRatedWatts] = React.useState(
    existing ? String(existing.ratedWatts) : "9",
  );
  const [measuredAvgWatts, setMeasuredAvgWatts] = React.useState(
    existing?.measuredAvgWatts !== undefined
      ? String(existing.measuredAvgWatts)
      : "",
  );
  const [standbyWatts, setStandbyWatts] = React.useState(
    existing ? String(existing.standbyWatts) : "0",
  );
  const [dailyHours, setDailyHours] = React.useState(
    existing ? String(existing.schedule.dailyOperatingHours) : "6",
  );
  const [daysPerWeek, setDaysPerWeek] = React.useState(
    existing ? String(existing.schedule.operatingDaysPerWeek) : "7",
  );
  const [cyclesPerWeek, setCyclesPerWeek] = React.useState(
    existing?.schedule.cyclesPerWeek !== undefined
      ? String(existing.schedule.cyclesPerWeek)
      : "4",
  );
  const [kwhPerCycle, setKwhPerCycle] = React.useState(
    existing?.kwhPerCycle !== undefined ? String(existing.kwhPerCycle) : "0.45",
  );
  const [measuredDailyKwh, setMeasuredDailyKwh] = React.useState(
    existing?.measuredDailyKwh !== undefined
      ? String(existing.measuredDailyKwh)
      : "1.2",
  );
  const [annualLabelKwh, setAnnualLabelKwh] = React.useState(
    existing?.annualLabelKwh !== undefined
      ? String(existing.annualLabelKwh)
      : "438",
  );
  const [dutyCyclePct, setDutyCyclePct] = React.useState(
    existing
      ? String(Number((existing.schedule.dutyCycle * 100).toFixed(1)))
      : "100",
  );
  const [standbyMode, setStandbyMode] = React.useState<
    Appliance["schedule"]["standbyMode"]
  >(existing?.schedule.standbyMode ?? "off_hours_only");
  const [efficiencyRating, setEfficiencyRating] = React.useState(
    existing?.energyEfficiencyRating ?? "",
  );
  const [purchasePrice, setPurchasePrice] = React.useState(
    existing?.purchasePrice !== undefined ? String(existing.purchasePrice) : "",
  );
  const [condition, setCondition] = React.useState<Appliance["condition"]>(
    existing?.condition ?? "good",
  );
  const [isActive, setIsActive] = React.useState(existing?.isActive ?? true);
  const [notes, setNotes] = React.useState(existing?.notes ?? "");
  const [wattageSource, setWattageSource] = React.useState<
    NonNullable<Appliance["wattageSource"]>
  >(
    existing?.wattageSource ??
      (existing?.isPresetDefault ? "preset_default" : "user_entered"),
  );
  const [installationDate, setInstallationDate] = React.useState(
    existing?.installationDate?.slice(0, 10) ?? "",
  );
  const [pattern, setPattern] = React.useState<
    NonNullable<Appliance["schedule"]["pattern"]>
  >(existing?.schedule.pattern ?? "uniform");
  const [weekdayHours, setWeekdayHours] = React.useState(
    String(
      existing?.schedule.weekdayHours ??
        existing?.schedule.dailyOperatingHours ??
        6,
    ),
  );
  const [weekendHours, setWeekendHours] = React.useState(
    String(
      existing?.schedule.weekendHours ??
        existing?.schedule.dailyOperatingHours ??
        6,
    ),
  );
  const [perDayHours, setPerDayHours] = React.useState<string[]>(
    (
      existing?.schedule.perDayHours ??
      Array(7).fill(existing?.schedule.dailyOperatingHours ?? 6)
    ).map(String),
  );
  const [specificDays, setSpecificDays] = React.useState<number[]>(
    existing?.schedule.specificDaysOfWeek ?? [],
  );
  const [todHours, setTodHours] = React.useState<Record<TimeOfDayBand, string>>(
    {
      morning: String(existing?.schedule.timeOfDayHours?.morning ?? ""),
      afternoon: String(existing?.schedule.timeOfDayHours?.afternoon ?? ""),
      evening: String(existing?.schedule.timeOfDayHours?.evening ?? ""),
      night: String(existing?.schedule.timeOfDayHours?.night ?? ""),
    },
  );
  const [seasonalRules, setSeasonalRules] = React.useState<
    ScheduleSeasonalRule[]
  >(existing?.schedule.seasonalRules ?? []);
  const [tempChanges, setTempChanges] = React.useState<
    ScheduleTemporaryChange[]
  >(existing?.schedule.temporaryChanges ?? []);
  const [changeDate, setChangeDate] = React.useState(todayIso());
  const [changeReason, setChangeReason] = React.useState("");

  React.useEffect(() => {
    if (existing) return;
    const c = new URLSearchParams(window.location.search).get("category");
    const preset = c
      ? APPLIANCE_PRESETS.find((p) => p.category === c)
      : undefined;
    if (preset) applyPreset(preset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (!roomId && rooms[0]) setRoomId(rooms[0].id);
  }, [roomId, rooms]);

  const applyPreset = (preset: (typeof APPLIANCE_PRESETS)[number]) => {
    setName(preset.label);
    setCategory(preset.category);
    setRatedWatts(String(preset.exampleWatts));
    setStandbyWatts(String(preset.exampleStandbyWatts));
    setDailyHours(String(preset.defaultDailyHours));
    setDaysPerWeek(String(preset.defaultOperatingDaysPerWeek));
    setDutyCyclePct(String(Number((preset.defaultDutyCycle * 100).toFixed(1))));
    setCalcMode(preset.defaultCalculationMode);
    if (preset.defaultKwhPerCycle !== undefined)
      setKwhPerCycle(String(preset.defaultKwhPerCycle));
    if (preset.defaultAnnualLabelKwh !== undefined)
      setAnnualLabelKwh(String(preset.defaultAnnualLabelKwh));
    setNotes(preset.guidanceNote);
    setWattageSource("preset_default");
    notify(
      "Preset loaded",
      "Example wattages are illustrative - customize to match your device label.",
    );
  };

  const filteredPresets = APPLIANCE_PRESETS.filter((p) => {
    if (!presetSearch.trim()) return true;
    const q = presetSearch.toLowerCase();
    return (
      p.label.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    );
  });

  // Live 30-day preview
  const previewApp: Appliance = {
    id: "preview",
    householdId: household?.id ?? "",
    roomId,
    name: name || "Preview",
    category,
    quantity: Math.max(1, Number(quantity) || 1),
    calculationMode: calcMode,
    ratedWatts: Math.max(0, Number(ratedWatts) || 0),
    measuredAvgWatts: measuredAvgWatts
      ? Math.max(0, Number(measuredAvgWatts))
      : undefined,
    standbyWatts: Math.max(0, Number(standbyWatts) || 0),
    kwhPerCycle: Math.max(0, Number(kwhPerCycle) || 0),
    measuredDailyKwh: Math.max(0, Number(measuredDailyKwh) || 0),
    annualLabelKwh: Math.max(0, Number(annualLabelKwh) || 0),
    schedule: {
      pattern,
      weekdayHours:
        pattern === "weekday_weekend" ? clampH(weekdayHours) : undefined,
      weekendHours:
        pattern === "weekday_weekend" ? clampH(weekendHours) : undefined,
      perDayHours: pattern === "per_day" ? perDayHours.map(clampH) : undefined,
      specificDaysOfWeek:
        pattern === "uniform" && specificDays.length > 0
          ? [...specificDays].sort()
          : undefined,
      timeOfDayHours: Object.values(todHours).some((v) => Number(v) > 0)
        ? {
            morning: clampH(todHours.morning),
            afternoon: clampH(todHours.afternoon),
            evening: clampH(todHours.evening),
            night: clampH(todHours.night),
          }
        : undefined,
      seasonalRules: seasonalRules.length ? seasonalRules : undefined,
      temporaryChanges: tempChanges.length ? tempChanges : undefined,
      operatingDaysPerWeek:
        pattern === "uniform" && specificDays.length > 0
          ? specificDays.length
          : Math.max(0, Math.min(7, Number(daysPerWeek) || 0)),
      dailyOperatingHours: Math.max(0, Math.min(24, Number(dailyHours) || 0)),
      cyclesPerWeek: Math.max(0, Number(cyclesPerWeek) || 0),
      dutyCycle: Math.max(0, Math.min(1, (Number(dutyCyclePct) || 100) / 100)),
      standbyMode,
    },
    wattageSource,
    installationDate: installationDate || undefined,
    condition,
    isActive,
    effectiveFrom: todayIso(),
    createdAt: "",
    updatedAt: "",
  };
  const previewStart = todayIso();
  const preview = calculateApplianceConsumption(
    { ...previewApp, installationDate: undefined },
    previewStart,
    addDaysIso(previewStart, 30),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!household) return;
    if (!name.trim()) {
      notify("Name required", "Please enter an appliance name.", "error");
      return;
    }

    const ts = nowIso();
    const appId = existing?.id ?? generateId("app");
    const today = todayIso(household.timezone);

    // Effective date of this change. Clamp so history ranges never overlap.
    const ownHistory = existing
      ? applianceHistory.filter((h) => h.applianceId === existing.id)
      : [];
    let effectiveDate = changeDate || today;
    if (
      existing &&
      ownHistory.length > 0 &&
      effectiveDate < existing.effectiveFrom
    ) {
      effectiveDate = existing.effectiveFrom;
    }
    const record: Appliance = {
      ...previewApp,
      id: appId,
      householdId: household.id,
      name: name.trim(),
      brand: brand.trim() || undefined,
      model: model.trim() || undefined,
      energyEfficiencyRating: efficiencyRating.trim() || undefined,
      purchasePrice: purchasePrice ? Number(purchasePrice) : undefined,
      notes: notes.trim() || undefined,
      effectiveFrom: existing ? effectiveDate : today,
      isPresetDefault: wattageSource === "preset_default",
      createdAt: existing?.createdAt ?? ts,
      updatedAt: ts,
    };

    await db.transaction(
      "rw",
      [db.appliances, db.applianceHistory],
      async () => {
        if (existing && effectiveDate !== existing.effectiveFrom) {
          const { id: _id, createdAt: _c, updatedAt: _u, ...snap } = existing;
          await db.applianceHistory.put({
            id: generateId("aph"),
            householdId: household.id,
            applianceId: appId,
            // First recorded change: the previous spec is taken to apply to all earlier dates.
            effectiveFrom:
              ownHistory.length === 0 ? "1900-01-01" : existing.effectiveFrom,
            effectiveTo: effectiveDate,
            snapshotState: snap,
            changeReason:
              changeReason.trim() ||
              "Updated appliance specifications or schedule",
            createdAt: ts,
            updatedAt: ts,
          });
        }
        await db.appliances.put(record);
      },
    );

    notify(
      existing ? "Appliance updated" : "Appliance added",
      `${record.name} saved.`,
    );
    router.push("/appliances");
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <PageHeader
        title={existing ? `Edit ${existing.name}` : "Add Electrical Appliance"}
        subtitle="Select an illustrative preset or configure exact nameplate watts, duty cycle, and schedule."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/appliances")}
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
        }
      />

      {!existing && (
        <Card>
          <CardHeader>
            <CardTitle>
              Searchable Preset Library (Illustrative Wattages)
            </CardTitle>
            <CardDescription>
              Example wattages are starting guides only - edit them to match
              your appliance label or plug meter.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search presets (e.g., LED, fridge, air conditioner, rice cooker, EV)..."
                value={presetSearch}
                onChange={(e) => setPresetSearch(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
              {filteredPresets.map((p) => (
                <button
                  key={p.category}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="text-left rounded-xl border p-2.5 hover:border-amber-400 hover:bg-amber-50/40 dark:hover:bg-amber-950/20 transition-colors"
                >
                  <p className="text-xs font-semibold truncate">{p.label}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Example: {p.exampleWatts}W · Range {p.typicalWattageRange}
                  </p>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Device Identity & Grouping</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="app-name">Appliance Name *</Label>
              <Input
                id="app-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., 9W LED Bulbs (Living Room)"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-cat">Category</Label>
              <SelectNative
                id="app-cat"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ApplianceCategory)
                }
              >
                {APPLIANCE_PRESETS.map((p) => (
                  <option key={p.category} value={p.category}>
                    {p.label}
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-qty">
                Quantity (Group Identical Devices)
              </Label>
              <Input
                id="app-qty"
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-room">Room / Location</Label>
              <SelectNative
                id="app-room"
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
              >
                <option value="">Unassigned</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </SelectNative>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-brand">Brand (optional)</Label>
              <Input
                id="app-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="app-model">Model (optional)</Label>
              <Input
                id="app-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Power & Calculation Mode</CardTitle>
            <CardDescription>
              Preview (next 30 days):{" "}
              <strong>{formatNumber(preview.totalPeriodKwh, 2)} kWh</strong>{" "}
              (Running {formatNumber(preview.runningKwh, 2)} + Standby{" "}
              {formatNumber(preview.standbyKwh, 2)})
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="calc-mode">Calculation Mode</Label>
              <SelectNative
                id="calc-mode"
                value={calcMode}
                onChange={(e) =>
                  setCalcMode(e.target.value as ApplianceCalculationMode)
                }
              >
                <option value="rated_hours">
                  Rated Wattage × Operating Hours (no extra duty cycle)
                </option>
                <option value="rated_duty_cycle">
                  Rated Wattage × Hours × Duty Cycle % (Fridges, ACs, Irons)
                </option>
                <option value="measured_average">
                  Measured Average Power (Watts)
                </option>
                <option value="per_cycle">
                  Energy per Operating Cycle (Washing Machine, Kettle)
                </option>
                <option value="measured_daily">
                  Measured Daily Energy Usage (kWh/day)
                </option>
                <option value="annual_label">
                  Annual Energy Label (kWh/year ÷ 365)
                </option>
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rated-w">Rated Power (Watts)</Label>
              <Input
                id="rated-w"
                type="number"
                step="0.1"
                min="0"
                value={ratedWatts}
                onChange={(e) => setRatedWatts(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="watt-src">Where did the wattage come from?</Label>
              <SelectNative
                id="watt-src"
                value={wattageSource}
                onChange={(e) =>
                  setWattageSource(
                    e.target.value as NonNullable<Appliance["wattageSource"]>,
                  )
                }
              >
                <option value="preset_default">
                  Preset example (not verified)
                </option>
                <option value="nameplate_label">
                  Rating label on the appliance
                </option>
                <option value="energy_label">Energy label</option>
                <option value="measured">Measured (plug-in monitor)</option>
                <option value="user_entered">My own estimate</option>
              </SelectNative>
              <p className="text-[11px] text-muted-foreground">
                The rating label is usually on the back, underside or inside the
                door, e.g. “220–240V~ 50Hz 1200W”.{" "}
                <a href="/measure" className="text-primary hover:underline">
                  Wattage guide
                </a>
              </p>
            </div>

            {calcMode === "measured_average" && (
              <div className="space-y-1.5">
                <Label htmlFor="meas-w">Measured Average Power (Watts)</Label>
                <Input
                  id="meas-w"
                  type="number"
                  step="0.1"
                  min="0"
                  value={measuredAvgWatts}
                  onChange={(e) => setMeasuredAvgWatts(e.target.value)}
                />
              </div>
            )}

            {calcMode === "rated_duty_cycle" && (
              <div className="space-y-1.5">
                <Label htmlFor="duty-pct">
                  Duty Cycle % (e.g. 33.3 for 1/3 compressor)
                </Label>
                <Input
                  id="duty-pct"
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  value={dutyCyclePct}
                  onChange={(e) => setDutyCyclePct(e.target.value)}
                />
              </div>
            )}

            {calcMode === "per_cycle" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="kwh-cycle">kWh per Operating Cycle</Label>
                  <Input
                    id="kwh-cycle"
                    type="number"
                    step="0.01"
                    min="0"
                    value={kwhPerCycle}
                    onChange={(e) => setKwhPerCycle(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cycles-wk">Cycles per Week</Label>
                  <Input
                    id="cycles-wk"
                    type="number"
                    step="0.5"
                    min="0"
                    value={cyclesPerWeek}
                    onChange={(e) => setCyclesPerWeek(e.target.value)}
                  />
                </div>
              </>
            )}

            {calcMode === "measured_daily" && (
              <div className="space-y-1.5">
                <Label htmlFor="meas-daily">
                  Measured Daily Energy (kWh/day)
                </Label>
                <Input
                  id="meas-daily"
                  type="number"
                  step="0.01"
                  min="0"
                  value={measuredDailyKwh}
                  onChange={(e) => setMeasuredDailyKwh(e.target.value)}
                />
              </div>
            )}

            {calcMode === "annual_label" && (
              <div className="space-y-1.5">
                <Label htmlFor="annual-lbl">
                  Annual Label Consumption (kWh/year)
                </Label>
                <Input
                  id="annual-lbl"
                  type="number"
                  step="1"
                  min="0"
                  value={annualLabelKwh}
                  onChange={(e) => setAnnualLabelKwh(e.target.value)}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="standby-w">Standby Power (Watts)</Label>
              <Input
                id="standby-w"
                type="number"
                step="0.1"
                min="0"
                value={standbyWatts}
                onChange={(e) => setStandbyWatts(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="standby-mode">Standby Window</Label>
              <SelectNative
                id="standby-mode"
                value={standbyMode}
                onChange={(e) =>
                  setStandbyMode(
                    e.target.value as Appliance["schedule"]["standbyMode"],
                  )
                }
              >
                <option value="off_hours_only">Off-hours on active days</option>
                <option value="all_non_operating">
                  All non-operating hours (24/7 plugged in)
                </option>
                <option value="none">Unplugged / switched off at wall</option>
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eff-rating">
                Energy Label / Star Rating (optional)
              </Label>
              <Input
                id="eff-rating"
                value={efficiencyRating}
                onChange={(e) => setEfficiencyRating(e.target.value)}
                placeholder="e.g., 5-Star / A+"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="app-cond">Condition</Label>
              <SelectNative
                id="app-cond"
                value={condition}
                onChange={(e) =>
                  setCondition(e.target.value as Appliance["condition"])
                }
              >
                <option value="excellent">Excellent</option>
                <option value="good">Good</option>
                <option value="fair">Fair</option>
                <option value="aging">Aging</option>
                <option value="faulty">Faulty / Needs Service</option>
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pur-price">
                Purchase Price ({household?.currency ?? "LKR"}, optional)
              </Label>
              <Input
                id="pur-price"
                type="number"
                min="0"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border p-3">
              <div>
                <p className="text-sm font-medium">Active in Household</p>
                <p className="text-xs text-muted-foreground">
                  Include in monthly consumption models
                </p>
              </div>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="app-notes">Notes</Label>
              <Textarea
                id="app-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Usage Schedule</CardTitle>
            <CardDescription>
              Calculated on the actual calendar dates of each billing period.
              Current: {describeSchedule(previewApp.schedule)}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {calcMode === "per_cycle" || calcMode === "annual_label" ? (
              <p className="text-sm text-muted-foreground">
                {calcMode === "per_cycle"
                  ? "Per-cycle appliances use cycles per week (above). The hours below are only used for standby and time-of-day attribution."
                  : "Annual-label appliances are spread evenly over every day of the year."}
              </p>
            ) : null}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sched-pattern">Schedule pattern</Label>
                <SelectNative
                  id="sched-pattern"
                  value={pattern}
                  onChange={(e) => setPattern(e.target.value as typeof pattern)}
                >
                  <option value="uniform">Same hours on operating days</option>
                  <option value="weekday_weekend">Weekdays vs weekends</option>
                  <option value="per_day">Different hours for each day</option>
                </SelectNative>
              </div>
              {pattern === "uniform" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="daily-hrs">
                      Daily Operating Hours (on operating days, 0–24)
                    </Label>
                    <Input
                      id="daily-hrs"
                      type="number"
                      step="0.1"
                      min="0"
                      max="24"
                      value={dailyHours}
                      onChange={(e) => setDailyHours(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="days-wk">
                      Days per week (if no specific days chosen)
                    </Label>
                    <Input
                      id="days-wk"
                      type="number"
                      step="1"
                      min="0"
                      max="7"
                      value={daysPerWeek}
                      disabled={specificDays.length > 0}
                      onChange={(e) => setDaysPerWeek(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label>Specific days (optional)</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {DOW.map((d, i) => (
                        <button
                          key={d}
                          type="button"
                          aria-pressed={specificDays.includes(i)}
                          onClick={() =>
                            setSpecificDays((cur) =>
                              cur.includes(i)
                                ? cur.filter((x) => x !== i)
                                : [...cur, i],
                            )
                          }
                          className={`min-h-[40px] min-w-[44px] rounded-lg border px-2 text-xs font-medium ${specificDays.includes(i) ? "bg-amber-500 text-white border-amber-500" : "bg-background"}`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {pattern === "weekday_weekend" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="wd-hrs">Mon–Fri hours/day</Label>
                    <Input
                      id="wd-hrs"
                      type="number"
                      step="0.1"
                      min="0"
                      max="24"
                      value={weekdayHours}
                      onChange={(e) => setWeekdayHours(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="we-hrs">Sat–Sun hours/day</Label>
                    <Input
                      id="we-hrs"
                      type="number"
                      step="0.1"
                      min="0"
                      max="24"
                      value={weekendHours}
                      onChange={(e) => setWeekendHours(e.target.value)}
                    />
                  </div>
                </>
              )}
              {pattern === "per_day" && (
                <div className="sm:col-span-2 grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {DOW.map((d, i) => (
                    <div key={d} className="space-y-1">
                      <Label htmlFor={`pd-${i}`} className="text-[11px]">
                        {d}
                      </Label>
                      <Input
                        id={`pd-${i}`}
                        type="number"
                        step="0.1"
                        min="0"
                        max="24"
                        value={perDayHours[i]}
                        onChange={(e) =>
                          setPerDayHours((cur) =>
                            cur.map((v, j) => (j === i ? e.target.value : v)),
                          )
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Time of day (optional, hours in each band)</Label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TIME_BANDS.map((b) => (
                  <div key={b.key} className="space-y-1">
                    <Label htmlFor={`tod-${b.key}`} className="text-[11px]">
                      {b.label}{" "}
                      <span className="text-muted-foreground">{b.range}</span>
                    </Label>
                    <Input
                      id={`tod-${b.key}`}
                      type="number"
                      step="0.1"
                      min="0"
                      max={b.hours}
                      value={todHours[b.key]}
                      onChange={(e) =>
                        setTodHours((cur) => ({
                          ...cur,
                          [b.key]: e.target.value,
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Used for the time-of-day timeline. If left blank, a typical
                profile for this category is assumed and labelled as such.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Seasonal usage</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setSeasonalRules((c) => [
                      ...c,
                      {
                        id: generateId("sea"),
                        label: "Hot season",
                        months: [3, 4, 5],
                        dailyHours: clampH(dailyHours),
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </div>
              {seasonalRules.map((r) => (
                <div key={r.id} className="rounded-xl border p-2.5 space-y-2">
                  <div className="flex gap-2">
                    <Input
                      aria-label="Season name"
                      value={r.label}
                      onChange={(e) =>
                        setSeasonalRules((c) =>
                          c.map((x) =>
                            x.id === r.id ? { ...x, label: e.target.value } : x,
                          ),
                        )
                      }
                    />
                    <Input
                      aria-label="Hours per day in season"
                      className="w-24"
                      type="number"
                      min="0"
                      max="24"
                      step="0.1"
                      value={r.dailyHours}
                      onChange={(e) =>
                        setSeasonalRules((c) =>
                          c.map((x) =>
                            x.id === r.id
                              ? { ...x, dailyHours: clampH(e.target.value) }
                              : x,
                          ),
                        )
                      }
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Remove seasonal rule"
                      onClick={() =>
                        setSeasonalRules((c) => c.filter((x) => x.id !== r.id))
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {MONTHS.map((m, i) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={r.months.includes(i + 1)}
                        onClick={() =>
                          setSeasonalRules((c) =>
                            c.map((x) =>
                              x.id === r.id
                                ? {
                                    ...x,
                                    months: x.months.includes(i + 1)
                                      ? x.months.filter((v) => v !== i + 1)
                                      : [...x.months, i + 1],
                                  }
                                : x,
                            ),
                          )
                        }
                        className={`min-h-[34px] rounded-md border px-2 text-[11px] ${r.months.includes(i + 1) ? "bg-amber-500 text-white border-amber-500" : ""}`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Temporary usage changes</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setTempChanges((c) => [
                      ...c,
                      {
                        id: generateId("tmp"),
                        label: "Guests staying",
                        startDate: todayIso(),
                        endDate: addDaysIso(todayIso(), 6),
                        dailyHours: clampH(dailyHours),
                      },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </div>
              {tempChanges.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border p-2.5 grid grid-cols-2 sm:grid-cols-5 gap-2 items-end"
                >
                  <Input
                    aria-label="Reason"
                    className="col-span-2"
                    value={t.label}
                    onChange={(e) =>
                      setTempChanges((c) =>
                        c.map((x) =>
                          x.id === t.id ? { ...x, label: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <Input
                    aria-label="From date"
                    type="date"
                    value={t.startDate}
                    onChange={(e) =>
                      setTempChanges((c) =>
                        c.map((x) =>
                          x.id === t.id
                            ? { ...x, startDate: e.target.value }
                            : x,
                        ),
                      )
                    }
                  />
                  <Input
                    aria-label="To date (inclusive)"
                    type="date"
                    value={t.endDate}
                    onChange={(e) =>
                      setTempChanges((c) =>
                        c.map((x) =>
                          x.id === t.id ? { ...x, endDate: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <div className="flex gap-1">
                    <Input
                      aria-label="Hours per day"
                      type="number"
                      min="0"
                      max="24"
                      step="0.1"
                      value={t.dailyHours}
                      onChange={(e) =>
                        setTempChanges((c) =>
                          c.map((x) =>
                            x.id === t.id
                              ? { ...x, dailyHours: clampH(e.target.value) }
                              : x,
                          ),
                        )
                      }
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Remove temporary change"
                      onClick={() =>
                        setTempChanges((c) => c.filter((x) => x.id !== t.id))
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground">
                Precedence: temporary change seasonal rule regular pattern.
                Actual usage logs override all of them for the logged day.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t pt-4">
              <div className="space-y-1.5">
                <Label htmlFor="inst-date">
                  Purchase / installation date (optional)
                </Label>
                <Input
                  id="inst-date"
                  type="date"
                  value={installationDate}
                  onChange={(e) => setInstallationDate(e.target.value)}
                />
                <p className="text-[11px] text-muted-foreground">
                  No consumption is counted before this date. Lets bill
                  comparisons detect new appliances.
                </p>
              </div>
              {existing && (
                <div className="space-y-1.5">
                  <Label htmlFor="chg-date">These changes apply from</Label>
                  <Input
                    id="chg-date"
                    type="date"
                    value={changeDate}
                    onChange={(e) => setChangeDate(e.target.value)}
                  />
                  <Input
                    aria-label="Reason for change"
                    placeholder="Reason (e.g., started working from home)"
                    value={changeReason}
                    onChange={(e) => setChangeReason(e.target.value)}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Earlier bills keep using the previous settings, so bill
                    comparisons can show this change as a contributor.
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/appliances")}
          >
            Cancel
          </Button>
          <Button type="submit" variant="electricity">
            <Save className="h-4 w-4" />{" "}
            {existing ? "Save Changes" : "Add Appliance"}
          </Button>
        </div>
      </form>
    </div>
  );
}
