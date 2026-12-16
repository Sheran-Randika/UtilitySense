"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, Cpu, ListOrdered } from "lucide-react";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import {
  EmptyState,
  PageHeader,
  SkeletonCard,
} from "@/components/shared/CommonUI";
import {
  CATEGORY_LABEL,
  DonutBreakdown,
  ELECTRICITY_COLOR,
  Explain,
  HBarRanking,
  ShareBar,
  SourceBadge,
} from "@/components/shared/InvestigationUI";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, SelectNative } from "@/components/ui/input";
import {
  calculateHouseholdElectricity,
  HouseholdElectricityItem,
} from "@/engines/applianceEnergy";
import {
  calculateElectricityBill,
  calculateElectricitySavingsDelta,
} from "@/engines/electricityTariff";
import { describeSchedule } from "@/engines/schedule";
import { addDaysIso, diffDays, formatShortDate } from "@/utils/dates";
import { formatCurrency, formatNumber } from "@/utils/formatters";
import { Appliance } from "@/types/models";
import { cn } from "@/lib/utils";

type SortKey =
  | "kwh"
  | "cost"
  | "duration"
  | "wattage"
  | "standby"
  | "increase"
  | "savings";

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: "kwh", label: "Highest electricity use" },
  { key: "cost", label: "Highest estimated cost" },
  { key: "duration", label: "Longest usage duration" },
  { key: "wattage", label: "Highest wattage" },
  { key: "standby", label: "Highest standby use" },
  { key: "increase", label: "Largest increase" },
  { key: "savings", label: "Highest potential savings" },
];

function recommendation(i: HouseholdElectricityItem, a?: Appliance): string {
  if (i.standbyKwh > 1 && i.standbyKwh > i.runningKwh * 0.2)
    return "Switch off at the wall when not in use to remove standby.";
  if (a && (a.isPresetDefault || a.wattageSource === "preset_default"))
    return "Wattage is a preset. Check the rating label or measure it.";
  if (i.category === "air_conditioner")
    return "Set 25–26 °C and try one hour less per day in the simulator.";
  if (i.category === "incandescent_bulb" || i.category === "cfl_bulb")
    return "Replace with LED bulbs of similar brightness.";
  if (i.category === "refrigerator" || i.category === "freezer")
    return "Check door seals and keep coils clean. Measure 24 h with a plug-in monitor.";
  if (i.category === "water_pump")
    return "Check for tank overflow and leaks that make the pump run longer.";
  if (i.category === "water_heater")
    return "Shorten heating time or use a timer.";
  if (i.operatingHours > 0)
    return "Test reducing daily hours in the simulator.";
  return "Record actual usage to confirm this estimate.";
}

