"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ClipboardPen,
  Clock3,
  Cpu,
  DoorOpen,
  Droplets,
  Gauge,
  PiggyBank,
  Search,
  ShieldQuestion,
  Sliders,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Waves,
  Zap,
} from "lucide-react";
import { useHouseholdData } from "@/hooks/useHouseholdData";
import { EmptyState, SkeletonCard } from "@/components/shared/CommonUI";
import {
  EvidenceBadge,
  QualityBadge,
  ShareBar,
  SourceBadge,
} from "@/components/shared/InvestigationUI";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { calculateElectricitySavingsDelta } from "@/engines/electricityTariff";
import { calculateWaterSavingsDelta } from "@/engines/waterTariff";
import { isFlexibleCategory } from "@/engines/targets";
import { TIME_BANDS } from "@/engines/schedule";
import { formatCurrency, formatNumber } from "@/utils/formatters";
import { formatShortDate } from "@/utils/dates";
import { cn } from "@/lib/utils";

const ACTIONS = [
  {
    label: "Analyze my electricity bill",
    to: "/investigate?utility=electricity",
    icon: Search,
    tone: "electricity" as const,
  },
  {
    label: "Analyze my water bill",
    to: "/investigate?utility=water",
    icon: Search,
    tone: "water" as const,
  },
  {
    label: "Add electrical appliance",
    to: "/appliances/new",
    icon: Cpu,
    tone: "outline" as const,
  },
  {
    label: "Record appliance usage",
    to: "/usage-log",
    icon: ClipboardPen,
    tone: "outline" as const,
  },
  {
    label: "Record meter reading",
    to: "/meters/new",
    icon: Gauge,
    tone: "outline" as const,
  },
  {
    label: "Investigate unusual consumption",
    to: "/data-quality",
    icon: ShieldQuestion,
    tone: "outline" as const,
  },
  {
    label: "Simulate savings",
    to: "/simulator",
    icon: Sliders,
    tone: "outline" as const,
  },
];

