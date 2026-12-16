"use client";

import React from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Save } from "lucide-react";
import { db } from "@/database/db";
import { WATER_ACTIVITY_PRESETS } from "@/config/presets";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { calculateWaterActivityConsumption } from "@/engines/waterConsumption";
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
  WaterActivity,
  WaterActivityCategory,
  WaterCalculationMode,
} from "@/types/models";
import { nowIso, todayIso } from "@/utils/dates";
import { formatLitres, formatNumber, generateId } from "@/utils/formatters";

export function WaterActivityFormPage() {
  const params = useParams();
  const id =
    typeof params?.id === "string"
      ? params.id
      : Array.isArray(params?.id)
        ? params.id[0]
        : undefined;
  const router = useRouter();
  const { household, waterActivities, rooms, members } = useHouseholdData();
  const existing = id ? waterActivities.find((w) => w.id === id) : undefined;

  const [name, setName] = React.useState(existing?.name ?? "");
  const [category, setCategory] = React.useState<WaterActivityCategory>(
    existing?.category ?? "showering",
  );
  const [mode, setMode] = React.useState<WaterCalculationMode>(
    existing?.calculationMode ?? "flow_based",
  );
  const [roomId, setRoomId] = React.useState(
    existing?.roomId ?? rooms[0]?.id ?? "",
  );
  const [frequencyScope, setFrequencyScope] = React.useState<
    WaterActivity["frequencyScope"]
  >(existing?.frequencyScope ?? "per_quantity");
  const [applicableQty, setApplicableQty] = React.useState(
    existing
      ? String(existing.applicableQuantity)
      : String(household?.occupantsCount ?? 4),
  );
  const [flowRateLpm, setFlowRateLpm] = React.useState(
    existing ? String(existing.flowRateLpm) : "8",
  );
  const [minutesPerUse, setMinutesPerUse] = React.useState(
    existing ? String(existing.minutesPerUse) : "10",
  );
  const [usesPerDay, setUsesPerDay] = React.useState(
    existing ? String(existing.usesPerDay) : "1",
  );
  const [litresPerUse, setLitresPerUse] = React.useState(
    existing ? String(existing.litresPerUse) : "45",
  );
  const [measuredDailyLitres, setMeasuredDailyLitres] = React.useState(
    existing?.measuredDailyLitres !== undefined
      ? String(existing.measuredDailyLitres)
      : "225",
  );
  const [operatingDays, setOperatingDays] = React.useState(
    existing ? String(existing.operatingDaysPerWeek) : "7",
  );
  const [isActive, setIsActive] = React.useState(existing?.isActive ?? true);
  const [notes, setNotes] = React.useState(existing?.notes ?? "");
  const [fixtureName, setFixtureName] = React.useState(
    existing?.fixtureName ?? "",
  );
  const [memberId, setMemberId] = React.useState(existing?.memberId ?? "");
  const [tankFillRole, setTankFillRole] = React.useState<
    NonNullable<WaterActivity["tankFillRole"]>
  >(existing?.tankFillRole ?? "supplies_modeled_activities");
  const [flowSource, setFlowSource] = React.useState<
    NonNullable<WaterActivity["flowSource"]>
  >(existing?.flowSource ?? "user_entered");

  const applyPreset = (p: (typeof WATER_ACTIVITY_PRESETS)[number]) => {
    setName(p.label);
    setCategory(p.category);
    setMode(p.mode);
    setFrequencyScope(p.frequencyScope);
    setApplicableQty(
      p.frequencyScope === "household_total"
        ? "1"
        : String(household?.occupantsCount ?? 4),
    );
    setFlowRateLpm(String(p.flowRateLpm));
    setMinutesPerUse(String(p.minutesPerUse));
    setUsesPerDay(String(p.usesPerDay));
    setLitresPerUse(String(p.litresPerUse));
    setOperatingDays(String(p.operatingDaysPerWeek));
    setNotes(p.guidanceNote);
    setFlowSource("preset_default");
  };

  const previewActivity: WaterActivity = {
    id: "preview",
    householdId: household?.id ?? "",
    roomId,
    name: name || "Preview",
    category,
    calculationMode: mode,
    applicableQuantity: Math.max(1, Number(applicableQty) || 1),
    frequencyScope,
    flowRateLpm: Math.max(0, Number(flowRateLpm) || 0),
    minutesPerUse: Math.max(0, Number(minutesPerUse) || 0),
    usesPerDay: Math.max(0, Number(usesPerDay) || 0),
    litresPerUse: Math.max(0, Number(litresPerUse) || 0),
    measuredDailyLitres: Math.max(0, Number(measuredDailyLitres) || 0),
    operatingDaysPerWeek: Math.max(0, Math.min(7, Number(operatingDays) || 0)),
    fixtureName: fixtureName.trim() || undefined,
    memberId: memberId || undefined,
    tankFillRole: category === "water_tank_filling" ? tankFillRole : undefined,
    flowSource,
    isActive,
    effectiveFrom: todayIso(),
    createdAt: "",
    updatedAt: "",
  };
  const preview = calculateWaterActivityConsumption(
    previewActivity,
    "2026-06-01",
    "2026-07-01",
    30,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!household || !name.trim()) {
      notify("Name required", "Please enter an activity name.", "error");
      return;
    }

    const ts = nowIso();
    const actId = existing?.id ?? generateId("wa");
    const today = todayIso(household.timezone);

    const record: WaterActivity = {
      ...previewActivity,
      id: actId,
      householdId: household.id,
      name: name.trim(),
      notes: notes.trim() || undefined,
      effectiveFrom: today,
      createdAt: existing?.createdAt ?? ts,
      updatedAt: ts,
    };

    await db.transaction(
      "rw",
      [db.waterActivities, db.waterActivityHistory],
      async () => {
        if (existing) {
          const { id: _i, createdAt: _c, updatedAt: _u, ...snap } = existing;
          await db.waterActivityHistory.put({
            id: generateId("wah"),
            householdId: household.id,
            waterActivityId: actId,
            effectiveFrom: existing.effectiveFrom,
            effectiveTo: today,
            snapshotState: snap,
            changeReason: "Updated water activity parameters",
            createdAt: ts,
            updatedAt: ts,
          });
        }
        await db.waterActivities.put(record);
      },
    );

    notify(
      existing ? "Activity updated" : "Activity added",
      `${record.name} saved.`,
    );
    router.push("/water-activities");
  };

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      <PageHeader
        title={existing ? `Edit ${existing.name}` : "Add Water Activity"}
        subtitle="Configure flow-based, volume-based, or measured daily household water use."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/water-activities")}
          >
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
        }
      />

      {!existing && (
        <Card>
          <CardHeader>
            <CardTitle>Water Activity Presets</CardTitle>
            <CardDescription>
              Click a preset to pre-populate typical values.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto">
            {WATER_ACTIVITY_PRESETS.map((p) => (
              <button
                key={p.category}
                type="button"
                onClick={() => applyPreset(p)}
                className="text-left rounded-xl border p-2.5 hover:border-sky-400 hover:bg-sky-50/40 dark:hover:bg-sky-950/20 text-xs font-medium"
              >
                {p.label}
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Activity Parameters</CardTitle>
            <CardDescription>
              30-day preview:{" "}
              <strong>{formatNumber(preview.totalCubicMetres, 2)} m³</strong> (
              {formatLitres(preview.totalLitres)})
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="wa-name">Activity Name *</Label>
              <Input
                id="wa-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Morning Showers"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wa-cat">Category</Label>
              <SelectNative
                id="wa-cat"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as WaterActivityCategory)
                }
              >
                {WATER_ACTIVITY_PRESETS.map((p) => (
                  <option key={p.category} value={p.category}>
                    {p.label}
                  </option>
                ))}
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wa-mode">Calculation Mode</Label>
              <SelectNative
                id="wa-mode"
                value={mode}
                onChange={(e) =>
                  setMode(e.target.value as WaterCalculationMode)
                }
              >
                <option value="flow_based">
                  Flow-based (L/min × min × uses)
                </option>
                <option value="volume_based">
                  Volume-based (Litres/use × uses)
                </option>
                <option value="measured_daily">
                  Measured Daily Total (Litres/day)
                </option>
              </SelectNative>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wa-scope">
                Frequency Scope (Anti-Double-Count Guard)
              </Label>
              <SelectNative
                id="wa-scope"
                value={frequencyScope}
                onChange={(e) =>
                  setFrequencyScope(
                    e.target.value as WaterActivity["frequencyScope"],
                  )
                }
              >
                <option value="per_quantity">
                  Multiply by people / fixtures
                </option>
                <option value="household_total">
                  Already represents whole household (Qty=1)
                </option>
              </SelectNative>
            </div>

            {frequencyScope === "per_quantity" && (
              <div className="space-y-1.5">
                <Label htmlFor="wa-qty">Number of People / Fixtures</Label>
                <Input
                  id="wa-qty"
                  type="number"
                  min="1"
                  value={applicableQty}
                  onChange={(e) => setApplicableQty(e.target.value)}
                />
              </div>
            )}

            {mode === "flow_based" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="wa-lpm">Flow Rate (Litres / min)</Label>
                  <Input
                    id="wa-lpm"
                    type="number"
                    step="0.1"
                    min="0"
                    value={flowRateLpm}
                    onChange={(e) => setFlowRateLpm(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wa-min">Minutes per Use</Label>
                  <Input
                    id="wa-min"
                    type="number"
                    step="0.5"
                    min="0"
                    value={minutesPerUse}
                    onChange={(e) => setMinutesPerUse(e.target.value)}
                  />
                </div>
              </>
            )}

            {mode === "volume_based" && (
              <div className="space-y-1.5">
                <Label htmlFor="wa-lpu">Litres per Use / Flush / Load</Label>
                <Input
                  id="wa-lpu"
                  type="number"
                  step="0.5"
                  min="0"
                  value={litresPerUse}
                  onChange={(e) => setLitresPerUse(e.target.value)}
                />
              </div>
            )}

            {mode !== "measured_daily" ? (
              <div className="space-y-1.5">
                <Label htmlFor="wa-uses">Uses per Day</Label>
                <Input
                  id="wa-uses"
                  type="number"
                  step="0.5"
                  min="0"
                  value={usesPerDay}
                  onChange={(e) => setUsesPerDay(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="wa-meas">
                  Measured Daily Water (Litres / day)
                </Label>
                <Input
                  id="wa-meas"
                  type="number"
                  step="1"
                  min="0"
                  value={measuredDailyLitres}
                  onChange={(e) => setMeasuredDailyLitres(e.target.value)}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="wa-days">Active Days per Week (0–7)</Label>
              <Input
                id="wa-days"
                type="number"
                min="0"
                max="7"
                value={operatingDays}
                onChange={(e) => setOperatingDays(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wa-room">Room / Location</Label>
              <SelectNative
                id="wa-room"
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
              <Label htmlFor="wa-fixture">Fixture (optional)</Label>
              <Input
                id="wa-fixture"
                value={fixtureName}
                onChange={(e) => setFixtureName(e.target.value)}
                placeholder="e.g., Master bathroom shower"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wa-member">Household member (optional)</Label>
              <SelectNative
                id="wa-member"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
              >
                <option value="">Shared / whole household</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </SelectNative>
              <p className="text-[11px] text-muted-foreground">
                For one person's record, set scope to household total and
                quantity 1 so people are not counted twice.
              </p>
            </div>

            {mode === "flow_based" && (
              <div className="space-y-1.5">
                <Label htmlFor="wa-flowsrc">
                  Where did the L/min figure come from?
                </Label>
                <SelectNative
                  id="wa-flowsrc"
                  value={flowSource}
                  onChange={(e) =>
                    setFlowSource(
                      e.target.value as NonNullable<
                        WaterActivity["flowSource"]
                      >,
                    )
                  }
                >
                  <option value="preset_default">
                    Preset example (not measured)
                  </option>
                  <option value="measured">Measured (bucket and timer)</option>
                  <option value="user_entered">My own estimate</option>
                </SelectNative>
                <a
                  href="/measure?tab=water"
                  className="text-[11px] text-primary hover:underline"
                >
                  Measure the flow rate{" "}
                </a>
              </div>
            )}

            {category === "water_tank_filling" && (
              <div className="sm:col-span-2 space-y-1.5 rounded-xl border border-sky-200 dark:border-sky-900 p-3">
                <Label htmlFor="wa-tank">What does this tank supply?</Label>
                <SelectNative
                  id="wa-tank"
                  value={tankFillRole}
                  onChange={(e) =>
                    setTankFillRole(
                      e.target.value as NonNullable<
                        WaterActivity["tankFillRole"]
                      >,
                    )
                  }
                >
                  <option value="supplies_modeled_activities">
                    Showers/taps/toilets I have already added (do not count
                    again)
                  </option>
                  <option value="independent_use">
                    Uses I have not added separately (count it)
                  </option>
                </SelectNative>
                <p className="text-[11px] text-muted-foreground">
                  Tank water comes through the meter once. If the activities it
                  feeds are already modeled, counting the tank too would
                  double-count it.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between rounded-xl border p-3">
              <span className="text-sm font-medium">Active</span>
              <Switch checked={isActive} onCheckedChange={setIsActive} />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="wa-notes">Notes</Label>
              <Textarea
                id="wa-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/water-activities")}
          >
            Cancel
          </Button>
          <Button type="submit" variant="water">
            <Save className="h-4 w-4" />{" "}
            {existing ? "Save Changes" : "Add Water Activity"}
          </Button>
        </div>
      </form>
    </div>
  );
}