export function ApplianceRankingPage() {
  const router = useRouter();
  const data = useHouseholdData();
  const [sort, setSort] = useState<SortKey>("kwh");
  const [room, setRoom] = useState("all");
  const [category, setCategory] = useState("all");
  const [method, setMethod] = useState("all");
  const [rangeMode, setRangeMode] = useState<
    "current" | "last_bill" | "custom"
  >("current");
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");

  const d = data.derived;
  const lastBill = d?.electricityBills[0];
  const period = useMemo(() => {
    if (!d) return null;
    if (rangeMode === "last_bill" && lastBill)
      return { start: lastBill.billingStartDate, end: lastBill.billingEndDate };
    if (
      rangeMode === "custom" &&
      customStart &&
      customEnd &&
      customEnd > customStart
    )
      return { start: customStart, end: customEnd };
    return { start: d.currentWindow.startDate, end: d.currentWindow.endDate };
  }, [d, rangeMode, lastBill, customStart, customEnd]);

  const computed = useMemo(() => {
    if (!d || !period) return null;
    const days = Math.max(1, diffDays(period.start, period.end));
    const base = {
      appliances: data.appliances,
      rooms: data.rooms,
      history: data.applianceHistory,
      logs: data.applianceUsageLogs,
    };
    const pre = calculateHouseholdElectricity({
      ...base,
      periodStart: period.start,
      periodEnd: period.end,
    });
    const priceOpts = {
      billingDays: days,
      startDate: period.start,
      endDate: period.end,
      versions: data.tariffVersions,
      tariffPlanId: d.elecTariffPlanId,
      includeTaxes: d.includeElecTax,
    };
    const bill = calculateElectricityBill({
      units: pre.totalKwh,
      ...priceOpts,
    });
    const cur = calculateHouseholdElectricity({
      ...base,
      periodStart: period.start,
      periodEnd: period.end,
      energyChargeToAllocate: bill.energyCharge,
      marginalSavingsFn: (baseline, saved) =>
        calculateElectricitySavingsDelta({
          baselineUnits: baseline,
          savedUnits: saved,
          ...priceOpts,
        }).billSavingsLkr,
    });
    const prev = calculateHouseholdElectricity({
      ...base,
      periodStart: addDaysIso(period.start, -days),
      periodEnd: period.start,
    });
    const prevMap = new Map(prev.items.map((i) => [i.applianceId, i.totalKwh]));
    return { cur, prevMap, days };
  }, [
    d,
    period,
    data.appliances,
    data.rooms,
    data.applianceHistory,
    data.applianceUsageLogs,
    data.tariffVersions,
  ]);

  if (data.loading) return <SkeletonCard />;
  if (!data.household || !d || !computed || !period) {
    return (
      <EmptyState
        icon={<Cpu className="h-8 w-8" />}
        title="No household yet"
        description="Complete onboarding first."
      />
    );
  }
  const currency = data.household.currency;
  const appById = new Map(data.appliances.map((a) => [a.id, a]));
  const categories = [...new Set(data.appliances.map((a) => a.category))];

  const rows = computed.cur.items
    .filter((i) => i.totalKwh > 0 || appById.get(i.applianceId)?.isActive)
    .filter(
      (i) =>
        room === "all" ||
        (room === "unassigned" ? !i.roomId : i.roomId === room),
    )
    .filter((i) => category === "all" || i.category === category)
    .filter((i) => method === "all" || i.calculationMode === method)
    .map((i) => ({
      ...i,
      change: i.totalKwh - (computed.prevMap.get(i.applianceId) ?? 0),
    }));

  const value = (r: (typeof rows)[number]) => {
    switch (sort) {
      case "cost":
        return r.allocatedEnergyCost;
      case "duration":
        return r.operatingHours;
      case "wattage":
        return (appById.get(r.applianceId)?.ratedWatts ?? 0) * r.quantity;
      case "standby":
        return r.standbyKwh;
      case "increase":
        return r.change;
      case "savings":
        return r.marginalSavingsIfRemoved ?? 0;
      default:
        return r.totalKwh;
    }
  };
  const sorted = [...rows].sort((a, b) => value(b) - value(a));
  const filteredTotal = rows.reduce((s, r) => s + r.totalKwh, 0);

  if (data.appliances.length === 0) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Appliance consumption ranking"
          subtitle="Which appliances use the most electricity"
        />
        <EmptyState
          icon={<ListOrdered className="h-8 w-8" />}
          title="No appliances to rank yet"
          description="Add your electrical appliances with their wattage and usage schedule to see which ones use the most electricity."
          action={
            <Button onClick={() => router.push("/appliances/new")}>
              Add appliance
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Appliance consumption ranking"
        subtitle={`${formatShortDate(period.start)} – ${formatShortDate(period.end)} (${computed.days} days) · estimated from your inventory`}
        actions={
          <Button
            size="sm"
            variant="electricity"
            onClick={() => router.push("/appliances/new")}
          >
            Add appliance
          </Button>
        }
      />

      <Card>
        <CardContent className="p-3 grid grid-cols-2 lg:grid-cols-6 gap-2">
          <div className="space-y-1 col-span-2 lg:col-span-1">
            <Label htmlFor="rk-sort">Sort by</Label>
            <SelectNative
              id="rk-sort"
              value={sort}
              onChange={(e) => setSort(e.target.value as SortKey)}
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </SelectNative>
          </div>
          <div className="space-y-1">
            <Label htmlFor="rk-room">Room</Label>
            <SelectNative
              id="rk-room"
              value={room}
              onChange={(e) => setRoom(e.target.value)}
            >
              <option value="all">All rooms</option>
              {data.rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
              <option value="unassigned">Unassigned</option>
            </SelectNative>
          </div>
          <div className="space-y-1">
            <Label htmlFor="rk-cat">Category</Label>
            <SelectNative
              id="rk-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="all">All</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL(c)}
                </option>
              ))}
            </SelectNative>
          </div>
          <div className="space-y-1">
            <Label htmlFor="rk-method">Calculation method</Label>
            <SelectNative
              id="rk-method"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option value="all">All</option>
              <option value="rated_hours">Rated × hours</option>
              <option value="rated_duty_cycle">Duty cycle</option>
              <option value="measured_average">Measured average</option>
              <option value="per_cycle">Per cycle</option>
              <option value="measured_daily">Measured daily</option>
              <option value="annual_label">Energy label</option>
            </SelectNative>
          </div>
          <div className="space-y-1">
            <Label htmlFor="rk-range">Date range</Label>
            <SelectNative
              id="rk-range"
              value={rangeMode}
              onChange={(e) => setRangeMode(e.target.value as typeof rangeMode)}
            >
              <option value="current">Current billing period</option>
              {lastBill && (
                <option value="last_bill">Last electricity bill</option>
              )}
              <option value="custom">Custom</option>
            </SelectNative>
          </div>
          {rangeMode === "custom" && (
            <div className="space-y-1 col-span-2 lg:col-span-1 grid grid-cols-2 gap-1">
              <Input
                aria-label="Start date"
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
              />
              <Input
                aria-label="End date (exclusive)"
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Top 10 by kWh</CardTitle>
          </CardHeader>
          <CardContent>
            <HBarRanking
              rows={[...rows]
                .sort((a, b) => b.totalKwh - a.totalKwh)
                .slice(0, 10)
                .map((r) => ({ name: r.name, value: r.totalKwh }))}
              color={ELECTRICITY_COLOR}
              valueFormatter={(v) => `${formatNumber(v, 1)} kWh`}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Share by category</CardTitle>
          </CardHeader>
          <CardContent>
            <DonutBreakdown
              rows={computed.cur.byCategory
                .filter((c) => category === "all" || c.category === category)
                .map((c) => ({
                  name: CATEGORY_LABEL(c.category),
                  value: c.totalKwh,
                }))}
              valueFormatter={(v) => `${formatNumber(v, 1)} kWh`}
              centerLabel={`${formatNumber(filteredTotal, 0)} kWh`}
            />
          </CardContent>
        </Card>
      </div>

      <ol className="space-y-2.5">
        {sorted.map((r, idx) => {
          const a = appById.get(r.applianceId);
          const pct =
            filteredTotal > 0 ? (r.totalKwh / filteredTotal) * 100 : 0;
          return (
            <li key={r.applianceId}>
              <Card>
                <CardContent className="p-3.5 space-y-2">
                  <div className="flex items-start gap-3">
                    <span className="text-xs font-bold text-muted-foreground w-5 pt-1 tabular-nums">
                      {idx + 1}
                    </span>
                    {a?.imageDataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={a.imageDataUrl}
                        alt=""
                        className="h-10 w-10 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="h-10 w-10 rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 flex items-center justify-center shrink-0">
                        <Cpu className="h-5 w-5" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <Link
                        href={`/appliances/${r.applianceId}`}
                        className="font-semibold text-sm hover:underline"
                      >
                        {r.name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {r.quantity} × {a?.ratedWatts ?? 0} W ·{" "}
                        {formatNumber(r.operatingHours, 0)} h in period ·{" "}
                        {a ? describeSchedule(a.schedule) : ""}
                      </p>
                    </div>
                    <SourceBadge source={r.primarySource} />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                    <Metric
                      label="Estimated kWh"
                      value={formatNumber(r.totalKwh, 1)}
                    />
                    <Metric label="Share" value={`${formatNumber(pct, 1)}%`} />
                    <Metric
                      label="Allocated cost"
                      value={formatCurrency(r.allocatedEnergyCost, currency, 0)}
                    />
                    <Metric
                      label="Saving if not used"
                      value={formatCurrency(
                        r.marginalSavingsIfRemoved ?? 0,
                        currency,
                        0,
                      )}
                    />
                    <div>
                      <p className="text-muted-foreground">
                        vs previous {computed.days} days
                      </p>
                      <p
                        className={cn(
                          "font-semibold tabular-nums flex items-center gap-0.5",
                          r.change > 0.05
                            ? "text-red-600"
                            : r.change < -0.05
                              ? "text-emerald-600"
                              : "",
                        )}
                      >
                        {r.change > 0.05 ? (
                          <ArrowUpRight className="h-3 w-3" />
                        ) : r.change < -0.05 ? (
                          <ArrowDownRight className="h-3 w-3" />
                        ) : null}
                        {r.change > 0 ? "+" : ""}
                        {formatNumber(r.change, 1)} kWh
                      </p>
                    </div>
                  </div>
                  <ShareBar percent={pct} color={ELECTRICITY_COLOR} />
                  <p className="text-xs">
                    <span className="font-medium">Recommended:</span>{" "}
                    {recommendation(r, a)}
                  </p>
                  <Explain>
                    {r.explanation.map((l) => (
                      <p key={l.label} className="font-mono">
                        {l.label} {l.days} day(s), {formatNumber(l.kwh, 2)} kWh
                      </p>
                    ))}
                    <p>
                      Running {formatNumber(r.runningKwh, 2)} kWh + standby{" "}
                      {formatNumber(r.standbyKwh, 2)} kWh. Daily{" "}
                      {formatNumber(r.dailyKwh, 3)}, weekly{" "}
                      {formatNumber(r.weeklyKwh, 2)}, yearly ≈{" "}
                      {formatNumber(r.annualKwh, 0)} kWh. Per operating hour{" "}
                      {formatNumber(r.hourlyKwh, 3)} kWh.
                    </p>
                    <p>
                      Allocated cost = share of the energy charge. "Saving if
                      not used" = the whole bill with this appliance minus the
                      whole bill without it (block tariffs make these differ).
                    </p>
                  </Explain>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-muted-foreground">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
    </div>
  );
}