export function DashboardPage() {
  const router = useRouter();
  const data = useHouseholdData();

  const savings = useMemo(() => {
    const d = data.derived;
    if (!d) return null;
    const flexible = d.currentElectricity.items
      .filter((i) => isFlexibleCategory(i.category) && i.totalKwh > 0)
      .slice(0, 3);
    const kwhSaved = flexible.reduce((s, i) => s + i.totalKwh * 0.2, 0);
    const elecBase = Math.max(
      d.electricityForecast.expectedFinalUnits,
      d.currentElectricity.totalKwh,
    );
    const elec = calculateElectricitySavingsDelta({
      baselineUnits: elecBase,
      savedUnits: kwhSaved,
      billingDays: d.currentWindow.billingDays,
      startDate: d.currentWindow.startDate,
      endDate: d.currentWindow.endDate,
      versions: data.tariffVersions,
      tariffPlanId: d.elecTariffPlanId,
      includeTaxes: d.includeElecTax,
    });
    const topWater = d.currentWater.items
      .filter((i) => !i.supplyOnly && i.totalLitres > 0)
      .slice(0, 3);
    const m3Saved = topWater.reduce(
      (s, i) => s + (i.totalLitres * 0.2) / 1000,
      0,
    );
    const waterBase = Math.max(
      d.waterForecast.expectedFinalUnits,
      d.currentWater.totalCubicMetres,
    );
    let waterSaving = 0;
    try {
      waterSaving = calculateWaterSavingsDelta({
        baselineUnitsM3: waterBase,
        savedUnitsM3: m3Saved,
        billingDays: d.currentWindow.billingDays,
        startDate: d.currentWindow.startDate,
        endDate: d.currentWindow.endDate,
        versions: data.tariffVersions,
        tariffPlanId: d.waterTariffPlanId,
        includeVat: d.includeWaterVat,
        seweragePercent: d.seweragePct,
      }).billSavingsLkr;
    } catch {
      waterSaving = 0;
    }
    return {
      flexible,
      kwhSaved,
      elecSaving: elec.billSavingsLkr,
      topWater,
      m3Saved,
      waterSaving,
    };
  }, [data.derived, data.tariffVersions]);

  if (data.loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (!data.household || !data.derived) {
    return (
      <EmptyState
        icon={<Sparkles className="h-9 w-9 text-emerald-600" />}
        title="Welcome to UtilitySense"
        description="Describe your home (rooms, appliances, water activities), then add a bill. UtilitySense shows where your units went and what to change."
        action={
          <Button onClick={() => router.push("/onboarding")}>
            Start household setup
          </Button>
        }
      />
    );
  }

  const { household, derived } = data;
  const currency = household.currency;
  const {
    currentWindow,
    electricityForecast: ef,
    waterForecast: wf,
    currentElectricity: ce,
    currentWater: cw,
    peakBand,
    latestElectricityInvestigation: ei,
    latestWaterInvestigation: wi,
    electricityQuality,
    waterQuality,
    insights,
  } = derived;

  const topAppliance = ce.items.find((i) => i.totalKwh > 0);
  const topRoom =
    ce.byRoom.find((r) => r.totalKwh > 0 && r.roomId !== "unassigned") ??
    ce.byRoom[0];
  const topWater = cw.items.find((i) => !i.supplyOnly && i.totalLitres > 0);
  const rc = ei?.rootCause;
  const wrc = wi?.rootCause;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
          {household.name}
        </h2>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
          Where did my electricity and water go?
        </h1>
        <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
          Current period {formatShortDate(currentWindow.startDate)} –{" "}
          {formatShortDate(currentWindow.endDate)} · day{" "}
          {currentWindow.elapsedDays} of {currentWindow.billingDays}
        </p>
      </div>

      <div
        className="-mx-3 px-3 sm:mx-0 sm:px-0 flex gap-2 overflow-x-auto pb-1 snap-x"
        role="list"
        aria-label="Primary actions"
      >
        {ACTIONS.map((a) => {
          const Icon = a.icon;
          return (
            <Button
              key={a.to}
              role="listitem"
              variant={a.tone}
              size="sm"
              className="shrink-0 snap-start rounded-full"
              onClick={() => router.push(a.to)}
            >
              <Icon className="h-4 w-4" /> {a.label}
            </Button>
          );
        })}
      </div>

      {/* Current period */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <UtilityNowCard
          tone="electricity"
          title="Electricity this period"
          icon={<Zap className="h-5 w-5" />}
          observed={`${formatNumber(ef.observedUnitsToDate, 1)} kWh`}
          observedLabel={
            ef.method === "meter_based"
              ? "Measured so far (meter)"
              : "Estimated so far"
          }
          projected={`${formatNumber(ef.expectedFinalUnits, 0)} kWh`}
          bill={formatCurrency(ef.expectedFinalBillLkr, currency, 0)}
          range={`${formatCurrency(ef.lowerFinalBillLkr, currency, 0)} – ${formatCurrency(ef.upperFinalBillLkr, currency, 0)}`}
          method={ef.methodLabel}
          inventory={`${formatNumber(ce.totalKwh, 1)} kWh from your appliance inventory`}
          href="/electricity"
        />
        <UtilityNowCard
          tone="water"
          title="Water this period"
          icon={<Droplets className="h-5 w-5" />}
          observed={`${formatNumber(wf.observedUnitsToDate * 1000, 0)} L`}
          observedLabel={
            wf.method === "meter_based"
              ? "Measured so far (meter)"
              : "Estimated so far"
          }
          projected={`${formatNumber(wf.expectedFinalUnits, 1)} m³`}
          bill={formatCurrency(wf.expectedFinalBillLkr, currency, 0)}
          range={`${formatCurrency(wf.lowerFinalBillLkr, currency, 0)} – ${formatCurrency(wf.upperFinalBillLkr, currency, 0)}`}
          method={wf.methodLabel}
          inventory={`${formatNumber(cw.totalLitres, 0)} L from your water activities`}
          href="/water"
        />
      </div>

      {/* Actual vs estimated */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <ReconCard
          kind="electricity"
          available={Boolean(ei)}
          period={
            ei
              ? `${formatShortDate(ei.periodStart)} – ${formatShortDate(ei.periodEnd)}`
              : ""
          }
          actual={ei ? `${formatNumber(ei.actualUnits, 1)} kWh` : ""}
          estimated={ei ? `${formatNumber(ei.estimate.totalKwh, 1)} kWh` : ""}
          unexplained={ei ? ei.unexplainedUnits : 0}
          unexplainedText={
            ei ? `${formatNumber(Math.abs(ei.unexplainedUnits), 1)} kWh` : ""
          }
          coverage={ei?.coveragePercent ?? 0}
          over={ei?.overestimated ?? false}
        />
        <ReconCard
          kind="water"
          available={Boolean(wi)}
          period={
            wi
              ? `${formatShortDate(wi.periodStart)} – ${formatShortDate(wi.periodEnd)}`
              : ""
          }
          actual={wi ? `${formatNumber(wi.actualLitres, 0)} L` : ""}
          estimated={wi ? `${formatNumber(wi.estimatedLitres, 0)} L` : ""}
          unexplained={wi ? wi.unexplainedLitres : 0}
          unexplainedText={
            wi ? `${formatNumber(Math.abs(wi.unexplainedLitres), 0)} L` : ""
          }
          coverage={wi?.coveragePercent ?? 0}
          over={wi?.overestimated ?? false}
        />
      </div>

      {/* Top consumers */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <HighlightTile
          icon={<Cpu className="h-4 w-4" />}
          label="Highest-consuming appliance"
          value={topAppliance?.name ?? "-"}
          detail={
            topAppliance
              ? `${formatNumber(topAppliance.totalKwh, 1)} kWh · ${formatNumber(topAppliance.sharePercent, 0)}% · ${formatCurrency(topAppliance.allocatedEnergyCost, currency, 0)}`
              : "Add appliances"
          }
          href={
            topAppliance
              ? `/appliances/${topAppliance.applianceId}`
              : "/appliances/new"
          }
          tone="amber"
        />
        <HighlightTile
          icon={<DoorOpen className="h-4 w-4" />}
          label="Highest-consuming room"
          value={topRoom && topRoom.totalKwh > 0 ? topRoom.roomName : "-"}
          detail={
            topRoom && topRoom.totalKwh > 0
              ? `${formatNumber(topRoom.totalKwh, 1)} kWh · ${formatNumber(topRoom.sharePercent, 0)}%`
              : "Assign rooms"
          }
          href="/rooms"
          tone="amber"
        />
        <HighlightTile
          icon={<Waves className="h-4 w-4" />}
          label="Highest water activity"
          value={topWater?.name ?? "-"}
          detail={
            topWater
              ? `${formatNumber(topWater.totalLitres, 0)} L · ${formatNumber(topWater.sharePercent, 0)}%`
              : "Add water activities"
          }
          href={
            topWater
              ? `/water-activities/${topWater.activityId}/edit`
              : "/water-activities/new"
          }
          tone="sky"
        />
        <HighlightTile
          icon={<Clock3 className="h-4 w-4" />}
          label="Likely peak time"
          value={
            peakBand
              ? TIME_BANDS.find((b) => b.key === peakBand.band)!.label
              : "-"
          }
          detail={
            peakBand
              ? `${TIME_BANDS.find((b) => b.key === peakBand.band)!.range} · ${peakBand.topAppliances
                  .slice(0, 2)
                  .map((a) => a.name)
                  .join(", ")}`
              : "Needs schedules"
          }
          href="/electricity/time-of-day"
          tone="amber"
        />
      </div>

      {/* Recent increases */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              {rc?.direction === "decrease" ? (
                <TrendingDown className="h-4 w-4 text-emerald-600" />
              ) : (
                <TrendingUp className="h-4 w-4 text-red-500" />
              )}
              Recent consumption change
            </CardTitle>
            <CardDescription>
              Latest bill compared with the one before.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {!rc && !wrc && (
              <p className="text-muted-foreground">
                Add at least two bills for the same utility to see what changed.
              </p>
            )}
            {[rc, wrc].filter(Boolean).map((r) => (
              <div key={r!.utilityType} className="space-y-1.5">
                <p className="font-medium flex items-center gap-1.5">
                  {r!.utilityType === "electricity" ? (
                    <Zap className="h-3.5 w-3.5 text-amber-500" />
                  ) : (
                    <Droplets className="h-3.5 w-3.5 text-sky-500" />
                  )}
                  {r!.headline}
                </p>
                <ul className="space-y-1">
                  {r!.contributors
                    .filter((c) => c.kind !== "event")
                    .slice(0, 4)
                    .map((c) => (
                      <li
                        key={c.id}
                        className="flex items-center gap-2 text-xs"
                      >
                        <span className="flex-1 truncate">{c.label}</span>
                        <EvidenceBadge kind={c.classification} />
                        <span className="tabular-nums w-16 text-right">
                          {c.units > 0 ? "+" : ""}
                          {formatNumber(c.units, r!.unit === "m³" ? 2 : 1)}{" "}
                          {r!.unit}
                        </span>
                      </li>
                    ))}
                </ul>
                <Link
                  href={`/investigate?utility=${r!.utilityType}`}
                  className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                >
                  Full root-cause analysis <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <PiggyBank className="h-4 w-4 text-emerald-600" /> Potential
              monthly savings
            </CardTitle>
            <CardDescription>
              If your top flexible appliances and water activities were used 20%
              less. Calculated with the full tariff, not the average rate.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm space-y-2">
            {savings && (
              <>
                <div className="flex items-baseline justify-between">
                  <span className="text-muted-foreground">
                    Electricity ({formatNumber(savings.kwhSaved, 1)} kWh)
                  </span>
                  <span className="font-semibold tabular-nums text-emerald-600">
                    {formatCurrency(savings.elecSaving, currency, 0)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {savings.flexible.map((f) => f.name).join(", ") ||
                    "Add appliances"}
                </p>
                <div className="flex items-baseline justify-between">
                  <span className="text-muted-foreground">
                    Water ({formatNumber(savings.m3Saved * 1000, 0)} L)
                  </span>
                  <span className="font-semibold tabular-nums text-emerald-600">
                    {formatCurrency(savings.waterSaving, currency, 0)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {savings.topWater.map((f) => f.name).join(", ") ||
                    "Add water activities"}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-1"
                  onClick={() => router.push("/simulator")}
                >
                  Try your own scenario
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Reasons + accuracy */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Estimated reasons for high consumption
            </CardTitle>
          </CardHeader>
          <CardContent>
            {insights.length === 0 &&
            (ei?.investigationSteps.length ?? 0) === 0 ? (
              <p className="text-sm text-muted-foreground">
                No issues detected yet. Add bills and inventory to get
                evidence-based explanations.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {insights.slice(0, 4).map((ins) => (
                  <li key={ins.id} className="flex gap-2 text-sm">
                    <AlertTriangle
                      className={cn(
                        "h-4 w-4 shrink-0 mt-0.5",
                        ins.severity === "critical"
                          ? "text-red-500"
                          : ins.severity === "warning"
                            ? "text-orange-500"
                            : "text-sky-500",
                      )}
                    />
                    <div className="min-w-0">
                      <p className="font-medium">{ins.title}</p>
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {ins.possibleCause}
                      </p>
                    </div>
                    <EvidenceBadge kind={ins.statusLabel} />
                  </li>
                ))}
              </ul>
            )}
            <Link
              href="/insights"
              className="text-xs text-primary hover:underline mt-3 inline-flex items-center gap-1"
            >
              All insights <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Estimate accuracy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-amber-500" /> Electricity
                </span>
                <QualityBadge rating={electricityQuality.rating} />
              </div>
              <div className="flex flex-wrap gap-1">
                {electricityQuality.sourceShares.slice(0, 3).map((s) => (
                  <SourceBadge key={s.source} source={s.source} />
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Droplets className="h-3.5 w-3.5 text-sky-500" /> Water
                </span>
                <QualityBadge rating={waterQuality.rating} />
              </div>
              <div className="flex flex-wrap gap-1">
                {waterQuality.sourceShares.slice(0, 3).map((s) => (
                  <SourceBadge key={s.source} source={s.source} />
                ))}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {derived.applianceIssues.length + derived.waterIssues.length}{" "}
              input(s) could be improved.
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => router.push("/data-quality")}
            >
              Improve accuracy
            </Button>
          </CardContent>
        </Card>
      </div>

      {derived.totalOutstandingLkr > 0 && (
        <p className="text-xs text-muted-foreground">
          Unpaid balance on recorded bills:{" "}
          {formatCurrency(derived.totalOutstandingLkr, currency)}. This affects
          the amount payable, not consumption.{" "}
          <Link href="/payments" className="text-primary hover:underline">
            Payments
          </Link>
        </p>
      )}
    </div>
  );
}

function UtilityNowCard(props: {
  tone: "electricity" | "water";
  title: string;
  icon: React.ReactNode;
  observed: string;
  observedLabel: string;
  projected: string;
  bill: string;
  range: string;
  method: string;
  inventory: string;
  href: string;
}) {
  const isE = props.tone === "electricity";
  return (
    <Link href={props.href} className="block">
      <Card
        className={cn(
          "h-full hover:shadow-md transition-shadow",
          isE
            ? "border-amber-200/80 dark:border-amber-900/60"
            : "border-sky-200/80 dark:border-sky-900/60",
        )}
      >
        <CardContent className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <div
              className={cn(
                "rounded-xl p-2",
                isE
                  ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                  : "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
              )}
            >
              {props.icon}
            </div>
            <p className="font-semibold">{props.title}</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <p className="text-[11px] text-muted-foreground">
                {props.observedLabel}
              </p>
              <p className="text-lg font-bold tabular-nums">{props.observed}</p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">End of period</p>
              <p className="text-lg font-bold tabular-nums">
                {props.projected}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground">
                Estimated bill
              </p>
              <p className="text-lg font-bold tabular-nums">{props.bill}</p>
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Range {props.range} · {props.method}
          </p>
          <p className="text-[11px] text-muted-foreground">{props.inventory}</p>
        </CardContent>
      </Card>
    </Link>
  );
}

function ReconCard(props: {
  kind: "electricity" | "water";
  available: boolean;
  period: string;
  actual: string;
  estimated: string;
  unexplained: number;
  unexplainedText: string;
  coverage: number;
  over: boolean;
}) {
  const isE = props.kind === "electricity";
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          {isE ? (
            <Zap className="h-4 w-4 text-amber-500" />
          ) : (
            <Droplets className="h-4 w-4 text-sky-500" />
          )}
          Latest {isE ? "electricity" : "water"} bill: actual vs estimated
        </CardTitle>
        {props.available && <CardDescription>{props.period}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {!props.available ? (
          <div className="space-y-2">
            <p className="text-muted-foreground">
              Add a {props.kind} bill to compare your meter with your inventory.
            </p>
            <Link
              href={isE ? "/electricity/bills/new" : "/water/bills/new"}
              className="text-xs text-primary hover:underline"
            >
              Add {props.kind} bill
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <p className="text-[11px] text-muted-foreground">Actual</p>
                <p className="font-bold tabular-nums">{props.actual}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Explained</p>
                <p className="font-bold tabular-nums">{props.estimated}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">
                  {props.over ? "Overestimated" : "Unexplained"}
                </p>
                <p
                  className={cn(
                    "font-bold tabular-nums",
                    props.unexplained > 0 && "text-red-600 dark:text-red-400",
                    props.over && "text-orange-600",
                  )}
                >
                  {props.unexplainedText}
                </p>
              </div>
            </div>
            <ShareBar
              percent={Math.min(100, props.coverage)}
              color={props.over ? "#f97316" : "#059669"}
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {formatNumber(props.coverage, 0)}% accounted for
              </span>
              {props.over && <Badge variant="warning">Overestimate</Badge>}
            </div>
            <Link
              href={`/investigate?utility=${props.kind}`}
              className="text-xs text-primary hover:underline inline-flex items-center gap-1"
            >
              Open investigation report <ArrowRight className="h-3 w-3" />
            </Link>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function HighlightTile({
  icon,
  label,
  value,
  detail,
  href,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  detail: string;
  href: string;
  tone: "amber" | "sky";
}) {
  return (
    <Link href={href} className="block">
      <Card className="h-full hover:border-primary/60 transition-colors">
        <CardContent className="p-3.5">
          <div
            className={cn(
              "inline-flex rounded-lg p-1.5 mb-2",
              tone === "amber"
                ? "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                : "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
            )}
          >
            {icon}
          </div>
          <p className="text-[11px] text-muted-foreground">{label}</p>
          <p className="text-sm font-semibold truncate">{value}</p>
          <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
            {detail}
          </p>
        </CardContent>
      </Card>
    </Link>
  );
}
